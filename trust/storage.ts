import {current} from "@/app/lib/config-store"
import {allowance,pilotAllowance} from "@/app/lib/business-settings"
import {activeTier,resourcesEnabled} from "@/app/lib/entitlements"
import {prisma} from "@/lib/prisma"
import {DatabaseSync} from "node:sqlite"
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import sql from "./sql"
import {handle,sharedBytes,clipBytes} from "./lib/api"

// Small, isolated preview only. Serialize the pilot's SQLite metadata inside a
// PostgreSQL transaction so concurrent requests cannot overwrite one another.
export async function preview(r:Request,admin?:string){
 const {settings}=await current()
 return prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233991)`
  await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "TrustPilot" (key text PRIMARY KEY, bytes bytea NOT NULL, created timestamptz NOT NULL DEFAULT now())`
  const read=async(key:string)=>(await tx.$queryRaw<{bytes:Uint8Array,created:Date}[]>`SELECT bytes,created FROM "TrustPilot" WHERE key=${key}`)[0]
  const prior=await read("metadata")
  const dir=mkdtempSync(join(tmpdir(),"trust-")), file=join(dir,"meta.sqlite")
  let db:DatabaseSync|undefined
  try{
   if(prior)writeFileSync(file,prior.bytes,{mode:0o600})
   const conn=db=new DatabaseSync(file)
   if(!prior)conn.exec(sql)
   const DB={
    prepare(s:string){
     const statement=conn.prepare(s)
     return {bind(...v:any[]){
      return {
       first<T=Record<string,any>>(field?:string){const row=statement.get(...v);return (field?row?.[field]:row) as T|undefined},
       all<T=Record<string,any>>(){return {results:statement.all(...v) as T[]}},
       run(){return {meta:{changes:Number(statement.run(...v).changes)}}}
      }
     }}
    },
    batch(items:{run:()=>{meta:{changes:number}}}[]){
     conn.exec("BEGIN")
     try{const out=items.map(x=>x.run());conn.exec("COMMIT");return out}
     catch(e){conn.exec("ROLLBACK");throw e}
    }
   }
   // The transaction lock serializes capacity checks and inserts, including legacy clips.
   const availableBytes=async()=>{
    const [usage]=await tx.$queryRaw<{used:bigint}[]>`SELECT COALESCE(sum(octet_length(bytes)),0)::bigint AS used FROM "TrustPilot" WHERE key <> 'metadata'`
    return Math.max(0,sharedBytes-Number(usage.used))
   }
   const BUCKET={
    async head(key:string){return read(key)},
    async delete(key:string){await tx.$executeRaw`DELETE FROM "TrustPilot" WHERE key=${key} AND key <> 'metadata'`},
    async put(key:string,input:ArrayBuffer|string,_options?:unknown){
     const bytes=typeof input==="string"?Buffer.from(input):Buffer.from(input)
     if(await read(key))return
     if(bytes.length>clipBytes||bytes.length>await availableBytes())throw {status:409,message:"Storage full. Export and clear unneeded clips or contact support."}
     await tx.$executeRaw`INSERT INTO "TrustPilot"(key,bytes) VALUES(${key},${bytes}) ON CONFLICT DO NOTHING`
    },
    async get(key:string){
     const row=await read(key)
     if(!row)return null
     const body=Uint8Array.from(row.bytes)
     return {body,size:body.length,uploaded:row.created,arrayBuffer:async()=>body.buffer}
    }
   }
   const userId=r.headers.get("oai-authenticated-user-id")
   const tier=userId&&resourcesEnabled()?activeTier(await tx.billingAccount.findUnique({
     where:{userId},select:{plan:true,status:true,accessUntil:true}
   })):null
   const publicPilot=process.env.VERCEL_GIT_COMMIT_REF==="main"&&!resourcesEnabled()
   const plan=publicPilot?pilotAllowance(settings):allowance(settings,tier)
   const response=await handle(r,{DB,BUCKET,ADMIN_ID:admin,availableBytes,
      maintenance:settings.maintenance,alerts:settings.alerts,storageAlert:settings.storageAlert,
      teamSeats:async owner=>resourcesEnabled()?allowance(settings,activeTier(await tx.billingAccount.findUnique({where:{userId:owner}}))).team:0,
      pilot:publicPilot,limits:plan,creativeAccess:async()=>plan.creative&&!settings.maintenance,
      LOCAL_COURIERS:process.env.LOCAL_COURIER_IDS,
      STRIPE_KEY:process.env.VERCEL_ENV!=="production"&&process.env.STRIPE_TEST_KEY?.startsWith("sk_test_")?process.env.STRIPE_TEST_KEY:undefined,
      STRIPE_SECRET:process.env.VERCEL_ENV!=="production"?process.env.STRIPE_TEST_WEBHOOK_SECRET:undefined,PRICES:process.env.VERCEL_ENV!=="production"?process.env.STRIPE_TEST_PRICES:undefined})
   if(response.status>=500)throw Error("Pilot operation failed")
   conn.close();db=undefined
   const bytes=readFileSync(file)
   if(bytes.length>8000000)throw Error("Preview metadata limit")
   if(!prior||!bytes.equals(prior.bytes))await tx.$executeRaw`INSERT INTO "TrustPilot"(key,bytes) VALUES('metadata',${bytes}) ON CONFLICT(key) DO UPDATE SET bytes=EXCLUDED.bytes`
   return response
  }finally{db?.close();rmSync(dir,{recursive:true,force:true})}
 },{timeout:15000})
}

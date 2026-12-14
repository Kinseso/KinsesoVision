import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {billingAccess} from "@/app/lib/billing-access"
import {allowAttempt} from "@/app/lib/accountLimits"
import {current} from "@/app/lib/config-store"
import {mediaType,projectSchema,references,type Project} from "@/app/lib/creative/project"
import {randomUUID} from "node:crypto"
import {z} from "zod"

export const dynamic="force-dynamic"
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}
const json=(data:object,status=200)=>Response.json(data,{status,headers})
const fail=(error:string,status=400)=>json({error},status)
const uuid=z.string().uuid()
const save=z.object({id:uuid,revision:z.number().int().nonnegative(),body:projectSchema}).strict()
async function route(r:Request){
 const owner=((await getServerSession(authOptions))?.user as {id?:string})?.id
 if(!owner)return fail("Sign in required",401)
 const url=new URL(r.url),asset=url.searchParams.get("asset"),id=url.searchParams.get("id")
 if((asset!==null&&!uuid.safeParse(asset).success)||(id!==null&&!uuid.safeParse(id).success))return fail("Invalid reference")
 if(r.method==="GET"){
  if(asset){
   const [file]=await prisma.$queryRaw<{mime:string,asset:Uint8Array}[]>`SELECT mime,asset FROM "StudioMedia" WHERE owner=${owner} AND id=${asset}::uuid`
   if(!file)return fail("Media unavailable",404)
   return new Response(new Uint8Array(file.asset),{headers:{...headers,"Content-Type":file.mime,"Content-Security-Policy":"default-src 'none'; sandbox"}})
  }
  const projects=await prisma.$queryRaw`SELECT id,revision,body FROM "StudioProjects" WHERE owner=${owner} ORDER BY updated DESC`
  const library=await prisma.$queryRaw`SELECT id::text,mime,false AS generated FROM "StudioMedia" WHERE owner=${owner}
    UNION ALL SELECT id,mime,true FROM "CreativeJobs" WHERE owner=${owner} AND state='ready' AND mime IN ('image/png','video/mp4','audio/mpeg')`
  const canEdit=(await billingAccess(owner)).limits.creative&&!(await current()).settings.maintenance
  return json({projects,library,canEdit})
 }
 if(r.headers.get("origin")!==url.origin)return fail("Invalid origin",403)
 if(!await allowAttempt("studio",owner,r.headers))return fail("Save limit reached. Try again later.",429)
 const uploading=r.method==="PUT"
 const length=Number(r.headers.get("content-length"))
 if(!Number.isSafeInteger(length)||length<0||length>(uploading?3500000:100000))return fail("File too large",413)
 if(r.method!=="DELETE"&&(!(await billingAccess(owner)).limits.creative||(await current()).settings.maintenance))return fail("Active creative plan required",403)
 const raw=new Uint8Array(await r.arrayBuffer())
 if(raw.length>(uploading?3500000:100000))return fail("File too large",413)
 return prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233995)`
  if(r.method==="DELETE"){
   if(asset){
    const rows=await tx.$queryRaw<{body:Project}[]>`SELECT body FROM "StudioProjects" WHERE owner=${owner}`
    if(rows.some(row=>references(row.body).includes(asset)))return fail("Remove media from saved scenes first",409)
    await tx.$executeRaw`DELETE FROM "StudioMedia" WHERE owner=${owner} AND id=${asset}::uuid`
   }else if(id){
    const revision=Number(url.searchParams.get("revision"))
    if(!Number.isSafeInteger(revision)||!await tx.$executeRaw`DELETE FROM "StudioProjects" WHERE owner=${owner} AND id=${id}::uuid AND revision=${revision}`)return fail("Refresh before deleting",409)
   }else return fail("Missing reference")
   return json({deleted:true})
  }
  if(uploading){
   const mime=mediaType(raw),key=randomUUID()
   if(!mime||mime!==r.headers.get("content-type")||r.headers.get("x-media-rights")!=="confirmed")return fail("Check file type and permission")
   const [usage]=await tx.$queryRaw<{total:number,used:number,n:number}[]>`SELECT coalesce(sum(octet_length(asset)),0)::int total,
    coalesce(sum(octet_length(asset)) FILTER(WHERE owner=${owner}),0)::int used,
    count(*) FILTER(WHERE owner=${owner})::int n FROM "StudioMedia"`
   if(usage.total+raw.length>96000000||usage.used+raw.length>16000000||usage.n>=40)return fail("Studio pilot capacity reached",409)
   await tx.$executeRaw`INSERT INTO "StudioMedia"(owner,id,mime,asset) VALUES(${owner},${key}::uuid,${mime},${raw})`
   return json({id:key,mime,generated:false},201)
  }
  if(r.headers.get("content-type")?.split(";")[0]!=="application/json")return fail("JSON required")
  let value
  try{value=save.parse(JSON.parse(new TextDecoder().decode(raw)))}catch{return fail("Check your project fields and duration")}
  const {body,revision,id:key}=value
  const refs=references(body)
  if(refs.length){
   const available=await tx.$queryRaw<{id:string,mime:string}[]>`SELECT id::text,mime FROM "StudioMedia" WHERE owner=${owner}
    UNION ALL SELECT id,mime FROM "CreativeJobs" WHERE owner=${owner} AND state='ready'`
   const valid=(id:string|null,type:RegExp)=>!id||available.some(x=>x.id===id&&type.test(x.mime))
   if(!valid(body.music,/^audio\//)||body.scenes.some(s=>!valid(s.media,/^(image|video)\//)||!valid(s.voice,/^audio\//)))return fail("Check media ownership and type")
  }
  const content=JSON.stringify(body)
  if(!revision){
   const [usage]=await tx.$queryRaw<{n:number}[]>`SELECT count(*)::int n FROM "StudioProjects" WHERE owner=${owner}`
   if(usage.n>=20)return fail("Project limit reached",409)
  }
  const changed=revision?
   await tx.$executeRaw`UPDATE "StudioProjects" SET revision=revision+1,body=${content}::jsonb,updated=now() WHERE owner=${owner} AND id=${key}::uuid AND revision=${revision}`:
   await tx.$executeRaw`INSERT INTO "StudioProjects"(owner,id,revision,body) VALUES(${owner},${key}::uuid,1,${content}::jsonb) ON CONFLICT DO NOTHING`
  return changed?json({revision:revision+1}):fail("Version conflict. Duplicate this project to keep your changes.",409)
 })
}
async function handle(r:Request){try{return await route(r)}catch{return fail("Studio unavailable. Retry later.",503)}}
export {handle as GET,handle as POST,handle as PUT,handle as DELETE}

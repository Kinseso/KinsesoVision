import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {prisma} from "@/lib/prisma"
import {commands,periodSchema,shiftSchema,changeLedger,MAX_RECORDS,inPeriod,totals,ledgerCSV,type ShiftRecord,type ShiftData,type ShiftVersion} from "@/app/health-care/shifts"

export const dynamic="force-dynamic"
export const runtime="nodejs"
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow, noarchive"}
const fail=(message:string,status:number)=>Response.json({message},{status,headers})
const ok=(data:object)=>Response.json(data,{headers})
type Row={id:string;revision:number;changed:Date;payload:{data:ShiftData;history:ShiftVersion[]}}
const record=(r:Row):ShiftRecord=>{
 if(!Array.isArray(r.payload.history)||r.payload.history.length!==r.revision-1||r.revision<1||r.revision>21)throw Error("Invalid revision history")
 const history=r.payload.history.map((v,i)=>{
  if(v.revision!==i+1||!Number.isFinite(Date.parse(v.changed)))throw Error("Invalid revision")
  return {revision:v.revision,changed:v.changed,data:shiftSchema.parse(v.data)}
 })
 return {id:r.id,revision:r.revision,changed:r.changed.toISOString(),data:shiftSchema.parse(r.payload.data),history}
}
async function handle(req:Request){
 const user=(await getServerSession(authOptions))?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean;chiefVerified?:boolean}|undefined
 if(!user?.id)return fail("Sign in to use your private shift ledger.",401)
 if(user.staffVerified||user.adminVerified||user.chiefVerified)return fail("Switch to your personal member session.",403)
 const owner=user.id,url=new URL(req.url)
 // Bind rendered workspace to the live session, but never use a header as owner.
 if(req.headers.get("x-kv-shift-session")!==owner)return fail("Your session changed. Reload before continuing.",409)
 if(req.method==="GET"){
  if([...url.searchParams.keys()].some(key=>!["from","to","format"].includes(key)||url.searchParams.getAll(key).length!==1))return fail("Invalid report parameters.",400)
  const period=periodSchema.safeParse({from:url.searchParams.get("from"),to:url.searchParams.get("to")})
  if(!period.success)return fail("Choose a valid period of no more than 366 days.",400)
  const format=url.searchParams.get("format")
  if(format!==null&&format!=="csv")return fail("Unknown report format.",400)
  const rows=(await prisma.$queryRaw<Row[]>`SELECT id::text,revision,changed,payload FROM "StaffShifts" WHERE owner=${owner} ORDER BY changed DESC LIMIT 501`).map(record)
  if(rows.length>MAX_RECORDS)return fail("Ledger limit exceeded. Contact support for a private export.",409)
  const visible=rows.filter(row=>inPeriod(row,period.data))
  if(format==="csv")return new Response(ledgerCSV(visible),{headers:{...headers,"Content-Type":"text/csv; charset=UTF-8","Content-Disposition":'attachment; filename="private-shift-ledger.csv"'}})
  return ok({entries:visible,totals:totals(rows,period.data),period:period.data})
 }
 if(url.search)return fail("Invalid request.",400)
 if(req.headers.get("origin")!==url.origin)return fail("Request origin denied.",403)
 if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>8192)return fail("Invalid request.",400)
 if(!await allowAttempt("care","shift:"+owner,req.headers))return fail("Wait before trying another change.",429)
 const stream=req.body?.getReader()
 if(!stream)return fail("Invalid request.",400)
 const chunks:Uint8Array[]=[];let size=0
 while(true){
  const part=await stream.read()
  if(part.done)break
  size+=part.value.byteLength
  if(size>8192){await stream.cancel();return fail("Request too large.",413)}
  chunks.push(part.value)
 }
 const bytes=new Uint8Array(size);let offset=0
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 let body:unknown
 try{body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes))}catch{return fail("Invalid request.",400)}
 const command=commands.safeParse(body)
 if(!command.success)return fail("Check your shift dates, offsets and break minutes. No personal details are accepted.",400)
 return prisma.$transaction(async tx=>{
  // Serialize all changes for this account, including overlap detection and versions.
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"staff-shift:"+owner}))`
  const rows=(await tx.$queryRaw<Row[]>`SELECT id::text,revision,changed,payload FROM "StaffShifts" WHERE owner=${owner} ORDER BY changed DESC LIMIT 501`).map(record)
  if(rows.length>MAX_RECORDS)return fail("Ledger limit exceeded. Contact support for a private export.",409)
  const result=changeLedger(rows,command.data,new Date().toISOString())
  if("message" in result)return fail(result.message,result.status)
  if(result.kind==="delete"){
   const changed=await tx.$executeRaw`DELETE FROM "StaffShifts" WHERE owner=${owner} AND id=${result.id}::uuid AND revision=${command.data.action==="delete"?command.data.revision:0}`
   return changed===1?ok({deleted:true}):fail("Entry changed. Refresh.",409)
  }
  const row=result.row
  const payload=JSON.stringify({data:row.data,history:row.history})
  if(result.kind==="create"){
   const changed=await tx.$executeRaw`INSERT INTO "StaffShifts"(owner,id,payload,revision,changed) VALUES(${owner},${row.id}::uuid,${payload}::jsonb,${row.revision},${new Date(row.changed)}) ON CONFLICT DO NOTHING`
   if(changed!==1)return fail("Entry changed. Refresh.",409)
  }else if(result.kind==="edit"){
   const changed=await tx.$executeRaw`UPDATE "StaffShifts" SET payload=${payload}::jsonb,revision=${row.revision},changed=${new Date(row.changed)} WHERE owner=${owner} AND id=${row.id}::uuid AND revision=${row.revision-1}`
   if(changed!==1)return fail("Entry changed. Refresh.",409)
  }
  return ok({entry:row})
 })
}
async function route(req:Request){try{return await handle(req)}catch{return fail("Private shift ledger unavailable. No change confirmed; refresh before retrying.",503)}}
export {route as GET,route as POST}

import {current} from "@/app/lib/config-store"
import {allowance} from "@/app/lib/business-settings"
import {activeTier,resourcesEnabled} from "@/app/lib/entitlements"
import {getServerSession} from "next-auth"
import {authOptions,invite,enrolled} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {createHmac,randomUUID} from "node:crypto"
import {NextRequest,NextResponse} from "next/server"
import {sensitive} from "@/app/support/answers"
export const dynamic="force-dynamic"
type Ticket={priority?:boolean,id:string,owner:string,closed:boolean,updated:Date,messages:{priority?:boolean,text:string,staff:boolean,time:number,nonce:string}[]}
const fail=(error:string,status:number)=>NextResponse.json({error},{status})
async function handle(req:NextRequest){
 const post=req.method==="POST"
 if(post&&(req.headers.get("origin")!==new URL(req.url).origin||!req.headers.get("content-type")?.startsWith("application/json")))return fail("Request rejected.",403)
 const session=await getServerSession(authOptions)
 const uid=(session?.user as {id?:string})?.id
 const secret=authOptions.secret
 if(!secret)return fail("Support unavailable.",503)
 const cookie=req.cookies.get("kv-support")?.value

 const hash=(s:string)=>createHmac("sha256",String(secret)).update(s).digest("hex")
 const [token,signature]=(cookie||"").split(".")
 const valid=/^[a-f0-9-]{36}$/.test(token)&&signature===hash("guest:"+token)
 const guest=valid?token:randomUUID()
 const owner=hash(uid?"support:user:"+uid:"support:guest:"+guest)
 const staffKeys=(process.env.SUPPORT_STAFF_IDS||"").split(",").map(x=>x.trim()).filter(x=>/^[a-f0-9]{32}$/.test(x))
 const ref=uid?owner.slice(0,32):""
 let primaryReady=false
 if(process.env.SUPPORT_INVITE){
  try{
   const item=invite()
   if(item&&await enrolled(item)){staffKeys.push(item.ref);primaryReady=true}
  }catch{return fail("Support unavailable.",503)}
 }
 const personal=(session?.user as {enrolledMember?:boolean})?.enrolledMember===true
 const staff=!personal&&!!ref&&(staffKeys.includes(ref)||(session?.user as {managedStaff?:boolean})?.managedStaff===true)
 if(staff&&(session?.user as {staffVerified?:boolean})?.staffVerified!==true)return fail("Sign in again using your staff authenticator.",403)
 let ready=false
 try{
  const keys=JSON.parse(process.env.SUPPORT_TOTP_KEYS||"{}")
  ready=primaryReady||staffKeys.some(key=>typeof keys[key]==="string"&&/^[A-Z2-7]{32}$/.test(keys[key]))
 }catch{ready=false}
 const offset=staff?Math.min(100000,Math.max(0,parseInt(req.nextUrl.searchParams.get("offset")||"0",10)||0)):0
 if(post&&Number(req.headers.get("content-length"))>8000)return fail("Message too long.",413)
 const action=post?await req.json().catch(()=>null):null
 if(post&&(!action||typeof action.text!=="string"||!action.text.trim()||action.text.length>800||sensitive(action.text)||!/^[-a-f0-9]{36}$/.test(action.nonce)))return fail("Send 1–800 characters without passwords, email addresses, card details or codes.",400)
 if(post&&!staff&&action.id)return fail("Staff session ended.",403)
 const base={staff,ref,ready,signedIn:!!uid}
 if(!post&&!valid&&!uid)return NextResponse.json({...base,tickets:[]})
 try{
  const reply=await prisma.$transaction(async tx=>{
   await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "SupportDesk" (id text PRIMARY KEY, owner text UNIQUE NOT NULL, messages jsonb NOT NULL, closed boolean NOT NULL DEFAULT false, updated timestamptz NOT NULL DEFAULT now())`
   if(!post&&req.nextUrl.searchParams.get("summary")==="1"){
    const [row]=staff?await tx.$queryRaw<{n:number}[]>`SELECT count(*)::int AS n FROM "SupportDesk" WHERE NOT closed AND messages->-1->>'staff'='false'`:await tx.$queryRaw<{n:number}[]>`SELECT count(*)::int AS n FROM "SupportDesk" WHERE owner=${owner} AND messages->-1->>'staff'='true'`
    return NextResponse.json({staff,count:row?.n||0})
   }
   if(post){
    const target=staff?String(action.id||""):owner
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${target}))`
    const [prior]=staff?await tx.$queryRaw<Ticket[]>`SELECT * FROM "SupportDesk" WHERE id=${target} FOR UPDATE`:await tx.$queryRaw<Ticket[]>`SELECT * FROM "SupportDesk" WHERE owner=${owner} FOR UPDATE`
    if(staff&&!prior)return fail("Conversation unavailable.",404)
    const time=Date.now()
    const messages=prior?.messages||[]
    if(!messages.some(m=>m.nonce===action.nonce&&m.staff===staff)){
     if(staff&&action.lastTime!==undefined&&messages.at(-1)?.time!==action.lastTime)return fail("A new message arrived. Refresh and read it before replying.",409)
     if(messages.filter(m=>m.staff===staff&&time-m.time<60000).length>=10)return fail("Please wait a minute before sending more.",429)
     const priority=!!uid&&!staff&&resourcesEnabled(process.env)&&allowance((await current()).settings,activeTier(await tx.billingAccount.findUnique({where:{userId:uid}}))).priority
     messages.push({priority,text:action.text.trim(),staff,time,nonce:action.nonce})
     const body=JSON.stringify(messages.slice(-100))
     if(prior)await tx.$executeRaw`UPDATE "SupportDesk" SET messages=${body}::jsonb,closed=${staff&&action.close===true},updated=now() WHERE id=${prior.id}`
     else await tx.$executeRaw`INSERT INTO "SupportDesk"(id,owner,messages) VALUES(${randomUUID()},${owner},${body}::jsonb)`
    }
   }
   const tickets=staff?await tx.$queryRaw<Ticket[]>`SELECT id,messages,closed,updated,coalesce(messages->-1->>'priority'='true',false) AS priority FROM "SupportDesk" ORDER BY closed ASC,priority DESC,updated DESC,id LIMIT 21 OFFSET ${offset}`:await tx.$queryRaw<Ticket[]>`SELECT id,messages,closed,updated FROM "SupportDesk" WHERE owner=${owner}`
   return NextResponse.json({...base,more:staff&&tickets.length>20,tickets:tickets.slice(0,20).map(({id,closed,messages,priority})=>({id,closed,priority,messages:messages.map(({text,time,staff})=>({text,time,staff}))}))})
  })
  if(post&&!uid&&reply.ok)reply.cookies.set("kv-support",guest+"."+hash("guest:"+guest),{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:2592000})
  return reply
 }catch{return fail("Could not reach the support inbox. Retry shortly.",503)}
}
export {handle as GET,handle as POST}

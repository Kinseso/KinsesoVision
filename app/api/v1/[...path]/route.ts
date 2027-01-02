import {preview} from "@/trust/storage"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
export const runtime="nodejs"
export const dynamic="force-dynamic"
async function route(req:Request){
 const fail=(message:string,status:number)=>Response.json({message},{status})
 if(new URL(req.url).pathname==="/api/v1/webhooks/billing" && req.method==="POST"){
   if(!process.env.STRIPE_TEST_WEBHOOK_SECRET || !req.headers.get("stripe-signature"))return fail("Webhook unavailable",403)
   try{return await preview(req)}catch{return fail("Receipt unavailable",503)}
 }
 // The specific care route performs its own stricter personal-member gate.
 if(/^\/api\/v1\/care-operations(?:\/|$)/.test(new URL(req.url).pathname))return fail("Care rehearsal endpoint unavailable",404)
 if(/^\/api\/v1\/staff-shifts(?:\/|$)/.test(new URL(req.url).pathname))return fail("Staff shift endpoint unavailable",404)
 const session=await getServerSession(authOptions)
 const id=(session?.user as {id?:string})?.id
 if(!id)return fail("Sign in required",401)
 if(/^\/api\/v1\/assistant(?:\/|$)/.test(new URL(req.url).pathname)&&(session?.user as {staffVerified?:boolean})?.staffVerified===true)return fail("Switch to your personal member session to use KSEE tasks.",403)
 if(/^\/api\/v1\/gateway\/checklist(?:\/|$)/.test(new URL(req.url).pathname)&&(session?.user as {staffVerified?:boolean})?.staffVerified===true)return fail("Switch to your personal member session to use the life checklist.",403)
 if(/^\/api\/v1\/push\/security-test(?:\/|$)/.test(new URL(req.url).pathname)&&
    ((session?.user as {staffVerified?:boolean})?.staffVerified===true||
     (session?.user as {adminVerified?:boolean})?.adminVerified===true||
     (session?.user as {chiefVerified?:boolean})?.chiefVerified===true))return fail("Switch to your personal member session to test security alerts.",403)
 if(req.method!=="GET" && req.headers.get("origin")!==new URL(req.url).origin)return fail("Invalid origin",403)
 const headers=new Headers(req.headers)
 headers.set("oai-authenticated-user-id",id)
 headers.delete("x-worker-key")
 try{return await preview(new Request(req.url,{headers,method:req.method,body:req.method==="GET"?undefined:await req.arrayBuffer()}),(session?.user as {adminVerified?:boolean})?.adminVerified===true?id:undefined)}
 catch{return fail("Preview storage unavailable. Check database and preview capacity.",503)}
}
export {route as GET,route as POST,route as DELETE,route as PUT,route as PATCH}

// Started by local-auth.py only. Exercise the real database transaction and
// server route, replacing only authentication, configuration and provider I/O.
const assert=require("node:assert/strict")
const {randomUUID}=require("node:crypto")
const ts=require("typescript")
const fs=require("node:fs")
const settings=require("../app/lib/business-settings.ts")
const env=process.env
assert.match(env.DATABASE_URL,/^postgresql:\/\/qa@127\.0\.0\.1:55437\/qa_[a-f0-9]{24}$/)
assert.match(env.QA_ID,/^[a-f0-9]{24}$/)
assert.equal(env.VERCEL_ENV,"preview")
const db=new (require("@prisma/client").PrismaClient)()
const paid="paid"+env.QA_ID
let user=paid
const config=settings.defaults()
config.creativeEnabled=true
config.ai.dailyPence=20
config.plans.professional.images=1
const pending=[]
let calls=0
Object.assign(env,{CREATIVE_APPROVED_MODELS:"gpt-image-2",CREATIVE_MODEL_MAX_PENCE:'{"gpt-image-2":{"image":10}}',OPENAI_API_KEY:"mock",CREATIVE_SPEND_APPROVED:"preview",
 CREATIVE_RATES_VALID_UNTIL:"2099-01-01",CREATIVE_MAX_PENCE:'{"image":10,"video":10}'})
global.fetch=async()=>{throw Error("No network allowed")}
const mocks={
 "node:crypto":require("node:crypto"),"@/app/lib/creative/credits":require("../app/lib/creative/credits.ts"),
 "next/server":{after:fn=>pending.push(fn)},
 "next-auth":{getServerSession:async()=>({user:{id:user}})},
 "@/app/lib/auth":{},"@/lib/prisma":{prisma:db},
 "@/app/lib/config-store":{current:async()=>({revision:1,settings:config})},
 "@/app/lib/business-settings":settings,
 "@/app/lib/entitlements":require("../app/lib/entitlements.ts"),
 "@/app/lib/creative/policy":require("../app/lib/creative/policy.ts"),
 "@/app/lib/creative/provider":{...require("../app/lib/creative/provider.ts"),configured:()=>({}),generate:async()=>{
  calls++
  return {bytes:Buffer.from("mock"),mime:"image/png"}
 }}
}
const route={}
const compiled=ts.transpileModule(fs.readFileSync("app/api/v1/creative-jobs/route.ts","utf8"),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
new Function("exports","require",compiled)(route,k=>mocks[k])
const origin="https://fixture.invalid"
const post=requestId=>route.POST(new Request(origin,{method:"POST",headers:{origin,"content-type":"application/json"},
 body:JSON.stringify({kind:"image",quote:"1/image/gpt-image-2/10",prompt:"Mock",rights:true,consent:true,requestId})}))
const asset=id=>route.GET(new Request(origin+"?id="+id))
async function run(){
 await db.$executeRaw`INSERT INTO "StudioCredits"(receipt,owner,category,credits,pence,actor) VALUES('test',${paid},'image',1,0,'qa')`
 const id=randomUUID()
 const duplicate=await Promise.all([post(id),post(id)])
 assert.deepEqual(duplicate.map(x=>x.status).sort(),[200,202])
 const race=await Promise.all([post(randomUUID()),post(randomUUID())])
 assert.deepEqual(race.map(x=>x.status).sort(),[202,429])
 assert.equal(pending.length,2)
 await Promise.all(pending.map(fn=>fn()))
 assert.equal(calls,2)
 const usage=await (await route.GET(new Request(origin))).json()
 assert.equal(usage.imagesUsed,1)
 assert.equal(usage.extra.image,0)
 config.ai.dailyPence=200
 assert.equal((await post(randomUUID())).status,429)
 config.ai.dailyPence=20
 assert.equal(await (await asset(id)).text(),"mock")
 user="free"+env.QA_ID
 assert.equal((await asset(id)).status,404)
 assert.equal((await post(randomUUID())).status,403)
 user=paid
 assert.equal((await route.DELETE(new Request(origin+"?id="+id,{method:"DELETE",headers:{origin}}))).status,200)
 assert.equal((await asset(id)).status,404)
 assert.equal((await post(randomUUID())).status,429)
 console.log("Concurrent budget, idempotency, private downloads and deletion passed with mock AI.")
}
run().finally(()=>db.$disconnect())

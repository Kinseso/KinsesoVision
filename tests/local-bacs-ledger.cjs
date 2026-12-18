// Disposable PostgreSQL only. Exercise the receiver's actual HMAC validation,
// deduplication and storage path with reversed event order and an extra replay.
const assert=require("node:assert/strict")
const {readFileSync}=require("node:fs")
const {createHash,createHmac,randomBytes}=require("node:crypto")
const {fixture,ref}=require("./bacs-monitor-fixture.cjs")
const {receive}=require("../scripts/bacs-sandbox/receiver.mjs")
assert.match(process.env.DATABASE_URL,/^postgresql:\/\/qa@127\.0\.0\.1:55437\/qa_[a-f0-9]{24}$/)
const db=new (require("@prisma/client").PrismaClient)()
const hash=id=>createHash("sha256").update(id).digest("hex")
const {run}=fixture()
const state={trial:{request:run.request,subscription:run.subscription},mandate:run.mandate,first:run.first,dates:run.dates}
const proof={test:"chargeback",complete:true,clean:true,evidence:{payment:hash("PM333"),payout:hash("EV333"),reversal:hash("EV334")}}
const env={GOCARDLESS_SANDBOX_WEBHOOK_SECRET:randomBytes(32).toString("hex"),BACS_QA_REPLAY_KEY:randomBytes(32).toString("hex")}
const payment=(id,action,number)=>({id,action,resource_type:"payments",links:{payment:number}})
async function deliver(events,replay=false){
 const body=JSON.stringify({events})
 const key=replay?env.BACS_QA_REPLAY_KEY:env.GOCARDLESS_SANDBOX_WEBHOOK_SECRET
 const headers={"Content-Type":"application/json","Origin":"https://api-sandbox.gocardless.com",
   "Webhook-Signature":createHmac("sha256",key).update(body).digest("hex")}
 if(replay)headers["X-Kinseso-Rehearsal"]="1"
 const r=await receive(new Request("https://example.invalid/api/billing/webhook",{method:"POST",body,headers}),env,async(channel,batch)=>{
    const [row]=await db.$queryRaw`SELECT kinseso_bacs_qa.accept_events(${channel},${JSON.stringify(batch)}::jsonb) AS n`
    return row.n
 })
 assert.equal(r.status,200)
}
async function seed(){
 const name=new URL(process.env.DATABASE_URL).pathname.slice(1)
 await db.$executeRawUnsafe('ALTER DATABASE "'+name+'" SET "neon.branch_id" = \'br-winter-bonus-abqrnwis\'')
 await db.$executeRawUnsafe("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='kinseso_bacs_receiver') THEN CREATE ROLE kinseso_bacs_receiver NOLOGIN; END IF; END $$")
 await db.$disconnect()
 await db.$executeRawUnsafe(readFileSync("scripts/bacs-sandbox/apply.sql","utf8"))
 await db.$executeRaw`INSERT INTO kinseso_bacs_qa.runs(ref,state) VALUES
   (${ref},${JSON.stringify(state)}::jsonb), ('d0adefb46156aef558e59dfdad3832fc',${JSON.stringify(proof)}::jsonb)`
 const first=payment("EVmanual","paid_out",run.first)
 await deliver([first,payment("EV334","charged_back","PM333")])
 await deliver([first,payment("EV333","paid_out","PM333")])
 await deliver([payment("EV103","paid_out",run.first)],true)
}
seed().finally(()=>db.$disconnect())

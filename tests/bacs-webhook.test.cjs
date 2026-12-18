const {test}=require("node:test")
const {createHmac}=require("node:crypto")
const assert=require("node:assert/strict")
const {receive}=require("../scripts/bacs-sandbox/receiver.mjs")
const env={GOCARDLESS_SANDBOX_WEBHOOK_SECRET:"fictional-sandbox-test-secret",BACS_QA_REPLAY_KEY:"fictional-replay-test-secret"}
const event={id:"EV00001",resource_type:"payments",action:"paid_out",links:{payment:"PM00001"},details:{description:"omit private data"}}
const raw=JSON.stringify({events:[event]},null,2)
function request({body=raw,signed=body,replay,secret=env.GOCARDLESS_SANDBOX_WEBHOOK_SECRET,origin="https://api-sandbox.gocardless.com",type="application/json"}={}){
 const headers={"Webhook-Signature":createHmac("sha256",secret).update(signed).digest("hex"),Origin:origin,"Content-Type":type}
 if(replay)headers["X-Kinseso-Rehearsal"]="1"
 return new Request("https://example.invalid/api/billing/webhook",{method:"POST",headers,body})
}
test("Webhook HMAC covers exact bytes, strips details and separates replays from provider receipts",async()=>{
 const rows=new Map()
 const save=async(source,batch)=>{
   for(const r of batch){
     assert.deepEqual(Object.keys(r).sort(),["action","event","kind","resource"])
     assert.doesNotMatch(JSON.stringify(r),/EV00001|PM00001|private/)
     rows.set(source+r.event,r)
   }
   return 1
 }
 for(const req of [request(),request(),request({secret:env.BACS_QA_REPLAY_KEY,replay:true})]){
   assert.equal((await receive(req,env,save)).status,200)
 }
 assert.equal(rows.size,2)
 assert.deepEqual([...rows.keys()].map(k=>k.slice(0,-64)),["sandbox","replay"])
})
test("Webhook rejects altered, malformed, cross-channel and oversized deliveries without writing",async()=>{
 let calls=0
 for(const [args,status] of [
  [{body:raw+" ",signed:raw},498],[{secret:env.BACS_QA_REPLAY_KEY},498],[{replay:true},498],
  [{origin:"https://api.gocardless.com"},403],[{type:"text/plain"},415],[{body:"{"},400],
  [{body:"x".repeat(262145)},413],[{body:JSON.stringify({events:[event,{...event,links:{}}]})},400]
 ]){
  assert.equal((await receive(request(args),env,async()=>++calls)).status,status)
 }
 assert.equal(calls,0)
})
test("Missing provider secret and unavailable storage are retryable without false acknowledgement",async()=>{
 assert.equal((await receive(request(),{BACS_QA_REPLAY_KEY:env.BACS_QA_REPLAY_KEY},assert.fail)).status,503)
 assert.equal((await receive(request(),env,async()=>{throw Error()})).status,503)
 assert.equal((await receive(request(),env,async()=>0)).status,200)
})

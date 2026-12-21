const test=require("node:test")
const assert=require("node:assert/strict")
const {DatabaseSync}=require("node:sqlite")
const {createHash,randomBytes,randomUUID}=require("node:crypto")
const {computerRequest,desktopOwner,desktopBackup}=require("../trust/desktop.ts")
const schema=require("../trust/sql.ts").default

function fixture(t){
 const db=new DatabaseSync(":memory:")
 t.after(()=>db.close())
 db.exec(schema)
 const origin="https://example.invalid/api/v1/desktop-backup"
 const member=randomUUID()
 const owner=createHash("sha256").update(member).digest("hex")
 const secret=randomBytes(32).toString("hex")
 const context={enabled:true,account:{password:"simulated",revision:0},run:()=>assert.fail("unexpected delegation")}
 const invoke=(access,r)=>desktopBackup(db,access,desktopOwner(db,access),secret,r,context.enabled,async()=>context.account,context.run)
 const web=(action,data={owner,consent:true})=>invoke({member,action},new Request(origin,{method:"POST",body:JSON.stringify(data)}))
 function call(token,action,data={},params={},extra={}){
  const r=new Request(origin+"?"+new URLSearchParams({action,...params}),{
   headers:{authorization:"Bearer "+token,...extra},
   method:action==="bytes"?"PUT":"POST",body:Buffer.isBuffer(data)?data:JSON.stringify(data)
  })
  const access=computerRequest(r,secret)
  if(!access)return new Response(null,{status:401})
  return invoke(access,r)
 }
 const pair=async()=>{
  const {code}=await (await web("issue")).json()
  const {key}=await (await call(code,"connect")).json()
  assert.ok(key)
  return key
 }
 return {db,owner,member,context,web,call,pair}
}

test("Pairing requires current account and consent, keeps one digest and rejects replay",async t=>{
 const {db,context,web,call,owner}=fixture(t)
 context.enabled=false
 assert.equal((await web("issue")).status,403)
 context.enabled=true
 assert.equal((await web("issue",{owner})).status,400)
 assert.equal((await web("issue",{owner:"different",consent:true})).status,403)
 const {code,expires}=await (await web("issue")).json()
 assert.equal((await web("issue")).status,409)
 assert.deepEqual(await (await web("status")).json(),{state:"pending",expires})
 const retained=()=>JSON.stringify(db.prepare("SELECT * FROM records").all())
 assert.ok(!retained().includes(code))
 assert.equal((await call(code,"check")).status,401)
 const changed=code.slice(0,-1)+(code.endsWith('a')?'b':'a')
 assert.equal((await call(changed,"connect")).status,401)
 for(const headers of [{Cookie:"other=1"},{Origin:"https://example.invalid"}])
  assert.equal((await call(code,"connect",{},{},headers)).status,401)
 const {key}=await (await call(code,"connect")).json()
 assert.ok(key&&!retained().includes(key))
 assert.equal((await call(code,"connect")).status,401)
 assert.equal((await call(key,"connect")).status,401)
 for(const action of ["revoke","status","issue","delete","evidence","playback"])
  assert.equal((await call(key,action)).status,401)
 assert.equal((await call(key,"check")).status,200)
 assert.equal((await call(key,"stop")).status,200)
 assert.equal((await call(key,"check")).status,401)
 assert.equal(retained(),"[]")
})

test("Cancelled codes, ten-minute codes and one-day computer connections expire",async t=>{
 t.mock.timers.enable({apis:["Date"],now:Date.now()})
 const {web,call,pair}=fixture(t)
 const code=async()=>(await (await web("issue")).json()).code
 const previous=await code()
 await web("revoke")
 const curr=await code()
 assert.equal((await call(previous,"connect")).status,401)
 t.mock.timers.tick(600000)
 assert.equal((await call(curr,"connect")).status,401)
 assert.deepEqual(await (await web("status")).json(),{state:"off"})
 const key=await pair()
 t.mock.timers.tick(86399999)
 assert.equal((await call(key,"check")).status,200)
 t.mock.timers.tick(1)
 assert.equal((await call(key,"check")).status,401)
 assert.deepEqual(await (await web("status")).json(),{state:"off"})
})

test("Storage pause, revocation, suspended member, role and password changes stop uploads",async t=>{
 const {context,web,call,pair}=fixture(t)
 const key=await pair()
 context.enabled=false
 assert.equal((await call(key,"init")).status,403)
 await web("revoke")
 context.enabled=true
 assert.equal((await call(key,"check")).status,401)
 const replacement=await pair()
 context.account.revision++
 assert.equal((await call(replacement,"check")).status,401)
 const next=await pair()
 context.account.password="changed"
 assert.equal((await call(next,"check")).status,401)
 const final=await pair()
 context.account=null
 assert.equal((await call(final,"init")).status,401)
})

test("Only pending recording parts can reach the import handler, without client identity or paths",async t=>{
 const {context,owner,member,call,pair}=fixture(t)
 const key=await pair()
 const meta={ext:"webm",bytes:128,capture:Date.now(),sha256:"a".repeat(64)}
 const id=randomUUID()
 for(const extra of [{filename:"private"},{owner},{ext:"txt"},{bytes:16000001},{sha256:"wrong"},{capture:0}]){
  assert.equal((await call(key,"init",{...meta,...extra})).status,400)
 }
 assert.equal((await call(key,"bytes",Buffer.alloc(128),{id,part:0})).status,400)
 context.run=async req=>{
  assert.equal(new URL(req.url).pathname,"/api/v1/imports/init")
  assert.equal(req.headers.get("oai-authenticated-user-id"),member)
  assert.equal(req.headers.get("authorization"),null)
  assert.deepEqual(await req.json(),{...meta,owner,source:"Watched folder",consent:true})
  return Response.json({data:{id,status:"Pending",parts:0,internal:"private",...meta}})
 }
 const result=await call(key,"init",meta,{},{"oai-authenticated-user-id":"different"})
 assert.deepEqual(await result.json(),{id,status:"Pending",parts:0,sha256:meta.sha256,bytes:meta.bytes})
 context.run=()=>assert.fail("unexpected delegation")
 assert.equal((await call(key,"complete",{},{id:randomUUID()})).status,400)
 assert.equal((await call(key,"bytes",Buffer.alloc(128),{id,part:4})).status,400)
 context.run=async req=>{
  assert.equal(new URL(req.url).pathname,"/api/v1/imports/"+id+"/complete")
  return Response.json({data:{status:"Verified",id,...meta,verified:Date.now()}})
 }
 assert.equal((await call(key,"complete",{},{id})).status,200)
 assert.equal((await call(key,"complete",{},{id})).status,400)
})

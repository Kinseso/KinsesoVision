const {test}=require("node:test")
const assert=require("node:assert/strict")
const {DatabaseSync}=require("node:sqlite")
const {createECDH,randomBytes,randomUUID}=require("node:crypto")
const {readFileSync}=require("node:fs")
const {reminderSystem,reminderDeliveryEnabled,parseReminderTick,HOP,DEVICE_LIFE,LATE,REMINDER_DEVICE,REMINDER_JOB}=require("../trust/reminders.ts")
const now=1770000000000,secret=randomBytes(32).toString("hex")
const fakeSub=()=>{const ec=createECDH("prime256v1");ec.generateKeys();return {endpoint:"https://fcm.googleapis.com/fcm/send/"+randomBytes(24).toString("hex"),keys:{auth:randomBytes(16).toString("base64url"),p256dh:ec.getPublicKey().toString("base64url")}}}
function fixture(){
 const db=new DatabaseSync(":memory:");db.exec(readFileSync("drizzle/0001_pilot.sql","utf8"))
 const work=[]
 const system=(time=now,enabled=true)=>reminderSystem(db,secret,enabled,x=>work.push(x),time)
 function item(owner,due){const id=randomUUID();db.prepare("INSERT INTO records(tenant,kind,id,body,created) VALUES(?,?,?,?,?)").run(owner,"assistant_workspace",id,JSON.stringify({kind:"reminder",title:"not for push",due,status:"open"}),now);return id}
 return {db,work,system,item}
}
function denied(fn,status){assert.throws(fn,e=>e?.status===status)}
test("Reminder opt-in is owner bound, encrypted, revocable, and never enabled by default",()=>{
 const {db,work,system,item}=fixture(), owner="owner-a",other="owner-b",sub=fakeSub()
 const id=item(owner,now+60000)
 assert.equal(system().state(owner).devices.length,0)
 denied(()=>system(now,false).connect(owner,sub),503)
 denied(()=>system().schedule(owner,id,"a".repeat(64)),403)
 denied(()=>system().connect(owner,{...sub,endpoint:"http://127.0.0.1/internal"}),400)
 const device=system().connect(owner,sub).devices[0].id
 const raw=db.prepare("SELECT body FROM records WHERE tenant=? AND kind=?").get(owner,REMINDER_DEVICE).body
 assert.ok(!raw.includes(sub.endpoint)&&!raw.includes(sub.keys.auth))
 assert.equal(system().state(other).devices.length,0)
 denied(()=>system().schedule(other,id,device),403)
 const otherDevice=system().connect(other,sub).devices[0].id
 assert.equal(otherDevice,device)
 assert.equal(system().state(owner).devices.length,0)
 denied(()=>system().schedule(owner,id,device),403)
 denied(()=>system().schedule(other,id,device),404)
 assert.equal(system().disconnect(other,"all").devices.length,0)
 assert.deepEqual(work,[])
 db.close()
})
test("Long-date checkpoint is durable and encrypted; retry publication remains idempotent; one push attempt only",()=>{
 const {db,work,system,item}=fixture(),owner="owner-a"
 const due=now+HOP+3600000,id=item(owner,due),device=system().connect(owner,fakeSub()).devices[0].id
 const pending=system().schedule(owner,id,device).jobs[0]
 assert.equal(pending.status,"pending")
 const first=work.pop();assert.equal(first.type,"publish");assert.equal(first.delay,HOP/1000)
 assert.equal(first.token.includes(owner),false)
 assert.equal(parseReminderTick("wrong-key",first.token,now),undefined)
 assert.equal(parseReminderTick(secret,(first.token[0]==="A"?"B":"A")+first.token.slice(1),now),undefined)
 assert.deepEqual(parseReminderTick(secret,first.token,now+HOP),first.tick)
 const repeat=system().schedule(owner,id,device);assert.equal(repeat.jobs[0].status,"pending");assert.equal(work.pop().key,first.key)
 system().receipt({kind:"queued",tick:first.tick})
 assert.equal(system().state(owner).jobs[0].status,"queued")
 assert.equal(system(now+HOP-1).tick(first.tick),"retry")
 assert.equal(system(now+HOP).tick(first.tick),"scheduled")
 const second=work.pop();assert.equal(second.type,"publish");assert.equal(second.delay,3600)
 assert.equal(system(now+HOP).tick(first.tick),"ignored")
 assert.equal(work.pop().key,second.key) // publish failure recovery from old checkpoint
 system(now+HOP).receipt({kind:"queued",tick:second.tick})
 assert.equal(system(now+HOP).tick(first.tick),"ignored")
 assert.deepEqual(work,[])
 assert.equal(system(due).tick(second.tick),"claimed")
 const sent=work.pop();assert.equal(sent.type,"push")
 assert.equal(system(due).state(owner).jobs[0].status,"attempted")
 assert.equal(system(due).tick(second.tick),"ignored")
 assert.deepEqual(work,[])
 denied(()=>system(due).schedule(owner,id,device),409)
 system(due).receipt({kind:"delivered",tick:second.tick,device,generation:sent.generation,accepted:true,expired:false})
 assert.equal(system(due).state(owner).jobs[0].status,"accepted")
 assert.equal(system(due).tick(second.tick),"ignored")
 assert.deepEqual(work,[])
 assert.ok(!JSON.stringify(sent.tick).includes("not for push"))
 db.close()
})
test("Cancellation, completion, account switch, expiry, maintenance and failed/unknown transport cannot replay",()=>{
 const {db,work,system,item}=fixture(),owner="owner-a",sub=fakeSub()
 const device=system().connect(owner,sub).devices[0].id
 const id=item(owner,now+60000)
 system().schedule(owner,id,device);let msg=work.pop()
 system().unschedule(owner,id)
 assert.equal(system(now+60000).tick(msg.tick),"ignored")
 system().schedule(owner,id,device);msg=work.pop()
 db.prepare("UPDATE records SET body=json_set(body,'$.status','done') WHERE tenant=? AND kind='assistant_workspace' AND id=?").run(owner,id)
 assert.equal(system(now+60000).tick(msg.tick),"ignored")
 assert.deepEqual(work,[])
 system().forget(owner,id)
 assert.equal(system().state(owner).jobs.length,0)
 const later=item(owner,now+120000)
 system().schedule(owner,later,device);msg=work.pop()
 // Reconnecting another member on the subscription revokes previous owner.
 system().connect("owner-b",sub)
 assert.equal(system(now+120000).tick(msg.tick),"ignored")
 const reconnected=system().connect(owner,sub).devices[0].id
 const maintenance=item(owner,now+180000)
 system().schedule(owner,maintenance,reconnected);msg=work.pop()
 assert.equal(system(now+180000,false).tick(msg.tick),"ignored")
 const delayed=item(owner,now+240000)
 system().schedule(owner,delayed,reconnected);msg=work.pop()
 assert.equal(system(now+240000+LATE+1).tick(msg.tick),"ignored")
 assert.equal(system(now+240000+LATE+1).state(owner).jobs.find(j=>j.id===delayed).status,"failed")
 const expired=item(owner,now+DEVICE_LIFE+60000)
 denied(()=>system().schedule(owner,expired,reconnected),409)
 const transport=item(owner,now+300000)
 system().schedule(owner,transport,reconnected);msg=work.pop()
 assert.equal(system(now+300000).tick(msg.tick),"claimed")
 const push=work.pop()
 system(now+300000).receipt({kind:"delivered",tick:msg.tick,device:push.device,generation:push.generation,accepted:false,expired:true})
 assert.equal(system(now+300000).state(owner).jobs.find(j=>j.id===transport).status,"failed")
 assert.equal(system(now+300000).state(owner).devices.length,0)
 assert.equal(system(now+300000).tick(msg.tick),"ignored")
 assert.deepEqual(work,[])
 db.close()
})

test("Reminder service worker displays generic content and opens only the Kinseso homepage",async()=>{
 const handlers={},shown=[],opened=[]
 const context={self:{addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{},registration:{showNotification:async(title,options)=>shown.push({title,options})},clients:{openWindow:async(path)=>opened.push(path)}}}
 require("node:vm").runInNewContext(readFileSync("public/trust/reminders/sw.js","utf8"),context)
 let pending
 handlers.push({data:{json:()=>({type:"ksee-reminder",title:"hidden",owner:"private",url:"https://example.invalid"})},waitUntil:p=>pending=p})
 await pending
 assert.equal(shown.length,1)
 assert.ok(!JSON.stringify(shown).includes("hidden")&&!JSON.stringify(shown).includes("private\"")&&!JSON.stringify(shown).includes("example.invalid"))
 assert.equal(shown[0].title,"KSEE reminder")
 handlers.push({data:{json:()=>({type:"camera"})},waitUntil:p=>pending=p})
 assert.equal(shown.length,1)
 handlers.notificationclick({notification:{close:()=>{},data:{url:"https://example.invalid"}},waitUntil:p=>pending=p})
 await pending
 assert.deepEqual(opened,["/"])
 assert.equal(handlers.fetch,undefined)
})

test("Reminder delivery remains disabled without explicit production activation and valid settings",()=>{
 const env={VERCEL:"1",VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main"}
 assert.equal(reminderDeliveryEnabled(env,secret,true,false),false)
 assert.equal(reminderDeliveryEnabled({...env,KSEE_REMINDER_DELIVERY_ENABLED:"false"},secret,true,false),false)
 const enabled={...env,KSEE_REMINDER_DELIVERY_ENABLED:"true"}
 assert.equal(reminderDeliveryEnabled(enabled,secret,true,false),true)
 assert.equal(reminderDeliveryEnabled({...enabled,VERCEL_ENV:"preview"},secret,true,false),false)
 assert.equal(reminderDeliveryEnabled({...enabled,VERCEL_GIT_COMMIT_REF:"feature"},secret,true,false),false)
 assert.equal(reminderDeliveryEnabled(enabled,"short",true,false),false)
 assert.equal(reminderDeliveryEnabled(enabled,secret,false,false),false)
 assert.equal(reminderDeliveryEnabled(enabled,secret,true,true),false)
})

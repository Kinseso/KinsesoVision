const {test}=require("node:test"),assert=require("node:assert/strict")
const {empty,view,apply}=require("../app/matchmaking/engine.ts")
const profile={adult:true,consent:true,age:30,identity:"Woman",city:"Leeds",goal:"Dating",interest:"Music",seeking:"Any adult",min:25,max:40,desired:"Art"}
function setup(){
 const b=empty()
 let now=1700000000000
 const read=u=>view(b,u,u==="admin",now)
 const act=(u,op,data={})=>apply(b,u,u==="admin",{op,...data},now)
 function add(u,p=profile){
  act(u,"request",{profile:p})
  const host=read(u).me.id
  act("admin","approve",{host})
  return host
 }
 const host=add("a"),guest=add("b"),other=add("c")
 const go=(u,op,data={})=>act(u,op,{host,...data})
 function party(){
  for(const [u,target] of [["b",guest],["c",other]]){
   go(u,"interest");go("a","invite",{target})
  }
  go("admin","schedule",{at:now+10000})
  for(const u of ["a","b","c"])go(u,"rsvp")
 }
 return {b,read,act,go,add,host,guest,other,party,tick:n=>now+=n}
}
test("Adults only, explicit opt-in, strict fields, no duplicates or self approval",()=>{
 const {act,read,go}=setup()
 for(const invalid of [{adult:false},{age:17},{min:17},{consent:false},{email:"a@example.invalid"},{max:20}]){
  assert.throws(()=>act("d","request",{profile:{...profile,...invalid}}))
 }
 assert.throws(()=>act("admin","request",{profile}))
 assert.throws(()=>act("a","request",{profile}))
 assert.throws(()=>go("a","interest"))
 act("d","request",{profile})
 assert.deepEqual(read("d").events,[])
 assert.throws(()=>act("d","approve",{host:read("d").me.id}))
 assert.equal(read("a").queue.length,0)
 assert.equal(read("admin").queue.length,4)
})
test("Preferences stay private and both ranges and goals apply",()=>{
 const {add,read,go}=setup()
 for(const [u,change] of [["d",{age:48}],["e",{seeking:"Man"}],["f",{goal:"Friendship"}]]){
  add(u,{...profile,...change})
  assert.throws(()=>go(u,"interest"))
 }
 assert.equal(read("a").events.length,3)
 const other=read("a").events[1].host
 for(const key of ["owner","desired","seeking","min","max"])assert.ok(!(key in other))
})
test("Administrator-led session needs accepted invitations, time, RSVP, attendance and a private mutual choice",()=>{
 const {go,read,party,guest,other,tick,add}=setup()
 add("d")
 assert.throws(()=>go("admin","schedule",{at:1700000001000}))
 party()
 assert.throws(()=>go("admin","open"))
 assert.throws(()=>go("b","open"))
 assert.throws(()=>go("d","rsvp"))
 assert.throws(()=>go("a","choose",{target:guest}))
 tick(10001);go("admin","open")
 for(const u of ["a","b","c"])go(u,"join")
 assert.throws(()=>go("b","speak",{line:"personal contact"}))
 go("b","speak",{line:"Hello everyone!"})
 assert.throws(()=>go("c","choose",{target:guest}))
 assert.equal(read("admin").events[0].session.present.length,3)
 assert.equal(read("admin").events[0].session.chat.length,1)
 assert.equal(read("d").events.some(e=>e.host.id===read("a").me.id),false)
 go("admin","finish")
 go("a","choose",{target:guest})
 assert.equal(read("c").events[0].session.choice,undefined)
 assert.equal(read("admin").events[0].session.choice,undefined)
 assert.throws(()=>go("c","confirm"))
 assert.throws(()=>go("a","choose",{target:other}))
 go("b","confirm")
 assert.equal(read("a").events[0].session.confirmed,true)
 assert.equal(read("c").events[0].session.confirmed,false)
})
test("Blocking, removal, cancellation, expiry and withdrawal revoke access",()=>{
 const {go,act,read,party,guest,tick,host}=setup()
 party()
 go("admin","cancel")
 assert.equal(read("a").events[0].session,null)
 go("a","report",{target:guest})
 assert.throws(()=>go("b","interest"))
 assert.ok(read("admin").log.some(l=>l.action==="report"))
 act("admin","remove",{host:guest})
 act("b","withdraw")
 assert.equal(read("b").me,null)
 assert.throws(()=>act("b","request",{profile}))
 act("a","withdraw")
 assert.ok(!read("c").events.some(e=>e.host.id===host))
 tick(15*86400000)
 assert.equal(read("admin").queue.length,0)
})

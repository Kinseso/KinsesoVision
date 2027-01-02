const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript")
const h=require("../app/health-care/shifts.ts")
const point=(local,offset="+00:00")=>({local,offset})
const interval=(start,end,paidBreak=0,unpaidBreak=0)=>({start:point(start),end:point(end),paidBreak,unpaidBreak})
const sample={zone:"Europe/London",scheduled:interval("2027-01-04T20:00","2027-01-05T08:00",30,60),actual:interval("2027-01-04T20:00","2027-01-05T09:00",30,60),approved:660}
const period={from:"2027-01-04",to:"2027-01-04"}
const id="123e4567-e89b-42d3-a456-426614174000",otherId="123e4567-e89b-42d3-a456-426614174001"
test("overnight integer minutes, paid breaks included, explicit date and DST gap/overlap",()=>{
 assert.ok(h.shiftSchema.safeParse(sample).success)
 assert.deepEqual(h.calculate(sample.scheduled,sample.zone),{start:Date.parse("2027-01-04T20:00:00Z"),end:Date.parse("2027-01-05T08:00:00Z"),elapsed:720,net:660,paidBreak:30,unpaidBreak:60})
 assert.equal(h.calculate(sample.actual,sample.zone).net,720)
 assert.deepEqual(h.offsetChoices("2027-03-28T01:30","Europe/London"),[])
 assert.deepEqual(h.offsetChoices("2027-10-31T01:30","Europe/London"),["+00:00","+01:00"])
 assert.equal(h.instant(point("2027-03-28T01:30","+00:00"),sample.zone),null)
 assert.equal(h.instant(point("2027-10-31T01:30","+00:00"),sample.zone)-h.instant(point("2027-10-31T01:30","+01:00"),sample.zone),3600000)
 assert.deepEqual(h.offsetChoices("2027-01-04T12:00","Asia/Kathmandu"),["+05:45"])
 const fall={start:point("2027-10-31T00:30","+01:00"),end:point("2027-10-31T02:30","+00:00"),paidBreak:0,unpaidBreak:30}
 assert.equal(h.calculate(fall,sample.zone).net,150)
 const spring={start:point("2027-03-28T00:30","+00:00"),end:point("2027-03-28T02:30","+01:00"),paidBreak:0,unpaidBreak:0}
 assert.equal(h.calculate(spring,sample.zone).net,60)
 for(const bad of [{...sample,owner:"other"},{...sample,actual:{...sample.actual,unpaidBreak:2000}},{...sample,zone:"not/a/zone"},{...sample,actual:null,approved:1},{...sample,actual:{...sample.actual,paidBreak:0.5}},{...sample,actual:{...sample.actual,end:point("2027-01-04T09:00")}}])assert.equal(h.shiftSchema.safeParse(bad).success,false)
 assert.equal(h.periodSchema.safeParse({from:"2027-01-01",to:"2028-02-01"}).success,false)
})
test("immutable revisions, replay/duplicate and overlap detection, approval difference, period totals and CSV safety",()=>{
 const created=h.changeLedger([],h.commands.parse({action:"create",id,data:sample}),"2027-01-04T12:00:00.000Z")
 assert.equal(created.kind,"create")
 const row=created.row
 assert.equal(h.changeLedger([row],{action:"create",id,data:sample},"later").kind,"unchanged")
 assert.equal(h.changeLedger([row],{action:"create",id:otherId,data:sample},"later").status,409)
 assert.equal(h.changeLedger([row],{action:"create",id:otherId,data:{...sample,scheduled:null,actual:interval("2027-01-05T09:00","2027-01-05T10:00"),approved:null}},"later").kind,"create")
 const edited=h.changeLedger([row],{action:"edit",id,revision:1,data:{...sample,approved:600}},"2027-01-05T12:00:00.000Z")
 assert.equal(edited.row.revision,2);assert.deepEqual(edited.row.history[0].data,sample)
 assert.equal(h.changeLedger([edited.row],{action:"delete",id,revision:1},"later").status,409)
 assert.equal(h.changeLedger([edited.row],{action:"delete",id,revision:2},"later").kind,"delete")
 assert.deepEqual(h.totals([edited.row],period),{scheduled:660,actual:720,approved:600,actualWithApproval:720,approvedCount:1,extra:0,unrecorded:0,rotaDifference:60,approvalDifference:120})
 const extra=h.changeLedger([],{action:"create",id,data:{...sample,scheduled:null,approved:null}},"later").row
 assert.equal(h.totals([extra],period).extra,1)
 assert.equal(h.totals([extra],period).approvalDifference,null)
 assert.equal(h.totals([extra],{from:"2027-01-05",to:"2027-01-05"}).actual,0)
 assert.match(h.ledgerCSV([edited.row]),/Earlier revision/)
 assert.match(h.ledgerCSV([edited.row]),/2027-01-04T20:00\+00:00/)
 for(const raw of ["=A1","+cmd","-cmd","@sum","\tfoo"," \r=1"])assert.match(h.csvCell(raw),/^"'/)
})
test("route derives owner from session; guest, staff, foreign origin and forged fields denied; two accounts cannot read/amend/delete each other",async()=>{
 let user,rows=new Map(),locks=0,unavailable=false
 const get=(owner,id)=>rows.get(owner+"|"+id)
 const db={
  $transaction:async cb=>cb(db),
  $queryRaw:async ([q],...args)=>{if(unavailable)throw Error("private fixture connection failure");if(q.includes("advisory")){locks++;return [{}]}assert.match(q,/WHERE owner=/);return [...rows.values()].filter(x=>x.owner===args[0]).map(({owner,...v})=>v)},
  $executeRaw:async ([q],...args)=>{
   if(q.includes("INSERT")){const [owner,id,payload,revision,changed]=args;rows.set(owner+"|"+id,{owner,id,payload:JSON.parse(payload),revision,changed});return 1}
   if(q.includes("UPDATE")){const [payload,revision,changed,owner,id,previous]=args,row=get(owner,id);assert.ok(row&&row.revision===previous);rows.set(owner+"|"+id,{...row,payload:JSON.parse(payload),revision,changed});return 1}
   if(q.includes("DELETE")){const [owner,id,revision]=args;assert.equal(get(owner,id)?.revision,revision);return Number(rows.delete(owner+"|"+id))}
   throw Error("Unexpected mutation")
  }
 }
 const route={},source=ts.transpileModule(fs.readFileSync("app/api/v1/staff-shifts/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function("exports","require",source)(route,key=>{
  if(key==="next-auth")return {getServerSession:async()=>user?{user}:null}
  if(key==="@/app/lib/auth")return {authOptions:{}}
  if(key==="@/app/lib/accountLimits")return {allowAttempt:async()=>true}
  if(key==="@/lib/prisma")return {prisma:db}
  if(key==="@/app/health-care/shifts")return h
  return require(key)
 })
 const url="https://sample.invalid/api/v1/staff-shifts"
 const read=(format="",confirmed=user?.id??"")=>route.GET(new Request(url+"?from=2027-01-04&to=2027-01-04"+format,{headers:{"x-kv-shift-session":confirmed}}))
 const write=(body,origin="https://sample.invalid",confirmed=user?.id??"")=>route.POST(new Request(url,{method:"POST",headers:{origin,"content-type":"application/json","x-kv-shift-session":confirmed},body:JSON.stringify(body)}))
 assert.equal((await read()).status,401)
 for(const role of ["staffVerified","adminVerified","chiefVerified"]){user={id:"staff",[role]:true};assert.equal((await read()).status,403);assert.equal((await read("&format=csv")).status,403);for(const action of ["create","edit","delete"])assert.equal((await write({action})).status,403)}
 user={id:"owner-a"};const command={action:"create",id,data:sample}
 assert.equal((await write(command,"https://other.invalid")).status,403)
 assert.equal((await read("","owner-b")).status,409)
 assert.equal((await write(command,"https://sample.invalid","owner-b")).status,409)
 assert.equal((await read("&from=2027-01-05")).status,400)
 assert.equal((await read("&resident=fictional")).status,400)
 assert.equal((await write({large:"x".repeat(9000)})).status,413)
 assert.equal((await write({...command,owner:"owner-b"})).status,400)
 assert.equal((await write(command)).status,200)
 const own=await (await read()).json();assert.equal(own.entries.length,1);assert.equal(own.totals.actual,720)
 assert.doesNotMatch(JSON.stringify(own),/owner-a/)
 user={id:"owner-b"};assert.equal((await read("&format=csv","owner-a")).status,409);assert.deepEqual((await (await read()).json()).entries,[])
 assert.equal((await write({action:"edit",id,revision:1,data:sample})).status,404)
 assert.equal((await write({action:"delete",id,revision:1})).status,404)
 assert.doesNotMatch(await (await read("&format=csv")).text(),new RegExp(id))
 user={id:"owner-a"};assert.equal((await write({action:"edit",id,revision:1,data:{...sample,approved:600}})).status,200)
 assert.match(await (await read("&format=csv")).text(),/Earlier revision/)
 assert.equal((await write({action:"delete",id,revision:2})).status,200)
 assert.equal(rows.size,0);assert.ok(locks>=4)
 unavailable=true;const unavailableRead=await read(),unavailableWrite=await write(command);assert.equal(unavailableRead.status,503);assert.equal(unavailableWrite.status,503);assert.doesNotMatch(await unavailableRead.text(),/fixture|connection failure/);assert.equal(rows.size,0)
})

test("ledger private boundaries and additive migration",()=>{
 const sql=fs.readFileSync("scripts/staff-shifts.sql","utf8");assert.match(sql,/PRIMARY KEY\(owner,id\)/);assert.match(sql,/REFERENCES "User"\(id\) ON DELETE CASCADE/);assert.match(sql,/REVOKE ALL ON "StaffShifts" FROM PUBLIC/);assert.doesNotMatch(sql,/\bDROP\b|\bALTER TABLE\b/i);assert.match(fs.readFileSync("middleware.ts","utf8"),/health\\\/staff-shifts/);assert.match(fs.readFileSync("app/api/v1/[...path]/route.ts","utf8"),/staff-shifts/);assert.match(fs.readFileSync("app/(sectors)/health/staff-shifts/page.tsx","utf8"),/force-dynamic/);assert.match(fs.readFileSync("app/health-care/StaffShifts.tsx","utf8"),/Private information has been cleared/);
})

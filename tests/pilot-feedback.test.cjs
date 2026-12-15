const {test}=require("node:test")
const assert=require("node:assert/strict")
const {questions,summarise,reportCSV}=require("../app/lib/pilot-feedback.ts")
const now=Date.now(),day=86400000
function row(thread,at,index){
 return {thread,at,answers:questions.map(([label,...options],i)=>label+" "+options[i===2?index:0])}
}
test("pilot report keeps the latest valid answers per conversation regardless of input order",()=>{
 const bad=row("private-fixture-782",now,0)
 bad.answers[0]="=private-fixture-782"
 const r=summarise([bad,row("private-fixture-782",now-1,3),row("private-fixture-782",now-day,0),row("two",now,2)],now,7)
 assert.deepEqual([r.valid,r.invalid,r.conversations,r.repeats],[3,1,2,1])
 assert.deepEqual(r.counts[2].options.map(x=>x.count),[0,0,1,1,0])
 assert.match(r.actions[0],/failed recovery/)
 assert.doesNotMatch(JSON.stringify(r)+reportCSV(r),/private-fixture-782/)
})
test("pilot report respects boundaries and ignores future responses",()=>{
 const data=[row("a",now-7*day,1),row("b",now-8*day,4),row("c",now+1,0)]
 assert.equal(summarise(data,now,7).valid,1)
 assert.equal(summarise(data,now,30).valid,2)
 assert.match(summarise([],now,7).actions[0],/Invite/)
})

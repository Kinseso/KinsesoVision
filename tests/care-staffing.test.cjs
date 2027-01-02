const test=require("node:test"),assert=require("node:assert/strict")
const {validProvider,validStaffing,staffingSummary,staffingBoundary}=require("../app/health-care/staffing-draft.ts")
const provider={type:"Staffing agency",region:"England example",registration:"Staff supply only; scope requires review"}
const staffing={site:"Residential care home",role:"Care assistant",staff:3,hours:8,days:["Sample day 1","Sample day 3"],window:"Night",requirements:["References and appropriate safeguarding checks"]}
test("fictional provider choices require exact fields, no company details",()=>{
 assert.ok(validProvider(provider))
 for(const v of [{...provider,name:"Real name"},{...provider,region:"AB12"},{...provider,registration:"CQC verified"},{type:"Staffing agency"},null])assert.equal(validProvider(v),false)
})
test("staff-hour calculations are bounded and strictly example-only",()=>{
 assert.deepEqual(staffingSummary(staffing),{shiftCount:2,staffHours:48})
 for(const v of [{...staffing,site:"Staffing agency"},{...staffing,worker:"Private person"},{...staffing,days:["2027-01-03"]},{...staffing,staff:11},{...staffing,staff:1.5},{...staffing,hours:24},{...staffing,days:[]},{...staffing,days:["Sample day 1","Sample day 1"]},{...staffing,requirements:[]},{...staffing,requirements:["Verified"]}])assert.equal(validStaffing(v),false)
})
test("server boundary cannot enable even in a preview",async()=>{
 for(const method of ["GET","POST","PATCH","DELETE"]){
  const r=staffingBoundary(method)
  assert.equal(r.status,method==="GET"?200:403)
  assert.equal(r.headers.get("cache-control"),"private, no-store")
  assert.deepEqual(await r.json(),{enabled:false,mode:"example-only"})
 }
})

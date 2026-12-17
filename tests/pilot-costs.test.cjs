const {test}=require("node:test")
const assert=require("node:assert/strict")
const {reconcile}=require("../scripts/pilot-costs.cjs")
test("offline project spending check rejects missing, mixed, overlapping and partial evidence",()=>{
 const project="proj_fixture",start=Date.UTC(2026,11,14)/1000,end=start+86400
 const row={project_id:project,amount:{currency:"usd",value:0.0208331}}
 const day={start_time:start,end_time:end,results:[row]}
 const report={data:[day],has_more:false}
 assert.deepEqual(reconcile(report,project,end,0.01),{postedMicrosUSD:"20834",conservativeHeadroomMicrosUSD:"969166",paidCallsEnabled:false})
 assert.equal(reconcile(report,project,end,1).conservativeHeadroomMicrosUSD,"0")
 for(const x of [{...report,has_more:true},{...report,data:[day,day]},{...report,data:[]}]){
  assert.throws(()=>reconcile(x,project,end,0))
 }
 assert.throws(()=>reconcile(report,"proj_another",end,0))
 assert.throws(()=>reconcile(report,project,end+1,0))
 assert.throws(()=>reconcile(report,project,end))
 for(const v of [[],[0],"0",null,-1])assert.throws(()=>reconcile(report,project,end,v))
})

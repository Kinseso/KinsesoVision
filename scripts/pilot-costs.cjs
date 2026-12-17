const {reconcile}=require("../app/lib/pilot-costs.cjs")
module.exports={reconcile}
if(require.main===module){
 try{
  const {report,project,through,pendingUSD}=JSON.parse(require('node:fs').readFileSync(0,"utf8"))
  console.log(JSON.stringify(reconcile(report,project,through,pendingUSD)))
 }catch{console.error("Incomplete cost evidence. Paid tests remain closed.");process.exitCode=1}
}

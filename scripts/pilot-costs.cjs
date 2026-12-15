// Offline audit only. Never queries a provider or enables spending.
const start=Date.UTC(2026,11,14)/1000
const held=20833n
function micros(value){
 if(!/^(0|[1-9]\d{0,7})(\.\d{1,12})?$/.test(String(value)))throw Error("Unsupported charge")
 const [whole,frac=""]=String(value).split(".")
 return BigInt(whole)*1000000n+BigInt((frac+"000000").slice(0,6))+BigInt(/[1-9]/.test(frac.slice(6)))
}
function reconcile(page,project,through,pending){
 if(!/^proj_[A-Za-z0-9_-]+$/.test(project)||!Number.isSafeInteger(through)||through<=start||
    page?.has_more!==false||page.next_page||!Array.isArray(page.data))throw Error("Require a complete project report")
 let t=start,total=0n,rows=0
 for(const bucket of page.data){
  if(bucket.start_time!==t||!Number.isSafeInteger(bucket.end_time)||bucket.end_time<=t||
   bucket.end_time-t>86400||!Array.isArray(bucket.results))throw Error("Missing or repeated bucket")
  for(const row of bucket.results){
   if(row.project_id!==project||row.amount?.currency!=="usd"||typeof row.amount.value!=="number")
    throw Error("Require project grouped USD costs")
   total+=micros(row.amount.value)
   rows++
  }
  t=bucket.end_time
 }
 if(!rows||!total||t!==through)throw Error("No confirmed charges or incomplete interval")
 const reserved=(total>held?total:held)+micros(pending)
 return {postedMicrosUSD:String(total),conservativeHeadroomMicrosUSD:String(reserved>=1000000n?0n:1000000n-reserved),paidCallsEnabled:false}
}
module.exports={reconcile}
if(require.main===module){
 try{
  const {report,project,through,pendingUSD}=JSON.parse(require('node:fs').readFileSync(0,"utf8"))
  console.log(JSON.stringify(reconcile(report,project,through,pendingUSD)))
 }catch{console.error("Incomplete cost evidence. Paid tests remain closed.");process.exitCode=1}
}

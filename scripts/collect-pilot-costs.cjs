// Run only on a trusted administrator workstation. No application imports.
const {reconcile}=require("./pilot-costs.cjs")
const start=Date.UTC(2026,11,14)/1000
async function collect({project,pendingUSD,key},request=fetch,now=Date.now()){
 const through=Math.floor(now/86400000)*86400
 if(!/^proj_[A-Za-z0-9_-]{1,120}$/.test(project)||typeof project!=="string"||
    typeof key!=="string"||!/^sk-admin-[A-Za-z0-9_-]+$/.test(key)||
    typeof pendingUSD!=="number"||!Number.isFinite(pendingUSD)||pendingUSD<0||
    through<=start)throw Error("Missing cost evidence")
 const report={data:[],has_more:false}
 const seen=new Set()
 let cursor
 try{
  do{
   const url=new URL("https://api.openai.com/v1/organization/costs")
   url.search=new URLSearchParams({start_time:String(start),end_time:String(through),
    limit:"31",bucket_width:"1d",project_ids:project,group_by:"project_id"})
   if(cursor)url.searchParams.set("page",cursor)
   const result=await request(url,{method:"GET",headers:{Authorization:"Bearer "+key},
    redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)})
   if(!result.ok)throw Error()
   const page=await result.json()
   if(!Array.isArray(page.data)||!page.data.length||page.data.length>31||typeof page.has_more!=="boolean")throw Error()
   for(const day of page.data){
    if(!Array.isArray(day.results))throw Error()
    report.data.push({start_time:day.start_time,end_time:day.end_time,results:day.results.map(row=>({
      project_id:row.project_id,amount:{currency:row.amount.currency,value:row.amount.value}
    }))})
   }
   cursor=page.next_page
   if(page.has_more){
    if(typeof cursor!=="string"||!cursor||cursor.length>2048||seen.has(cursor)||seen.size>=23)throw Error()
    seen.add(cursor)
   }else if(cursor)throw Error()
  }while(cursor)
  const totals=reconcile(report,project,through,pendingUSD)
  const file=JSON.stringify({project,report,through,pendingUSD})
  if(Buffer.byteLength(file)>1000000||file.includes(key))throw Error()
  return {file,totals}
 }catch{throw Error("Cost report unavailable or incomplete")}
}
module.exports={collect}
if(require.main===module){
 const env=process.env
 const run=async()=>{
  if(env.VERCEL||!process.argv[2]||!/^([0-9]+)(\.[0-9]{1,6})?$/.test(env.PILOT_PENDING_USD||""))throw Error()
  const {file,totals}=await collect({project:env.PILOT_PROJECT_ID,key:env.OPENAI_ADMIN_KEY,
    pendingUSD:Number(env.PILOT_PENDING_USD)})
  require("node:fs").writeFileSync(process.argv[2],file,{flag:"wx",mode:0o600})
  console.log(JSON.stringify(totals))
 }
 run().catch(()=>{console.error("Cost collection stopped. Verify access, project, outstanding charges and a new private output path. Paid calls remain closed.");process.exitCode=1})
}

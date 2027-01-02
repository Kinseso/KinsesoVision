const {directoryItems}=require("./directory-audit-loader.cjs")
const origin="https://www.kinsesogroups.co.uk"
const paths=directoryItems()
async function check(item){
 const started=Date.now()
 let url=new URL(item.path,origin)
 for(let n=0;n<=4;n++){
  if(url.origin!==origin||url.username||url.password||url.pathname.startsWith("/api/"))throw Error("Redirect outside page scope")
  const response=await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(15000)})
  if([301,302,303,307,308].includes(response.status)){
   await response.body?.cancel()
   url=new URL(response.headers.get("location"),url);continue
  }
  const body=await response.text()
  const ok=response.status===200&&response.headers.get("content-type")?.includes("text/html")&&
   !body.includes("NEXT_HTTP_ERROR_FALLBACK;404")&&!body.includes("Application error: a server-side exception")
  return {...item,status:response.status,ok,ms:Date.now()-started,landing:url.pathname}
 }
 throw Error("Redirect loop")
}
async function audit(){
 for(let i=0;i<paths.length;i+=2){
  const batch=await Promise.all(paths.slice(i,i+2).map(item=>check(item).catch(()=>({...item,ok:false,status:"unreachable"}))))
  for(const result of batch){console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1}
 }
}
if(require.main===module){
 if(process.argv.length===3&&process.argv[2]==="--manifest-only")console.log(JSON.stringify(paths))
 else if(process.argv.length!==2){console.error("Usage: node scripts/audit-menu.cjs [--manifest-only]");process.exitCode=2}
 else audit().catch(error=>{console.error("Menu audit failed:",error.message);process.exitCode=1})
}
module.exports={audit}

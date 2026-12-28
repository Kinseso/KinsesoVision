// Only these fixed provider endpoints receive submitted terms. Never fetch a user-supplied URL.
export type Hit={title:string;url:string;snippet:string;source:string;date?:string}
export const modes=["Web","Images","Videos","News"] as const
export type Mode=typeof modes[number]
type Item=Record<string,unknown>
const clean=(s:unknown,n=340)=>typeof s!=="string"?"":s.slice(0,2400).replace(/<[^>]*>/g,"")
 .replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/&nbsp;/g," ")
 .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g," ").replace(/\s+/g," ").trim().slice(0,n)

async function boundedJson(r:Response,limit:number){
 const reader=r.body?.getReader()
 if(!reader||Number(r.headers.get("content-length"))>limit)throw Error("Invalid size")
 const decoder=new TextDecoder("utf8",{fatal:true})
 let size=0,text=""
 try{
  while(true){
   const {value,done}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>limit)throw Error("Size limit")
   text+=decoder.decode(value,{stream:true})
  }
  return JSON.parse(text+decoder.decode())
 }finally{await reader.cancel().catch(()=>{})}
}

export async function readQuery(request:Request){
 const body=await boundedJson(new Response(request.body,{headers:request.headers}),2048)
 if(typeof body?.q!=="string"||typeof body.exact!=="boolean"||!modes.includes(body.mode))return
 const q=body.q.trim()
 if(!q||q.length>250||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(q))return
 return {q,mode:body.mode as Mode,exact:body.exact as boolean}
}

async function get(url:URL,signal:AbortSignal){
 const r=await fetch(url,{signal,redirect:"error",cache:"no-store",credentials:"omit",headers:{
  Accept:"application/json","User-Agent":"KinsesoSearch/1.0 (+https://www.kinsesogroups.co.uk/browser)"
 }})
 if(!r.ok||!r.headers.get("content-type")?.includes("application/json"))throw Error("Unavailable")
 return boundedJson(r,360000)
}
function list(x:unknown):Item[]{
 if(!Array.isArray(x))throw Error("Unexpected response")
 return x.slice(0,15).filter(y=>y&&typeof y==="object")
}
async function wiki(q:string,mode:Mode,signal:AbortSignal):Promise<Hit[]>{
 const media=mode==="Images"||mode==="Videos"
 const host=media?"https://commons.wikimedia.org":"https://en.wikipedia.org"
 const api=new URL("/w/rest.php/v1/search/page",host)
 const kind=mode==="Videos"?"video":"image"
 api.searchParams.set("q",media?"filetype:"+kind+" "+q:q)
 api.searchParams.set("limit",media?"12":"7")
 const pages=list((await get(api,signal)).pages)
 return pages.flatMap(row=>{
  const key=row.key
  if(typeof key!=="string"||!key||key.length>360||/[\\?#\u0000-\u001f]/.test(key)||/(^|\/)\.{1,2}($|\/)/.test(key))return []
  if(media&&(!key.startsWith("File:")||!(kind==="video"?/\.(webm|ogv|mp4)$/i:/\.(jpe?g|png|gif|tiff?|svg|webp|avif)$/i).test(key)))return []
  const title=clean(row.title,170).replace(/^File:/,"")
  const url=host+"/wiki/"+key.split("/").map(encodeURIComponent).join("/")
  if(!title)return []
  const summary=clean(row.excerpt)||clean(row.description)
  return [{title,url,source:media?"Wikimedia Commons":"Wikipedia",snippet:media?
   clean(row.description)||summary.split(/\s+(?:determination method|point in time|copyright status|media type|licen[cs]e|SHA-1)\b/i)[0].slice(0,140):summary}]
 }).slice(0,8)
}
async function government(q:string,mode:Mode,signal:AbortSignal):Promise<Hit[]>{
 const api=new URL("https://www.gov.uk/api/search.json")
 api.searchParams.set("q",q)
 api.searchParams.set("fields","title,link,description,public_timestamp")
 api.searchParams.set("count",mode==="News"?"10":"5")
 if(mode==="News"){
  api.searchParams.set("filter_content_store_document_type","news_story")
  api.searchParams.set("order","-public_timestamp")
 }
 const results=list((await get(api,signal)).results)
 return results.flatMap(row=>{
  const title=clean(row.title,170),path=row.link
  if(!title||typeof path!=="string"||!/^\/[a-z0-9][a-z0-9_./-]*$/i.test(path)||path.includes(".."))return []
  const date=clean(row.public_timestamp,10)
  return [{title,url:"https://www.gov.uk"+path,source:"GOV.UK",snippet:clean(row.description),...(/^\d{4}-\d\d-\d\d$/.test(date)?{date}:{})}]
 })
}
export async function liveSearch({q,mode,exact}:{q:string;mode:Mode;exact:boolean},requestSignal:AbortSignal){
 const signal=AbortSignal.any([requestSignal,AbortSignal.timeout(4800)])
 const words=exact?'"'+q.replace(/"/g,"")+'"':q
 const jobs:[string,Promise<Hit[]>][]=[]
 if(mode!=="News")jobs.push([mode==="Web"?"Wikipedia":"Wikimedia Commons",wiki(words,mode,signal)])
 if(mode==="News"||mode==="Web")jobs.push(["GOV.UK",government(words,mode,signal)])
 const answers=await Promise.allSettled(jobs.map(j=>j[1]))
 const hits:Hit[]=[],failed:string[]=[]
 answers.forEach((a,i)=>a.status==="fulfilled"?hits.push(...a.value):failed.push(jobs[i][0]))
 return {hits,failed}
}

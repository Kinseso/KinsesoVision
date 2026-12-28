import type {Hit,Mode} from "./sources"
const omit=new Set("the for a on at this to of from with by what is and in an how i my can are who where when do about that".split(" "))
function words(text:string){
 return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]
}
function terms(text:string){
 const all=words(text)
 const filtered=all.filter(w=>!omit.has(w))
 return [...new Set(filtered.length?filtered:all)].slice(0,24)
}
export function indexOfPages(rows:Hit[]){
 const lengths:number[]=[],postings=new Map<string,Map<number,number>>()
 rows.forEach(({title,snippet},i)=>{
  lengths[i]=0
  for(const [field,weight] of [[title,3],[snippet,1]] as const){
   for(const word of words(field)){
    const posting=postings.get(word)??new Map<number,number>()
    posting.set(i,(posting.get(i)||0)+weight)
    postings.set(word,posting)
    lengths[i]+=weight
   }
  }
 })
 const average=lengths.reduce((sum,x)=>sum+x,0)/rows.length||1
 return (q:string,exact=false)=>{
  const query=terms(q),scores=new Map<number,number>(),coverage=new Map<number,number>()
  for(const word of query){
   const hits=postings.get(word)
   if(!hits)continue
   const idf=Math.log(1+(rows.length-hits.size+0.5)/(hits.size+0.5))
   for(const [id,count] of hits){
    const norm=1.2*(0.25+0.75*lengths[id]/average)
    scores.set(id,(scores.get(id)||0)+idf*count*2.2/(count+norm))
    coverage.set(id,(coverage.get(id)||0)+1)
   }
  }
  const phrase=q.toLowerCase().trim()
  return [...scores].flatMap(([id,score])=>{
   const row=rows[id],title=row.title.toLowerCase()
   if((coverage.get(id)||0)<Math.ceil(query.length*0.55))return []
   if(exact&&!title.includes(phrase)&&!row.snippet.toLowerCase().includes(phrase))return []
   return [{row,score:score+(title===phrase?14:title.includes(phrase)?5:0)}]
  }).sort((a,b)=>b.score-a.score).map(x=>x.row)
 }
}
// Reciprocal rank fusion keeps a long provider response from burying the independent index.
export function combine(local:Hit[],remote:Hit[],mode:Mode,q=""){
 if(mode!=="Web")return remote
 const lanes=[local,remote.filter(r=>r.source==="Wikipedia"),remote.filter(r=>r.source==="GOV.UK")]
 const ranked=new Map<string,{row:Hit;score:number}>()
 lanes.forEach(rows=>rows.forEach((row,i)=>{
  const prior=ranked.get(row.url)
  ranked.set(row.url,{row,score:(prior?.score||0)+1/(4+i)+(row.title.toLowerCase()===q.toLowerCase().trim()?1:0)})
 }))
 return [...ranked.values()].sort((a,b)=>b.score-a.score).map(v=>v.row).slice(0,16)
}

// Query-biased TextRank over source extracts. Quote actual source sentences, never invent conclusions.
export function highlights(rows:Hit[],q:string){
 const query=terms(q)
 const exactTitle=rows.findIndex(r=>r.title?.toLowerCase()===q.toLowerCase().trim())
 const nodes=rows.slice(0,6).flatMap((r,id)=>r.snippet.split(/(?<=[.!?])\s+/).slice(0,3)
  .filter(s=>s.length>=42&&s.length<=245&&/[.!?]$/.test(s))
  .map(s=>({id,s,bag:new Set(terms(s))})))
 const edges=nodes.map((a,i)=>nodes.map((b,j)=>i===j?0:
  [...a.bag].filter(t=>b.bag.has(t)).length/Math.sqrt(a.bag.size*b.bag.size||1)))
 const sums=edges.map(row=>row.reduce((s,x)=>s+x,0))
 const weight=nodes.map(n=>{
  if(exactTitle>=0&&n.id!==exactTitle)return 0
  const matches=query.filter(t=>n.bag.has(t)).length
  return matches>=Math.ceil(query.length*0.5)?matches/(1+n.id):0
 })
 const total=weight.reduce((p,v)=>p+v,0)
 if(!total)return []
 const bias=weight.map(n=>n/total)
 let scores=bias
 for(let k=0;k<12;k++){
  scores=nodes.map((_,i)=>0.32*bias[i]+0.68*edges.reduce((s,row,j)=>s+scores[j]*(sums[j]?row[i]/sums[j]:bias[i]),0))
 }
 const output:{id:number;s:string}[]=[]
 for(const item of nodes.map((n,i)=>({...n,i})).sort((a,b)=>scores[b.i]-scores[a.i])){
  if(weight[item.i]&&!output.some(x=>x.id===item.id||x.s===item.s))output.push({id:item.id,s:item.s})
  if(output.length===2)break
 }
 return output
}
export function risky(url:URL){
 const h=url.hostname
 return h.includes("xn--")||h.startsWith("[")||/^\d+(\.\d+){3}$/.test(h)||!!url.port||h.split(".").length>5
}

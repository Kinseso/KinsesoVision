const {test}=require("node:test")
const assert=require("node:assert/strict")
const {combine,highlights,indexOfPages,risky}=require("../app/browser-engine/rank.ts")
const {readQuery,liveSearch}=require("../app/browser-engine/sources.ts")
const snapshot=require("../app/browser-engine/index.json")
test("Indexed public metadata covers only authorised pages and ranks matches independently",()=>{
 assert.ok(snapshot.pages.length>=26)
 assert.equal(new Set(snapshot.pages.map(p=>p.url)).size,snapshot.pages.length)
 for(const page of snapshot.pages){
  assert.match(page.url,/^https:\/\/www\.(gov\.uk|kinsesogroups\.co\.uk)\/[a-z0-9\/-]*$/)
  assert.doesNotMatch(page.url,/\/api\/|\/app\/|\/login|\/founder/)
  assert.ok(page.snippet&&page.title)
 }
 const lookup=indexOfPages(snapshot.pages)
 assert.equal(lookup("innovator founder visa")[0].url,"https://www.gov.uk/innovator-founder-visa")
 assert.ok(lookup("trustcloud").length)
 assert.equal(lookup("driving recording",true).length,0)
 assert.equal(lookup("absentterm").length,0)
 const page=snapshot.pages[0]
 assert.equal(combine([page],[{...page,source:"GOV.UK"}],"Web").length,1)
})
test("KSEE picks verbatim, non-duplicate source excerpts and skips unrelated queries",()=>{
 const one="Cloud backups protect recordings after an upload completes."
 const two="Secure backups help you recover uploaded recordings."
 const list=[one,two,one].map(snippet=>({snippet}))
 const out=highlights(list,"backups")
 assert.equal(out.length,2)
 for(const item of out)assert.equal(item.s,list[item.id].snippet)
 assert.deepEqual(highlights(list,"megabytes"),[])
})
test("Address warnings identify unusual domains and network destinations",()=>{
 for(const host of ["127.0.0.1","[::1]","xn--e1afmkfd.org","example.org:8080"])assert.ok(risky(new URL("https://"+host)))
 assert.equal(risky(new URL("https://www.gov.uk/")),false)
})
test("Search validates mode and query size before any source lookup",async()=>{
 const check=value=>readQuery(new Request("https://example.org",{method:"POST",body:JSON.stringify(value)}))
 assert.ok(!await check({q:"x",exact:false,mode:"anything"}))
 assert.ok(!await check({q:"x".repeat(251),exact:false,mode:"Web"}))
 await assert.rejects(check({q:"x".repeat(2100)}))
 assert.equal((await check({q:" c++ ",exact:false,mode:"News"})).q,"c++")
})
test("Only fixed HTTPS sources, encoded input, plain text and validated links",async t=>{
 const calls=[]
 t.mock.method(global,"fetch",async(url,opt)=>{
  calls.push(url)
  assert.equal(opt.redirect,"error")
  assert.equal(opt.credentials,"omit")
  assert.equal(opt.cache,"no-store")
  if(url.hostname==="en.wikipedia.org")return Response.json({pages:[{key:"Example",title:"<b>Title</b>",excerpt:"<b>A</b> &amp; B"},{key:"../escape",title:"bad"}]})
  return Response.json({results:[{title:"bad",link:"//example.com"},{title:"OK",link:"/good"}]})
 })
 const {hits,failed}=await liveSearch({mode:"Web",q:"C++ & A#1",exact:true},new AbortController().signal)
 assert.deepEqual(failed,[])
 assert.deepEqual(calls.map(u=>u.origin),["https://en.wikipedia.org","https://www.gov.uk"])
 for(const url of calls)assert.equal(url.searchParams.get("q"),'"C++ & A#1"')
 assert.deepEqual(hits.map(h=>h.url),["https://en.wikipedia.org/wiki/Example","https://www.gov.uk/good"])
 assert.equal(hits[0].snippet,"A & B")
})
test("One bad source cannot suppress other hits or surface response bodies",async t=>{
 t.mock.method(global,"fetch",async url=>url.hostname==="www.gov.uk"?new Response("private failure",{status:503}):Response.json({pages:[{key:"Example",title:"Example"}]}))
 const out=await liveSearch({mode:"Web",q:"test",exact:false},new AbortController().signal)
 assert.deepEqual(out.failed,["GOV.UK"])
 assert.equal(out.hits.length,1)
 assert.doesNotMatch(JSON.stringify(out),/private failure/)
})
test("Exact web titles lead and keep KSEE focused on the intended place",()=>{
 const top={title:"London",source:"Wikipedia",snippet:"London is the capital and largest city of England and the United Kingdom.",url:"https://en.wikipedia.org/wiki/London"}
 const other={title:"Transport for London",source:"Directory",snippet:"Transport for London runs a citywide network of buses and trains.",url:"https://tfl.gov.uk/"}
 const list=combine([other],[top],"Web","London")
 assert.equal(list[0],top)
 assert.deepEqual(highlights(list,"London"),[{id:0,s:top.snippet}])
})

const test=require("node:test")
const assert=require("node:assert/strict")
const ts=require("typescript")
const fs=require("node:fs")
function read(name,env={},deps={}){
 const out={}
 const code=ts.transpileModule(fs.readFileSync("app/"+name+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
 new Function("exports","process","require",code)(out,{env},key=>deps[key])
 return out
}
test("only main production advertises the public sitemap",()=>{
 for(const [VERCEL_ENV,VERCEL_GIT_COMMIT_REF] of [["preview","main"],["production","other"],["development","main"],[undefined,undefined]]){
  assert.deepEqual(read("robots",{VERCEL_ENV,VERCEL_GIT_COMMIT_REF}).default(),{rules:{userAgent:"*",disallow:"/"}})
 }
 const prod=read("robots",{VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main"}).default()
 assert.deepEqual(prod,{rules:{userAgent:"*",allow:"/"},sitemap:"https://www.kinsesogroups.co.uk/sitemap.xml"})
})
test("only reviewed public pages are listed for search engines",()=>{
 const pages=read("lib/public-pages")
 const articles=read("articles")
 const sitemap=read("sitemap",{},{"./articles":articles,"./lib/public-pages":pages}).default()
 const paths=["/","/blog","/fashion","/founder","/map","/releases","/trust","/trust/about","/trust/connect","/trust/demo",
  "/trust/evidence-vault","/trust/faq","/trust/ksee","/trust/pricing","/trust/privacy","/trust/securestream"]
 const guides=["/blog/compare-cover","/blog/first-clip","/blog/first-order","/blog/recording-check"]
 const origin="https://www.kinsesogroups.co.uk"
 assert.deepEqual(sitemap.map(item=>item.url).sort(),[...paths,...guides].sort().map(path=>origin+path))
 const titles=new Set()
 for(const path of [...paths,...guides]){
  const metadata=pages.isPublicPage(path)?pages.publicPage(path):pages.articlePage(articles.articles.find(a=>"/blog/"+a.slug===path))
  assert.equal(metadata.alternates.canonical,origin+path)
  assert.equal(metadata.openGraph.url,origin+path)
  assert.ok(metadata.description)
  assert.ok(!titles.has(metadata.title),path)
  titles.add(metadata.title)
 }
 for(const path of ["/trust/app/evidence","/trust/creators","/pricing","/login","/trust/unknown","constructor"])assert.equal(pages.isPublicPage(path),false)
})
test("old navigation links move directly to their replacements without carrying query strings",async()=>{
 for(const [route,destination] of [
  ["(sectors)/cloud/files","/trust/app/evidence"],["(sectors)/social/feed","/trust/creators"],["ai/device/list","/trust/app/devices"]
 ]){
  const handler=read(route+"/route")
  const request=new Request("https://www.kinsesogroups.co.uk/old?draft=sample",{headers:{accept:"text/html,application/xhtml+xml"}})
  const response=handler.GET(request)
  assert.equal(response.status,308)
  assert.equal(response.headers.get("location"),destination)
  assert.equal(await response.text(),"")
 }
})
test("the former device data API stays retired for non-page clients",()=>{
 const handler=read("ai/device/list/route")
 for(const accept of ["application/json","*/*","text/html;q=0, application/json",""]){
  const response=handler.GET(new Request("https://www.kinsesogroups.co.uk/ai/device/list",{headers:{accept}}))
  assert.equal(response.status,410)
  assert.equal(response.headers.get("vary"),"Accept")
  assert.equal(response.headers.get("location"),null)
 }
})

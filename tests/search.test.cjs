const test=require("node:test")
const assert=require("node:assert/strict")
const ts=require("typescript")
const fs=require("node:fs")
function read(name,env={}){
 const out={}
 const code=ts.transpileModule(fs.readFileSync("app/"+name+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
 new Function("exports","process",code)(out,{env})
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
 const paths=["/","/blog","/fashion","/founder","/map","/releases","/trust/about","/trust/privacy"]
 assert.deepEqual(pages.publicURLs.sort(),paths.map(path=>"https://www.kinsesogroups.co.uk"+path))
 for(const path of paths)assert.equal(pages.publicPage(path).alternates.canonical,"https://www.kinsesogroups.co.uk"+path)
})

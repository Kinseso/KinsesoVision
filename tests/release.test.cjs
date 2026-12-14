const {test}=require("node:test"),assert=require("node:assert/strict")
const ts=require("typescript"),fs=require("node:fs")
const code=ts.transpileModule(fs.readFileSync("middleware.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const prod={VERCEL:"1",VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",NEXTAUTH_SECRET:"example",DATABASE_URL:"postgresql://prod.example/db"}
const pilot="postgresql://ep-old-wind-sample.eu-west-2.aws.neon.tech/db"
function check(env,path="/",proto="https"){
 const out={}
 new Function("exports","require","process",code)(out,()=>({NextResponse:class extends Response{static next(){return new Response()}}}),{env})
 return out.middleware({headers:new Headers({"x-forwarded-proto":proto}),nextUrl:{pathname:path,search:"?view=friends"}})
}
test("Production isolates preview data and branch and rejects missing credentials",()=>{
 assert.equal(check(prod).status,200)
 for(const override of [{VERCEL_ENV:"preview"},{NEXTAUTH_SECRET:""},{DATABASE_URL:pilot},{DATABASE_URL:""},{VERCEL_GIT_COMMIT_REF:"trustcloud-development"}])assert.equal(check({...prod,...override}).status,503)
 assert.equal(check({...prod,VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"trustcloud-development",DATABASE_URL:pilot,TRUST_PREVIEW_SECRET:"x".repeat(32)}).status,200)
})
test("Retired routes stay blocked and APIs are private",()=>{
 assert.equal(check(prod,"/api/cloud/list").status,403)
 assert.equal(check(prod,"/api/v1/shop").headers.get("cache-control"),"private, no-store")
})
test("Production redirects HTTP to the secure canonical host and retains the requested view",()=>{
 const response=check(prod,"/trust/creators","http")
 assert.equal(response.status,308)
 assert.equal(response.headers.get("location"),"https://www.kinsesogroups.co.uk/trust/creators?view=friends")
 assert.equal(new URL(check(prod,"//other.example","http").headers.get("location")).hostname,"www.kinsesogroups.co.uk")
 assert.match(check(prod).headers.get("content-security-policy"),/upgrade-insecure-requests/)
})
test("Production restricts embedding, device permissions and caching",()=>{
 const h=check(prod,"/access").headers
 assert.match(h.get("strict-transport-security"),/max-age=31536000/)
 assert.equal(h.get("referrer-policy"),"same-origin")
 assert.match(h.get("permissions-policy"),/camera=\(self\)/)
 assert.equal(h.get("x-frame-options"),"SAMEORIGIN")
 assert.match(h.get("cache-control"),/no-store/)
})

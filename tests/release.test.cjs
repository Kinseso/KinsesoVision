const {test}=require("node:test"),assert=require("node:assert/strict")
const ts=require("typescript"),fs=require("node:fs")
const code=ts.transpileModule(fs.readFileSync("middleware.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const prod={VERCEL:"1",VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",NEXTAUTH_SECRET:"example",DATABASE_URL:"postgresql://prod.example/db"}
const pilot="postgresql://ep-old-wind-sample.eu-west-2.aws.neon.tech/db"
function check(env,path="/",proto="https",method="GET",headers={}){
 const out={}
 new Function("exports","require","process",code)(out,()=>({NextResponse:class extends Response{static next(){return new Response()}}}),{env})
 return out.middleware({method,headers:new Headers({"x-forwarded-proto":proto,...headers}),nextUrl:{pathname:path,search:"?view=friends"}})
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
 assert.equal(h.get("referrer-policy"),"no-referrer")
 assert.equal(check(prod,"/").headers.get("referrer-policy"),"same-origin")
 assert.match(h.get("permissions-policy"),/camera=\(\)/)
 assert.equal(h.get("x-frame-options"),"DENY")
 assert.match(h.get("cache-control"),/no-store/)
})
test("Account documents get unique nonces and cannot use device inputs or embedded frames",()=>{
 const seen=new Set()
 for(const path of ["/login","/login","/login/staff","/register","/access","/staff-setup","/admin","/trust/app/settings","/recording-check","/trust/app/incidents"]){
  const h=check(prod,path).headers
  assert.equal(h.get("x-frame-options"),"DENY")
  assert.equal(h.get("referrer-policy"),"no-referrer")
  assert.match(h.get("permissions-policy"),/camera=\(\), microphone=\(\), geolocation=\(\), display-capture=\(\)/)
  const csp=h.get("content-security-policy")
  for(const rule of ["frame-ancestors 'none'","base-uri 'none'","form-action 'self'","connect-src 'self'","script-src-attr 'none'"])
   assert.ok(csp.split("; ").includes(rule),path+" "+rule)
  if(path==="/recording-check" || path==="/trust/app/incidents")assert.match(csp,/media-src 'self' blob:/)
  const match=csp.match(/script-src 'nonce-([a-zA-Z0-9+/]{22}==)' 'strict-dynamic' 'self';/)
  assert.ok(match,path)
  assert.ok(!seen.has(match[1]))
  seen.add(match[1])
 }
 for(const path of ["/","/trust/creators","/trust/app/capture","/dating","/map"]){
  const h=check(prod,path).headers
  assert.match(h.get("permissions-policy"),/camera=\(self\), microphone=\(self\), geolocation=\(self\)/)
  assert.equal(h.get("x-frame-options"),"SAMEORIGIN")
  assert.doesNotMatch(h.get("content-security-policy"),/nonce-/)
 }
})

test("private pages and error responses discourage storage, indexing and off-site reuse",()=>{
 for(const path of ["/login","/register","/access","/admin","/orders","/profile","/payments","/studio/local","/trust/app/evidence","/trust/creators","/api/v1/control","/api/cloud/list"]){
  const h=check(prod,path).headers
  assert.equal(h.get("cache-control"),"private, no-store",path)
  assert.equal(h.get("cross-origin-resource-policy"),"same-origin",path)
  assert.match(h.get("x-robots-tag"),/noindex/,path)
  assert.equal(h.get("x-content-type-options"),"nosniff")
 }
 assert.match(check({...prod,NEXTAUTH_SECRET:""}).headers.get("cache-control"),/no-store/)
 assert.equal(check(prod,"/releases").headers.has("x-robots-tag"),false)
 for(const p of ["/login","/register","/access"])assert.match(check(prod,p).headers.get("content-security-policy"),/form-action 'self'/)
})
test("cross-site browser mutations stop at middleware, signed routes retain their own checks",()=>{
 for(const method of ["POST","PUT","PATCH","DELETE"]){
  for(const site of ["same-site","cross-site"]){
   const r=check(prod,"/api/v1/shop","https",method,{"sec-fetch-site":site})
   assert.equal(r.status,403)
   assert.match(r.headers.get("cache-control"),/no-store/)
  }
  assert.equal(check(prod,"/api/v1/shop","https",method,{"sec-fetch-site":"same-origin"}).status,200)
 }
 assert.equal(check(prod,"/api/auth/signin","https","POST",{origin:"null"}).status,403)
 for(const path of ["/api/billing/webhook","/api/v1/webhooks/billing"])
  assert.equal(check(prod,path,"https","POST").status,200)
 assert.equal(check(prod,"/login","https","GET",{"sec-fetch-site":"cross-site"}).status,200)
})
test("renewals preserve the sign-in deadline and expire legacy, invalid and missing identity claims",async()=>{
 const authCode=ts.transpileModule(fs.readFileSync("app/lib/auth.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const row={id:"member",password:await require("bcrypt").hash("example",4)}
 const api={},prisma={user:{findFirst:async()=>row,findUnique:async()=>row}}
 const initial=1800000000000,day=86400000
 let now=initial
 new Function("exports","require","process","Date",authCode)(api,k=>k==="./roles"?{member:async()=>undefined,staffInvite:()=>null}:k==="./accountLimits"?{allowAttempt:async()=>true}:k==="@/lib/prisma"?{prisma}:require(k),{env:{NEXTAUTH_SECRET:"fixture"}},{now:()=>now})
 const options=api.authOptions
 const user=await options.providers[0].options.authorize({email:"a@example.invalid",password:"example"},{headers:{}})
 const jwt=options.callbacks.jwt
 const token=await jwt({token:{sub:row.id},user})
 assert.equal(token.signedInAt,initial)
 assert.equal(options.session.maxAge,30*86400)
 now+=29*day
 const renewed=await jwt({token:{...token,iat:now/1000}})
 assert.equal(renewed.signedInAt,initial)
 const legacy=await jwt({token:{...token,signedInAt:undefined,iat:initial/1000}})
 assert.equal(legacy.signedInAt,initial)
 for(const change of [{sub:undefined},{signedInAt:null},{signedInAt:now+day},{signedInAt:undefined,iat:undefined}]){
  assert.equal(await jwt({token:{...token,...change}}),null)
 }
 now+=day
 for(const expired of [legacy,renewed])assert.equal(await jwt({token:{...expired,iat:now/1000}}),null)
})
test("release audit includes exactly the public menu",()=>{
 const directory={}
 const source=fs.readFileSync("app/Directory.tsx","utf8")
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}})
 const display=require("../app/lib/display-preferences.ts"),globalDisplay={}
 const component=ts.transpileModule(fs.readFileSync("app/GlobalDisplay.tsx","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}})
 new Function("exports","require",component.outputText)(globalDisplay,key=>key==="./lib/display-preferences"?display:require(key))
 new Function("exports","require",compiled.outputText)(directory,key=>key==="./GlobalDisplay"?globalDisplay:key==="./lib/display-preferences"?display:require(key))
 const expected=directory.groups.flatMap(([, ,items])=>items.map(([,path])=>path))
 assert.deepEqual(require("../scripts/public-menu.json"),expected)
 // CLI loader uses the actual static directory without requiring React components.
 const {directoryItems}=require("../scripts/directory-audit-loader.cjs")
 assert.equal(expected.length,56)
 assert.deepEqual(directoryItems().map(item=>item.path),expected)
 assert.ok(directoryItems().every(item=>item.group&&item.title))
 const manifestOnly=require("node:child_process").execFileSync(process.execPath,["scripts/audit-menu.cjs","--manifest-only"],{encoding:"utf8"})
 assert.deepEqual(JSON.parse(manifestOnly),directoryItems())
 for(const bad of [
  'export const groups=[["X",Icon,[["a","/api/v1/private"]]]] as const',
  'export const groups=[["X",Icon,[["a","//elsewhere.invalid"]]]] as const',
  'export const groups=[["X",Icon,[["a","/x"],["b","/x"]]]] as const',
  'export const groups=[["X",Icon,[["a",dynamicPath]]]] as const',
  'export const groups=[["X",Icon,[["a","/api"]]]] as const',
  'export const groups=[["X",Icon,[["a","/%61pi/v1/private"]]]] as const',
  'export const groups=[["X",Icon,[["a","/health?secret=sample"]]]] as const'
 ])assert.throws(()=>directoryItems(bad),/Invalid static directory/)
})
test("staff enrolment and admin pages deny framing and suppress referrers",()=>{
 for(const path of ["/staff-setup","/admin","/admin/settings","/login/staff","/trust/app/settings"]){
  const h=check(prod,path).headers
  assert.equal(h.get("x-frame-options"),"DENY")
  assert.match(h.get("content-security-policy"),/frame-ancestors 'none'/)
  assert.match(h.get("content-security-policy"),/form-action 'self'/)
  assert.equal(h.get("referrer-policy"),"no-referrer")
  assert.match(h.get("cache-control"),/no-store/)
  assert.match(h.get("x-robots-tag"),/noindex/)
 }
 for(const path of ["/access","/login","/login/staff","/register"])
  assert.equal(check(prod,path).headers.get("referrer-policy"),"no-referrer")
})
test("personal pages stay private while public profile and releases remain discoverable",()=>{
 for(const path of ["/dashboard","/devices/example","/dating/messages","/vault","/cloud","/social/chat","/finance","/pricing","/analytics"]){
  const h=check(prod,path).headers
  assert.match(h.get("cache-control"),/private, no-store/)
  assert.equal(h.get("cross-origin-resource-policy"),"same-origin")
  assert.match(h.get("x-robots-tag"),/noindex/)
 }
 for(const path of ["/","/founder","/releases","/blog","/fashion"])assert.equal(check(prod,path).headers.has("x-robots-tag"),false)
})

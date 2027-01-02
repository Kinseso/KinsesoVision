// Public, read-only checks against the canonical production origin.
import assert from "node:assert/strict"
const origin="https://www.kinsesogroups.co.uk"
const expected=process.argv[2]
if(expected&&!/^[a-f0-9]{12,40}$/.test(expected))throw Error("Invalid revision")
async function inspect(path,status=200){
 const response=await fetch(origin+path,{redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000)})
 assert.equal(response.status,status,path+" HTTP "+response.status)
 assert.equal(response.headers.get("x-content-type-options"),"nosniff",path)
 assert.ok(response.headers.get("strict-transport-security"),path)
 const privileged=["/admin","/staff-setup","/login","/login/staff","/access","/register","/trust/app/settings","/health/care-operations","/health/staff-shifts"].includes(path)
 assert.equal(response.headers.get("x-frame-options"),privileged?"DENY":"SAMEORIGIN",path)
 if(privileged){
  assert.match(response.headers.get("content-security-policy")||"",/frame-ancestors 'none'/,path)
  assert.equal(response.headers.get("referrer-policy"),"no-referrer",path)
  assert.match(response.headers.get("x-robots-tag")||"",/noindex/,path)
  assert.match(response.headers.get("cache-control")||"",/no-store/,path)
  assert.match(response.headers.get("permissions-policy")||"",/camera=\(\), microphone=\(\), geolocation=\(\)/,path)
  const nonce=response.headers.get("content-security-policy")?.match(/script-src 'nonce-([^']+)' 'strict-dynamic'/)?.[1]
  assert.ok(nonce,path+" missing script nonce")
  const html=await response.clone().text()
  assert.ok(html.includes('nonce="'+nonce+'"'),path+" missing matching nonce in HTML")
 }
 if(path.startsWith("/api/"))assert.match(response.headers.get("cache-control")||"",/no-store|no-cache|must-revalidate/,path)
 if(path.startsWith("/api/")||path==="/admin"||path==="/studio/local"){
  assert.equal(response.headers.get("cross-origin-resource-policy"),"same-origin",path)
  assert.match(response.headers.get("x-robots-tag")||"",/noindex/,path)
 }
 console.log(path,status)
 return response
}
const release=await (await inspect("/api/v1/release")).json()
if(expected)assert.equal(release.revision,expected.slice(0,12))
console.log("Release",release.version,release.revision)
assert.equal((await (await inspect("/api/v1/status")).json()).status,"available")
await inspect("/api/v1/control",403)
await inspect("/api/v1/push",401)
// Fictional care release checks are anonymous read-only; no identity, provider, save or booking.
assert.deepEqual(await (await inspect("/api/v1/care-staffing")).json(),{enabled:false,mode:"example-only"})
await inspect("/api/v1/care-operations?mode=residential",401)
await inspect("/api/v1/care-operations?mode=home-visit",401)
const carePrivate=await (await inspect("/health/care-operations")).text()
assert.match(carePrivate,/Care Operations Hub/)
await inspect("/api/v1/staff-shifts?from=2027-01-04&to=2027-01-05",401)
assert.match(await (await inspect("/health/staff-shifts")).text(),/Staff shift ledger/)
const careHub=await (await inspect("/health")).text()
assert.match(careHub,/Family care enquiry planner/)
assert.match(careHub,/Care organisations and temporary staffing/)
assert.match(careHub,/Private staff shifts &amp; timesheet/)
const key=await (await inspect("/api/v1/evidence-key")).json()
assert.match(key.publicKey,/^[A-Za-z0-9_-]{87}$/)
assert.deepEqual(Object.keys(key).sort(),["algorithm","publicKey"])
const worker=await inspect("/trust/alerts/sw.js")
assert.match(worker.headers.get("content-type")||"",/javascript/)
assert.match(await worker.text(),/notificationclick/)
const manifest=await (await inspect("/trust/alerts/manifest.webmanifest")).json()
assert.equal(manifest.display,"standalone")
assert.equal(manifest.start_url,"/trust/app/dashboard")
for(const path of ["/staff-setup","/login","/register","/login/staff","/access","/trust/app/settings"])await inspect(path)
for(const [path,marker] of [["/","AI Creative Pilot"],["/studio/local",release.localStudio?"Local editor":"temporarily unavailable"],["/releases","Back up several camera folders together"],["/trust/securestream","Camera without Wi-Fi?"],["/pricing","Subscription checkout is not yet available"],["/analytics","Business analytics"],["/admin","Staff access required"]]){
 const html=await (await inspect(path)).text()
 const body=html.replace(/<script[\s\S]*?<\/script>/gi,"").replace(/<[^>]*>/g," ")
 assert.ok(body.toLowerCase().includes(marker.toLowerCase()),"Missing release marker on "+path)
}

// This release job runs without installed packages. Use the manifest validated against Directory in CI.
const {readFileSync}=await import("node:fs")
const paths=JSON.parse(readFileSync(new URL("./public-menu.json",import.meta.url),"utf8"))
async function checkPage(path){
 let url=new URL(path,origin)
 for(let hop=0;hop<5;hop++){
  assert.ok(url.origin===origin&&!url.username&&!url.password&&!url.pathname.startsWith("/api/"),path)
  const r=await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(15000)})
  if([301,302,303,307,308].includes(r.status)){
   await r.body?.cancel()
   const target=r.headers.get("location")
   assert.ok(target,path)
   url=new URL(target,url)
   continue
  }
  assert.equal(r.status,200,path)
  assert.match(r.headers.get("content-type")||"",/text\/html/,path)
  assert.doesNotMatch(await r.text(),/NEXT_HTTP_ERROR_FALLBACK;404|Application error: a server-side exception/,path)
  return
 }
 throw Error("Too many redirects for "+path)
}
for(let i=0;i<paths.length;i+=2)await Promise.all(paths.slice(i,i+2).map(checkPage))
console.log("Verified public directory links",paths.length)

// The menu also links to private workspaces. Only the separate sitemap should
// contain canonical, public URLs. Check both on the actual deployed host.
const robots=await (await inspect("/robots.txt")).text()
assert.ok(robots.includes("Sitemap: "+origin+"/sitemap.xml"))
const xml=await (await inspect("/sitemap.xml")).text()
const listed=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1])
assert.ok(listed.includes(origin+"/")&&listed.includes(origin+"/trust/securestream"))
assert.equal(new Set(listed).size,listed.length)
async function checkListing(address){
 const {pathname}=new URL(address)
 assert.equal(address,origin+pathname)
 assert.match(pathname,/^\/[a-z0-9/-]*$/)
 const res=await inspect(pathname)
 assert.doesNotMatch(res.headers.get("x-robots-tag")||"",/noindex|\bnone\b/i,pathname)
 const html=(await res.text()).replace(/<script[\s\S]*?<\/script>/gi,"")
 const canonicals=html.match(/<link\b(?=[^>]*\brel="canonical")[^>]*>/gi)||[]
 assert.equal(canonicals.length,1,pathname)
 assert.ok(canonicals[0].includes('href="'+address+'"'),pathname)
 assert.doesNotMatch(html,/<meta\b(?=[^>]*name="(?:robots|googlebot)")[^>]*content="[^"]*(?:noindex|\bnone\b)/i,pathname)
}
for(let i=0;i<listed.length;i+=3)await Promise.all(listed.slice(i,i+3).map(checkListing))
for(const [oldPath,target] of [["/cloud/files","/trust/app/evidence"],["/social/feed","/trust/creators"],["/ai/device/list","/trust/app/devices"]]){
 const res=await fetch(origin+oldPath,{redirect:"manual",headers:{accept:"text/html"},signal:AbortSignal.timeout(15000)})
 assert.equal(res.status,308,oldPath)
 assert.equal(new URL(res.headers.get("location"),origin).href,origin+target)
 const page=await inspect(target)
 assert.match(page.headers.get("x-robots-tag")||"",/noindex/i,target)
}
console.log("Verified sitemap entries and old navigation links",listed.length)

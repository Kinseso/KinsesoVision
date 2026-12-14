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
 assert.equal(response.headers.get("x-frame-options"),"SAMEORIGIN",path)
 if(path.startsWith("/api/"))assert.match(response.headers.get("cache-control")||"",/no-store|no-cache|must-revalidate/,path)
 console.log(path,status)
 return response
}
const release=await (await inspect("/api/v1/release")).json()
if(expected)assert.equal(release.revision,expected.slice(0,12))
console.log("Release",release.version,release.revision)
assert.equal((await (await inspect("/api/v1/status")).json()).status,"available")
await inspect("/api/v1/control",403)
for(const [path,marker] of [["/","AI Creative Pilot"],["/studio/local",release.localStudio?"Local editor":"temporarily unavailable"],["/releases","What’s new"],["/pricing","Subscription checkout is not yet available"],["/analytics","Business analytics"],["/admin","Staff access required"]]){
 const html=await (await inspect(path)).text()
 const body=html.replace(/<script[\s\S]*?<\/script>/gi,"").replace(/<[^>]*>/g," ")
 assert.ok(body.toLowerCase().includes(marker.toLowerCase()),"Missing release marker on "+path)
}

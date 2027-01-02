// Verify the documented private queue route exists in the actual Next build output.
// This checks local/build-time artifacts only, not private runtime access.
import assert from "node:assert/strict"
import {readFileSync,existsSync} from "node:fs"
import {resolve,dirname,sep} from "node:path"
const root=process.cwd(),server=resolve(root,".next/server")
const config=JSON.parse(readFileSync(resolve(root,"vercel.json"),"utf8"))
const trigger=config.functions?.["app/api/queues/ksee-reminder/route.ts"]?.experimentalTriggers?.find(t=>t.topic==="ksee-reminder")
assert.ok(trigger?.type==="queue/v2beta"&&Number.isInteger(trigger.maxDeliveries)&&trigger.maxDeliveries>=1&&trigger.maxDeliveries<=5)
assert.equal(config.functions?.["app/api/v1/ksee-reminder/route.ts"],undefined)
const manifest=JSON.parse(readFileSync(resolve(server,"app-paths-manifest.json"),"utf8"))
assert.equal(manifest["/api/queues/ksee-reminder/route"],"app/api/queues/ksee-reminder/route.js")
assert.equal(manifest["/api/v1/ksee-reminder/route"],undefined)
const route=resolve(server,manifest["/api/queues/ksee-reminder/route"])
assert.ok(route.startsWith(server+sep)&&existsSync(route))
const trace=JSON.parse(readFileSync(route+".nft.json","utf8"))
assert.ok(Array.isArray(trace.files)&&trace.files.length>0)
for(const file of trace.files){
 assert.equal(typeof file,"string")
 const path=resolve(dirname(route),file)
 // Only verify existence within this built checkout; never read traced file content.
 assert.ok(path.startsWith(root+sep)&&existsSync(path),"Private queue trace target missing/outside checkout")
}
console.log("Private KSEE queue route and traced build artifacts verified: "+trace.files.length+" files; no public invocation attempted.")

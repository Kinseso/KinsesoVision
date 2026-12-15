const {test}=require("node:test")
const assert=require("node:assert/strict")
const {inspectCopy,fingerprint,maxZipBytes}=require("../trust/lib/check-copy.ts")
const {recoveryCopy,recoveryBundle}=require("../trust/lib/recovery.ts")
const {archive}=require("../trust/lib/archive.ts")
const segment=capture=>({capture,data:new Blob(["synthetic"+capture]),motion:0})
test("single and grouped recordings reproduce their exact backup hashes",async()=>{
 const items=[segment(200),segment(100)]
 const a=await recoveryCopy(items[0])
 const report=await inspectCopy(a)
 assert.equal(report.sha256,require("node:crypto").createHash("sha256").update(Buffer.from(await a.arrayBuffer())).digest("hex"))
 assert.equal(report.clips[0].sha256,await fingerprint(items[0].data))
 const group=await inspectCopy(await recoveryBundle(items))
 assert.deepEqual(group.clips.map(x=>Date.parse(x.captureUTC)),[100,200])
 assert.equal(group.bytes,items[0].data.size*2)
})
test("reject modified payload, directory, compressed flags, oversized, appended and truncated input",async()=>{
 const zip=await recoveryBundle([segment(123)])
 const bytes=new Uint8Array(await zip.arrayBuffer())
 for(const offset of [6,8,50,bytes.length-30,bytes.length-1]){
  const altered=bytes.slice();altered[offset]^=1
  await assert.rejects(inspectCopy(new Blob([altered])))
 }
 for(const item of [new Blob([zip,"x"]),zip.slice(0,-1),new Blob(),{size:maxZipBytes+1}])await assert.rejects(inspectCopy(item))
})
test("reject inconsistent clip contents even when the new ZIP has valid CRCs",async()=>{
 const bytes=Buffer.from("x")
 const manifest=Buffer.from(JSON.stringify({status:"unverified-local-copy",captureUTC:new Date(100).toISOString(),bytes:1,sha256:"0".repeat(64)},null,2))
 for(const path of ["pending.webm","../pending.webm"]){
  await assert.rejects(inspectCopy(archive([[path,bytes],["local-copy.json",manifest]])))
 }
})

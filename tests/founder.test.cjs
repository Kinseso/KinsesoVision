const {test}=require("node:test")
const assert=require("node:assert/strict")
const {inspectCopy,fingerprint}=require("../trust/lib/check-copy.ts")
const {recoveryCopy}=require("../trust/lib/recovery.ts")
test("public demo verifies the exact fixture and rejects its modified backup",async()=>{
 const data=new Blob([require("node:fs").readFileSync("public/trustcloud-demo.webm")])
 assert.equal(data.size,20523)
 assert.equal(await fingerprint(data),"1fe921c8dd233d537efa1809dba5d98c3886cd2196641a2f5e9bee3fe1061cc0")
 const zip=await recoveryCopy({capture:Date.UTC(2026,0,1),motion:0,data})
 assert.equal((await inspectCopy(zip)).clips[0].sha256,await fingerprint(data))
 const bytes=new Uint8Array(await zip.arrayBuffer())
 bytes[60]^=1
 await assert.rejects(inspectCopy(new Blob([bytes])))
})

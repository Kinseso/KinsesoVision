const {test}=require("node:test")
const assert=require("node:assert/strict")
const {seal,unseal}=require("../app/lib/creative/backup.ts")
const {blank,scene}=require("../app/lib/creative/project.ts")
const phrase="QA passphrase only"
const bytes=Buffer.from("89504e470d0a1a0a","hex")
const image={id:crypto.randomUUID(),file:new Blob([bytes],{type:"image/png"})}
const clip={...scene("Sample headline"),approved:true,media:image.id}
const project={...blank(),scenes:[clip,{...clip}]}
test("encrypted timeline embeds shared files once, omits unreferenced media and resets approvals",async()=>{
 const blob=await seal(project,[image,{id:crypto.randomUUID(),file:new Blob(["ignored"])}],phrase)
 assert.ok(!Buffer.from(await blob.arrayBuffer()).includes("Sample headline"))
 const saved=await unseal(blob,phrase)
 assert.equal(saved.assets.length,1)
 assert.deepEqual(Buffer.from(await saved.assets[0].file.arrayBuffer()),bytes)
 assert.equal(saved.project.scenes[1].title,"Sample headline")
 assert.ok(saved.project.scenes.every(s=>!s.approved))
 assert.ok(project.scenes.every(s=>s.approved))
})
test("randomised encryption and integrity checks reject changed bytes, incorrect passwords and truncated archives",async()=>{
 const first=await seal(blank(),[],phrase)
 const second=await seal(blank(),[],phrase)
 const raw=new Uint8Array(await first.arrayBuffer())
 assert.notDeepEqual(raw,new Uint8Array(await second.arrayBuffer()))
 raw[raw.length-1]^=1
 await assert.rejects(unseal(new Blob([raw]),phrase))
 await assert.rejects(unseal(first,phrase+"!"))
 await assert.rejects(unseal(first.slice(0,18),phrase))
 await assert.rejects(seal(blank(),[],"short"))
})
test("media links, signatures, roles and size limits are checked before saving",async()=>{
 await assert.rejects(seal(project,[],phrase))
 await assert.rejects(seal({...project,music:image.id},[image],phrase))
 await assert.rejects(seal(project,[{...image,file:new Blob(["<svg/>"],{type:"image/png"})}],phrase))
 await assert.rejects(seal(project,[{...image,file:{size:12_000_001}}],phrase))
 await assert.rejects(unseal({size:33_000_000},phrase))
})

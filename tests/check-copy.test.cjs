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
test("case and vault ZIPs bind the original recording, case revision and notes",async()=>{
 const {caseArchive}=require("../trust/lib/check-copy.ts")
 const video=new Blob(["synthetic recording"])
 const clip={capture:3000,id:"clip-1",bytes:video.size,sha256:await fingerprint(video),status:"Verified"}
 const item={id:"test-case",title:"Parked vehicle",clip:clip.id,rev:1,notes:"Sample review"}
 const zip=await caseArchive(item,clip,video)
 const report=await inspectCopy(zip)
 assert.equal(report.clips[0].sha256,clip.sha256)
 assert.equal(report.caseSHA256,await fingerprint(new Blob([JSON.stringify(item,null,2)])))
 const body=Buffer.from(await video.arrayBuffer())
 const vault=archive([["original.webm",body],["manifest.json",Buffer.from(JSON.stringify(clip))]])
 assert.equal((await inspectCopy(vault)).clips[0].sha256,clip.sha256)
 const manifest={format:"kinseso-case-v1",...clip,caseId:item.id,revision:1,caseSHA256:report.caseSHA256}
 for(const [notes,meta] of [[{...item,notes:"Changed"},manifest],[item,{...manifest,revision:2}],[item,{...manifest,id:"other"}]]){
   await assert.rejects(inspectCopy(archive([["original.webm",body],["case.json",Buffer.from(JSON.stringify(notes,null,2))],["manifest.json",Buffer.from(JSON.stringify(meta))]])))
 }
 for(const data of [{id:"other"},{status:"Expired"},{sha256:"0".repeat(64)}])
   await assert.rejects(caseArchive(item,{...clip,...data},video))
 await assert.rejects(inspectCopy(new Blob([zip,"extra"])))
})
test("public training case contains the exact staged dashcam recording and a separate digest",async()=>{
 const read=require("node:fs").readFileSync
 const report=await inspectCopy(new Blob([read("public/trustcloud/training-case.zip")]))
 assert.match(report.caseSHA256,/^[0-9a-f]{64}$/)
 assert.equal(report.clips[0].sha256,await fingerprint(new Blob([read("public/trustcloud/cabin.webm")])))
 assert.ok(read("app/recording-check/page.tsx","utf8").includes(report.sha256))
})

test("case exports must match any saved recording reference, including after retention",async()=>{
 const {caseArchive}=require("../trust/lib/check-copy.ts")
 const video=new Blob(["test footage"])
 const recording={capture:3000,bytes:video.size,sha256:await fingerprint(video)}
 const clip={...recording,id:"clip",status:"Verified"}
 const item={id:"case",rev:0,title:"Test",clip:clip.id,recording}
 const result=await inspectCopy(await caseArchive(item,clip,video))
 assert.equal(result.clips[0].sha256,clip.sha256)
 for(const change of [{sha256:"0".repeat(64)},{capture:3001},{bytes:1}]){
  const altered={...item,recording:{...recording,...change}}
  await assert.rejects(caseArchive(altered,clip,video))
  const notes=Buffer.from(JSON.stringify(altered))
  const manifest={...clip,format:"kinseso-case-v1",caseId:item.id,revision:0,caseSHA256:await fingerprint(new Blob([notes]))}
  await assert.rejects(inspectCopy(archive([["original.webm",Buffer.from(await video.arrayBuffer())],
   ["case.json",notes],["manifest.json",Buffer.from(JSON.stringify(manifest))]])))
 }
})

test("three-clip sample only releases playable footage after the complete timeline matches",async()=>{
 const {readFileSync}=require("node:fs")
 const {caseArchive,timelineArchive}=require("../trust/lib/check-copy.ts")
 const data=readFileSync("public/trustcloud/practice-timeline.zip")
 let clips
 const report=await inspectCopy(new Blob([data]),rows=>clips=rows)
 assert.ok(readFileSync("app/recording-check/page.tsx","utf8").includes(report.sha256))
 assert.deepEqual(clips.map(c=>c.main),[false,true,false])
 assert.deepEqual(clips.map(c=>c.moments.length),[1,1,1])
 assert.ok(clips[0].capture<clips[1].capture && clips[1].capture<clips[2].capture)
 const entries=[]
 for(let i=0;data.readUInt32LE(i)===0x04034b50;){
   const head=i+30+data.readUInt16LE(i+26)
   entries.push([data.toString("utf8",i+30,head),data.subarray(head,head+data.readUInt32LE(i+18))])
   i=head+data.readUInt32LE(i+18)
 }
 const item=JSON.parse(entries[3][1]), meta=JSON.parse(entries[4][1])
 assert.deepEqual(entries.map(e=>e[0]),["clip-01.webm","clip-02.webm","clip-03.webm","case.json","manifest.json"])
 await assert.rejects(caseArchive(item,{...item.recording,id:item.clip,status:"Verified"},clips[1].video))
 const videos=new Map(meta.clips.map((c,i)=>[c.id,clips[i].video]))
 assert.equal(await fingerprint(await timelineArchive(item,videos)),report.sha256)
 videos.delete(meta.clips[0].id)
 await assert.rejects(timelineArchive(item,videos))
 for(const modify of [
   rows=>rows.splice(2,1),
   rows=>{[rows[0][1],rows[2][1]]=[rows[2][1],rows[0][1]]},
   rows=>rows[1][1][50]^=1,
   rows=>rows[3][1]=Buffer.from(JSON.stringify({...item,moments:[]},null,2)),
   rows=>rows[4][1]=Buffer.from(JSON.stringify({...meta,main:meta.clips[0].id},null,2)),
 ]){
   const rows=entries.map(([path,bin])=>[path,Buffer.from(bin)])
   modify(rows)
   let played=false
   await assert.rejects(inspectCopy(archive(rows),()=>played=true))
   assert.equal(played,false)
 }
 const tampered=Buffer.from(data)
 tampered[tampered.length-30]^=1
 await assert.rejects(inspectCopy(new Blob([tampered])))
})

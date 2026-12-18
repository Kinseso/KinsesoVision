const {test}=require("node:test")
const assert=require("node:assert/strict")
const {inspectCopy,caseArchive,timelineArchive,fingerprint}=require("../trust/lib/check-copy.ts")
const {matchesFormat,extension,importBytes}=require("../trust/lib/video-files.ts")
const {scan,backUp}=require("../trust/lib/file-backup.ts")
const {playback}=require("../trust/lib/playback.ts")
const avi=Buffer.concat([Buffer.from("RIFF....AVI LIST....hdrl"),Buffer.alloc(64)])
const mov=Buffer.concat([Buffer.from("\x00\x00\x00\x18ftypqt  "),Buffer.alloc(64)])
test("a watched folder waits for stable file versions and skips unrelated files and directories",async()=>{
 const files=[new File([avi],"Front.AVI",{lastModified:7}),new File(["doc"],"notes.txt"),{size:importBytes+1,name:"large.mp4"}]
 const dir={async *values(){yield {kind:"directory"};for(const f of files)yield {kind:"file",getFile:async()=>f}}}
 const saved=new Map()
 const first=await scan(dir,new Map(),saved)
 assert.equal(first.ready.length,0)
 assert.deepEqual([first.large,first.other,first.settling],[1,1,1])
 files[0]=new File([avi],"Front.AVI",{lastModified:8})
 const changed=await scan(dir,first.versions,saved)
 assert.equal(changed.ready.length,0)
 const ready=await scan(dir,changed.versions,saved)
 assert.equal(ready.ready[0],files[0])
 saved.set(files[0].name,ready.versions.get(files[0].name))
 assert.equal((await scan(dir,ready.versions,saved)).ready.length,0)
 files.shift()
 await scan(dir,ready.versions,saved)
 assert.equal(saved.size,0)
})
test("container allowlist and local rejections occur before any upload",async()=>{
 assert.equal(extension("DASH.MOV"),"mov")
 assert.equal(extension("file.avi.exe"),null)
 for(const [bytes,ext] of [[avi,"avi"],[mov,"mov"]]){
   const raw=Uint8Array.from(bytes).buffer
   assert.ok(matchesFormat(raw,ext))
   assert.ok(!matchesFormat(raw,"webm"))
 }
 await assert.rejects(backUp(new File(["not a movie"],"road.mp4")),/Unsupported/)
 await assert.rejects(backUp({size:importBytes+1}),/16 MB/)
 const response=playback(Uint8Array.from(avi).buffer,"bytes=1-9","avi")
 assert.equal(response.status,206)
 assert.equal(response.headers.get("content-type"),"video/x-msvideo")
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),avi.subarray(1,10))
})
test("manual imports survive vault case checks, including mixed-format timelines",async()=>{
 async function clip(raw,ext,capture){
   const video=new Blob([raw])
   return {id:ext,capture,ext,bytes:video.size,sha256:await fingerprint(video),status:"Verified"}
 }
 const first=await clip(avi,"avi",100),second=await clip(mov,"mov",200)
 const item={id:"case",title:"Parked test",rev:1,clip:first.id,recording:first}
 const zip=await caseArchive(item,first,new Blob([avi]))
 assert.equal((await inspectCopy(zip)).clips[0].file,"original.avi")
 const group=await timelineArchive({...item,context:[second]},new Map([[first.id,new Blob([avi])],[second.id,new Blob([mov])]]))
 let videos=[]
 const report=await inspectCopy(group,rows=>videos=rows.map(r=>r.video.type))
 assert.deepEqual(report.clips.map(c=>c.file),["clip-01.avi","clip-02.mov"])
 assert.deepEqual(videos,["video/x-msvideo","video/quicktime"])
})

test("silent MJPEG previews respect container boundaries, dimensions and track codec",()=>{
 const {indexMjpeg}=require("../trust/lib/mjpeg.ts")
 const chunk=(id,...parts)=>{
   const payload=Buffer.concat(parts)
   const head=Buffer.alloc(8)
   head.write(id)
   head.writeUInt32LE(payload.length,4)
   return Buffer.concat([head,payload,Buffer.alloc(payload.length%2)])
 }
 const header=Buffer.alloc(56)
 header.writeUInt32LE(40000)
 const frame=Buffer.from([255,216,255,192,0,11,8,1,0,1,0,1,1,17,0,255,217])
 const file=(format="MJPG")=>{
  const raw=chunk("RIFF",Buffer.from("AVI "),
    chunk("LIST",Buffer.from("hdrl"),chunk("avih",header),chunk("LIST",Buffer.from("strl"),chunk("strh",Buffer.from("vids"+format)))),
    chunk("LIST",Buffer.from("movi"),chunk("00dc",frame),chunk("01wb",Buffer.from("audio")),chunk("00dc",frame)))
  return Uint8Array.from(raw).buffer
 }
 const good=file()
 const {frames,seconds}=indexMjpeg(good)
 assert.equal(seconds,0.04)
 assert.equal(frames.length,2)
 assert.deepEqual(Buffer.from(good.slice(...frames[1])),frame)
 assert.throws(()=>indexMjpeg(good.slice(0,-1)))
 assert.throws(()=>indexMjpeg(file("H264")))
 new DataView(good).setUint32(frames[0][0]-4,0xfffffff0,true)
 assert.throws(()=>indexMjpeg(good))
 frame[9]=255
 assert.throws(()=>indexMjpeg(file()))
})

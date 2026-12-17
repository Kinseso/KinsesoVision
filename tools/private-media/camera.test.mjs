// Real local transcoding and encryption. Synthetic video and in-memory transport.
import {test} from "node:test"
import assert from "node:assert/strict"
import {execFileSync} from "node:child_process"
import {mkdtempSync,readdirSync,readFileSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {randomBytes,createHash} from "node:crypto"
import {privateMedia} from "./storage.mjs"

test("one minute of synthetic camera segments, interrupted transfers and ordered restore",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"ktc-synthetic-"))
 try{
  const video=execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","testsrc2=s=320x240:r=15",
    "-t","60","-c:v","mpeg2video","-f","mpegts","-"],{maxBuffer:10000000})
  execFileSync("python3",["../../scripts/camera-bridge.py",dir,"--clips","15"],{input:video})
  const names=readdirSync(dir).filter(x=>/^KTC-[0-9]{13}\.webm$/.test(x)).sort()
  assert.equal(names.length,15)
  const credential=()=>({accessKeyId:randomBytes(16).toString("hex"),secretAccessKey:randomBytes(32).toString("hex")})
  const options={scope:"evidence",bucket:"kinseso-preview-evidence",account:randomBytes(16).toString("hex"),
    master:randomBytes(32),writer:credential(),reader:credential(),approved:true,stage:"synthetic-preview"}
  const objects=new Map()
  let failed=0
  const transport=async req=>{
    if(req.method==="PUT"){
      if(objects.has(req.url))return new Response(null,{status:412})
      const encrypted=Buffer.from(await req.arrayBuffer())
      objects.set(req.url,encrypted)
      if([4,10].includes(objects.size)){failed++;throw Error("lost response")}
      return new Response()
    }
    const b=objects.get(req.url)
    return b?new Response(b,{headers:{"content-length":String(b.length)}}):new Response(null,{status:404})
  }
  const media=privateMedia(options,transport)
  const manifest=[]
  for(const name of names){
    const bytes=readFileSync(join(dir,name))
    const hash=createHash("sha256").update(bytes).digest("hex")
    try{await media.save("fixture",bytes,hash)}
    catch(err){
      assert.equal(err.message,"Private media transfer unavailable")
      assert.ok((await media.save("fixture",bytes,hash)).duplicate)
    }
    manifest.push({name,hash})
  }
  assert.equal(failed,2)
  assert.equal(objects.size,15)
  const restored=privateMedia(options,transport)
  for(const {name,hash} of manifest){
    const copy=await restored.restore("fixture",hash)
    assert.deepEqual(copy,readFileSync(join(dir,name)))
    execFileSync("ffmpeg",["-v","error","-xerror","-i","pipe:0","-f","null","-"],{input:copy})
  }
  await assert.rejects(restored.restore("other",manifest[0].hash))
  await assert.rejects(privateMedia({...options,master:randomBytes(32)},transport).restore("fixture",manifest[0].hash))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

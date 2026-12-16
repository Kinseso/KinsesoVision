import {test} from "node:test"
import assert from "node:assert/strict"
import {randomBytes,createHash} from "node:crypto"
import {privateMedia} from "./storage.mjs"
const id=()=>randomBytes(16).toString("hex")
const pair=()=>({accessKeyId:id(),secretAccessKey:id()})
const config={stage:"synthetic-preview",approved:true,master:randomBytes(32),account:id(),
  scope:"evidence",bucket:"kinseso-preview-evidence",reader:pair(),writer:pair()}
const sample=randomBytes(30000),hash=createHash("sha256").update(sample).digest("hex")
function fixture(){
  const objects=new Map(),calls=[]
  async function transport(req,options){
    assert.equal(options.redirect,"error")
    assert.ok(options.signal instanceof AbortSignal)
    const write=req.method==="PUT"
    const auth=req.headers.get("authorization")
    assert.ok(auth.includes("Credential="+(write?config.writer:config.reader).accessKeyId+"/"))
    assert.equal(req.url.includes("user-a"),false)
    assert.equal(req.url.includes(hash),false)
    calls.push(req.method)
    if(write){
      assert.equal(req.headers.get("if-none-match"),"*")
      const data=Buffer.from(await req.arrayBuffer())
      assert.equal(data.includes(sample),false)
      assert.equal(req.headers.get("x-amz-content-sha256"),createHash("sha256").update(data).digest("hex"))
      if(objects.has(req.url))return new Response(null,{status:412})
      objects.set(req.url,data)
      return new Response()
    }
    const stored=objects.get(req.url)
    return stored?new Response(stored,{headers:{"content-length":String(stored.length)}}):new Response(null,{status:404})
  }
  return {objects,calls,transport}
}
test("conditional write, private readback, concurrent duplicate and owner isolation",async()=>{
  const {transport,objects,calls}=fixture()
  const media=privateMedia(config,transport)
  const receipts=await Promise.all([1,2].map(()=>media.save("user-a",sample,hash)))
  assert.equal(receipts.filter(r=>r.duplicate).length,1)
  assert.equal(objects.size,1)
  assert.equal(calls.length,4)
  assert.deepEqual(await media.restore("user-a",hash),sample)
  await assert.rejects(media.restore("user-b",hash))
  const creative=privateMedia({...config,scope:"creative",bucket:"kinseso-preview-creative"},transport)
  await assert.rejects(creative.restore("user-a",hash))
  const stored=[...objects.values()][0]
  stored[40]^=1
  await assert.rejects(media.restore("user-a",hash))
  await assert.rejects(media.save("user-a",sample,hash))
})
test("production, invalid scopes and mismatched content fail before any request",async()=>{
  const {transport,calls}=fixture()
  for(const diff of [{approved:false},{stage:"production"},{bucket:"other"},{reader:config.writer},
    {master:Buffer.alloc(0)},{account:"invalid.example"}]){
    assert.throws(()=>privateMedia({...config,...diff},transport))
  }
  const media=privateMedia(config,transport)
  await assert.rejects(media.save("user-a",sample,"0".repeat(64)))
  await assert.rejects(media.save("user-a",Buffer.alloc(4000001),hash))
  await assert.rejects(media.restore("",hash))
  assert.equal(calls.length,0)
})
test("no blind retry after loss, redacted network error and bounded read",async()=>{
  const {transport,objects}=fixture()
  const interrupted=privateMedia(config,async (req,opt)=>{
    await transport(req,opt)
    throw Error("sensitive provider response")
  })
  await assert.rejects(interrupted.save("user-a",sample,hash),{message:"Private media transfer unavailable"})
  assert.equal(objects.size,1)
  assert.ok((await privateMedia(config,transport).save("user-a",sample,hash)).duplicate)
  for(const length of [20,200,9000000]){
    const short=privateMedia(config,async()=>new Response(new Uint8Array(90),{headers:{"content-length":String(length)}}))
    await assert.rejects(short.restore("user-a",hash))
  }
})

test("pinned synthetic WebM canary survives an independent restore without exposing a raw clip",async()=>{
  const {verifyFixture}=await import("./verify.mjs")
  const {transport,objects,calls}=fixture()
  assert.deepEqual(await verifyFixture(config,transport),{bytes:20523,repeatProtected:true,restored:true})
  assert.equal(objects.size,1)
  assert.deepEqual(calls,["PUT","GET","PUT","GET","GET"])
  assert.equal([...objects.values()][0].length,20551)
})

test("development bucket accepts only the pinned synthetic recording",async()=>{
  const {verifyFixture}=await import("./verify.mjs")
  const {probeHash,probeOwner}=await import("./storage.mjs")
  const {transport,objects,calls}=fixture()
  const options={...config,bucket:"kinseso-development",scope:"probe"}
  for(const scope of ["creative","broadcast","evidence"])
    assert.throws(()=>privateMedia({...options,scope},transport))
  assert.throws(()=>privateMedia({...options,bucket:config.bucket},transport))
  const probe=privateMedia(options,transport)
  await assert.rejects(probe.save(probeOwner,sample,hash))
  await assert.rejects(probe.restore("other",probeHash))
  assert.equal(calls.length,0)
  assert.equal((await verifyFixture(options,transport)).restored,true)
  assert.equal(objects.size,1)
  assert.match([...objects.keys()][0],/\/kinseso-development\/v1\//)
})

test("pilot rejects missing, malformed, blank and reused inputs without exposing values",async()=>{
  const {invalidPilotFields}=await import("./verify.mjs")
  const valid={R2_PILOT_ACCOUNT:id(),R2_PILOT_WRITE_ID:id(),R2_PILOT_READ_ID:id(),
    R2_PILOT_MASTER_HEX:id()+id(),R2_PILOT_WRITE_SECRET:id()+id(),R2_PILOT_READ_SECRET:id()+id()}
  assert.deepEqual(invalidPilotFields(valid),[])
  for(const name of Object.keys(valid)){
    for(const value of [undefined,"","bad","0".repeat(valid[name].length),valid[name]+"\n"])
      assert.deepEqual(invalidPilotFields({...valid,[name]:value}),[name])
  }
  assert.deepEqual(invalidPilotFields({...valid,R2_PILOT_MASTER_HEX:valid.R2_PILOT_READ_SECRET}),["duplicate credentials"])
})

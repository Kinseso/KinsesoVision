const {test}=require('node:test')
const assert=require('node:assert/strict')
const {suite}=require('../scripts/preview-catalogue.cjs')
const {pcmAudio}=require('../app/lib/creative/policy.ts')
const {authorised}=require('../app/lib/creative/provider.ts')
const env={OPENAI_API_KEY:"mock"}
const catalog=()=>Response.json({data:["omni-moderation-latest","gpt-4.1-mini","tts-1","whisper-1","gpt-image-2"].map(id=>({id}))})
test("retired models fail even with historical approvals",()=>{
 for(const id of ["sora-2","gpt-image-1-mini","gpt-image-1"])assert.equal(authorised(id,{...env,CREATIVE_APPROVED_MODELS:id}),false)
})
test("no paid requests without reservation, no retry after ambiguity",async()=>{
 for(const allowed of [false,true]){
  let calls=0
  await suite(env,async(url)=>{
   if(url.endsWith("models"))return catalog()
   if(url.endsWith("moderations"))return Response.json({results:[{flagged:false}]})
   calls++;throw Error()
  },async()=>allowed,async()=>{})
  assert.equal(calls,Number(allowed))
 }
})
test("bounded synthetic preview run validates six results and strips content",async()=>{
 let paid=0
 const report={}
 await suite(env,async(url,req)=>{
  if(url.endsWith("models"))return catalog()
  if(url.endsWith("moderations"))return Response.json({results:[{flagged:false}]})
  paid++
  const usage={input_tokens:30,output_tokens:100}
  if(url.endsWith("responses"))return Response.json({usage,output:[{type:"message",content:[{type:"output_text",text:"private cup"}]}]})
  if(url.endsWith("speech"))return new Response(Buffer.alloc(96000))
  if(url.endsWith("transcriptions")){
   const buf=Buffer.from(await req.body.get("file").arrayBuffer())
   assert.equal(pcmAudio("data:audio/wav;base64,"+buf.toString("base64")).length,64044)
   return new Response("WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nprivate cup")
  }
  const png=await require("sharp")({create:{width:1024,height:1024,channels:3,background:paid===5?"blue":"orange"}}).png().toBuffer()
  return Response.json({usage,data:[{b64_json:png.toString("base64")}]})
 },async c=>c===31,async(k,v)=>report[k]=v)
 assert.equal(paid,6)
 for(const k of ["script","assistant","image","edit","voice","transcribe"])assert.equal(report[k].ok,true,k)
 assert.doesNotMatch(JSON.stringify(report),/private|mock|base64/)
})

const {test}=require("node:test")
const assert=require("node:assert/strict")
const {blank,scene,projectSchema,plan,duration,dimensions,subtitles,mediaType,parseBoard}=require("../app/lib/creative/project.ts")
const {configured,authorised,generate}=require("../app/lib/creative/provider.ts")
const {randomUUID}=require("node:crypto")
test("studio plans an editable 60 second fashion storyboard and rejects untrusted references",()=>{
 const p={...blank(),...plan("Create a 60-second promo for my clothing business")}
 assert.equal(duration(p),60)
 assert.equal(p.scenes.length,4)
 assert.deepEqual(dimensions(p),[720,1280])
 assert.deepEqual(dimensions({...p,ratio:"16:9"}),[1280,720])
 assert.deepEqual(dimensions({...p,ratio:"1:1"}),[720,720])
 assert.match(subtitles(p),/00:00:45.000 --> 00:01:00.000/)
 assert.ok(p.scenes.every(s=>!s.approved&&s.narration))
 assert.ok(projectSchema.safeParse(p).success)
 for(const invalid of [{scenes:[]},{music:"/api/v1/evidence"},{owner:"spoof"},{scenes:[{...scene(),media:"https://third.party"}]},{scenes:Array(7).fill({...scene(),duration:30})}]){
  assert.equal(projectSchema.safeParse({...p,...invalid}).success,false)
 }
 const board={ratio:p.ratio,scenes:p.scenes.map(({title,duration,narration,caption,visual})=>({title,duration,narration,caption,visual})),post:"Intro"}
 assert.deepEqual(parseBoard(JSON.stringify(board)).scenes,p.scenes)
 assert.throws(()=>parseBoard(JSON.stringify({...board,approved:true})))
 board.scenes[0].approved=true
 assert.throws(()=>parseBoard(JSON.stringify(board)))
})
test("media signatures and WebVTT cannot embed executable markup",()=>{
 assert.equal(mediaType(Buffer.from("<svg onload='x'/>")),null)
 assert.equal(mediaType(Buffer.from("89504e470d0a1a0a","hex")),"image/png")
 assert.equal(mediaType(Buffer.from("RIFFabcdWAVE")),"audio/wav")
 assert.match(subtitles({...blank(),scenes:[{...scene(),caption:"<b>\n\n-->"}]}),/&lt;b&gt; --&gt;/)
})
const models={textModel:"gemini-2.5-flash",voiceModel:"eleven_multilingual_v2",videoModel:"gen4_turbo",imageModel:"gpt-image-1"}
const env={OPENAI_API_KEY:"mock",GEMINI_API_KEY:"mock",ELEVENLABS_API_KEY:"mock",ELEVENLABS_LICENSED_STOCK_VOICE_ID:"A".repeat(20),RUNWAY_API_SECRET:"mock",CREATIVE_APPROVED_MODELS:Object.values(models).join(",")+",veo-3.0-generate-001"}
const job={kind:"storyboard",prompt:"Create a story",rights:true,consent:true,requestId:randomUUID()}
test("mock Gemini and ElevenLabs route requests only to the selected provider",async()=>{
 assert.equal(authorised(models.textModel,{...env,CREATIVE_APPROVED_MODELS:""}),false)
 assert.equal(authorised(models.voiceModel,{...env,ELEVENLABS_LICENSED_STOCK_VOICE_ID:""}),false)
 let moderation=0
 const provider=configured(models,env,async(url,req)=>{
  assert.equal(req.redirect,"error")
  if(url.includes("moderations")){moderation++;return Response.json({results:[{flagged:false}]})}
  assert.equal(req.headers.Authorization,undefined)
  if(url.includes("googleapis"))return Response.json({candidates:[{content:{parts:[{text:"test"}]}}]})
  if(url.includes("elevenlabs"))return new Response("voice",{headers:{"content-type":"audio/mpeg"}})
  throw Error()
 })
 assert.equal((await generate(provider,job)).bytes.toString(),"test")
 assert.equal((await generate(provider,{...job,kind:"voice"})).mime,"audio/mpeg")
 assert.equal(moderation,3)
})
test("mock Runway and Veo poll safely and block arbitrary download hosts",async()=>{
 for(const model of ["gen4_turbo","veo-3.0-generate-001"]){
  let posts=0,reads=0,unsafe=false
  const api=configured({...models,videoModel:model},env,async(url,req)=>{
   const runway=model==="gen4_turbo"
   if(req.method==="POST"){
    posts++
    return Response.json(runway?{id:randomUUID()}:{name:"models/"+model+"/operations/mock"})
   }
   if(url.includes("/tasks/")||url.includes("/operations/")){
    if(!reads++)return new Response("",{status:503})
    const uri=unsafe?"https://untrusted.invalid/":runway?"https://assets.runwayml.com/clip":"https://generativelanguage.googleapis.com/download/v1beta/files/abc:download"
    return Response.json(runway?{status:"SUCCEEDED",output:[uri]}:{done:true,response:{generateVideoResponse:{generatedSamples:[{video:{uri}}]}}})
   }
   assert.ok(!unsafe)
   assert.equal(req.headers.Authorization,undefined)
   return new Response("abcdftypisom",{headers:{"content-type":"video/mp4"}})
  },async()=>{})
  const input={...job,kind:"video",image:"data:image/png;base64,YWJj"}
  assert.equal((await api.create(input)).mime,"video/mp4")
  assert.equal(posts,1)
  unsafe=true
  await assert.rejects(api.create(input))
 }
})
test("ambiguous generation failures never replay a chargeable request",async()=>{
 let calls=0
 const provider=configured(models,env,async()=>{calls++;return new Response("",{status:503})})
 await assert.rejects(provider.create(job))
 assert.equal(calls,1)
})
test("Stripe test credits match the signed buyer, currency, receipt, payment and refund state",()=>{
 const {sign,verifyOrder}=require("../app/lib/creative/credits.ts")
 const order={category:"video",credits:3,pence:500,order:randomUUID()}
 const key=randomUUID(),owner="fixture",customer="cus_fixture"
 const input={id:"cs_test_123",livemode:false,mode:"payment",status:"complete",payment_status:"paid",customer,currency:"gbp",amount_total:500,
  metadata:{studio:JSON.stringify(order),signature:sign(key,owner,customer,order)},
  payment_intent:{status:"succeeded",currency:"gbp",amount_received:500,latest_charge:{paid:true,amount_refunded:0,disputed:false}}}
 assert.deepEqual(verifyOrder(input,owner,customer,key),order)
 for(const patch of [{livemode:true},{payment_status:"unpaid"},{currency:"usd"},{amount_total:1},{customer:"other"},{metadata:{...input.metadata,studio:JSON.stringify({...order,credits:90})}}]){
  assert.throws(()=>verifyOrder({...input,...patch},owner,customer,key))
 }
 assert.throws(()=>verifyOrder(input,"other",customer,key))
 input.payment_intent.latest_charge.amount_refunded=10
 assert.throws(()=>verifyOrder(input,owner,customer,key))
})

test("speech transcription bounds duration before billing and moderates returned WebVTT",async()=>{
 const {requestSchema,pcmAudio}=require("../app/lib/creative/policy.ts")
 const {openAI}=require("../app/lib/creative/provider.ts")
 const bytes=Buffer.alloc(32044)
 bytes.write("RIFF");bytes.writeUInt32LE(bytes.length-8,4);bytes.write("WAVEfmt ",8)
 bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22)
 bytes.writeUInt32LE(16000,24);bytes.writeUInt32LE(32000,28);bytes.writeUInt16LE(2,32)
 bytes.writeUInt16LE(16,34);bytes.write("data",36);bytes.writeUInt32LE(32000,40)
 const audio="data:audio/wav;base64,"+bytes.toString("base64")
 const input={...job,kind:"transcribe",audio}
 assert.ok(requestSchema.safeParse(input).success)
 assert.equal(requestSchema.safeParse({...job,audio}).success,false)
 assert.equal(pcmAudio(audio).length,32044)
 bytes.writeUInt32LE(1,24)
 assert.throws(()=>pcmAudio("data:audio/wav;base64,"+bytes.toString("base64")))
 let moderated=0
 const provider=openAI("mock",async(url,req)=>{
  if(url.endsWith("moderations")){moderated++;return Response.json({results:[{flagged:false}]})}
  assert.ok(url.endsWith("audio/transcriptions"))
  assert.equal(req.body.get("response_format"),"vtt")
  return new Response("WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nHi")
 })
 assert.equal((await generate(provider,input)).mime,"text/vtt")
 assert.equal(moderated,2)
})
test("background removal requests transparent output and spends an image credit",async()=>{
 const {openAI}=require("../app/lib/creative/provider.ts")
 const {category}=require("../app/lib/creative/credits.ts")
 assert.equal(category("cutout"),"image")
 const p=openAI("mock",async(url,r)=>{
  assert.ok(url.endsWith("images/edits"))
  assert.equal(r.body.get("background"),"transparent")
  return Response.json({data:[{b64_json:"YWJj"}]})
 },{...models,imageModel:"gpt-image-2.6-flare"})
 await p.create({...job,kind:"cutout",image:"data:image/png;base64,iVBORw0KGgo="})
})

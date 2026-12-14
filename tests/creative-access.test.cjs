const {test}=require("node:test")
const assert=require("node:assert/strict")
const {check}=require("../scripts/check-creative-access.cjs")
test("absent and unsupported providers make no calls",async()=>{
 let calls=0
 for(const name of ["openai","runway","google","elevenlabs","avatar","constructor","__proto__"])
  assert.equal((await check(name,{},()=>calls++)).ok,false)
 assert.equal(calls,0)
})
test("metadata checks use fixed provider hosts, one credential and no submission",async()=>{
 const env={OPENAI_API_KEY:"alpha",GEMINI_API_KEY:"beta",ELEVENLABS_API_KEY:"gamma",RUNWAY_API_SECRET:"delta"}
 for(const [name,host,key,body,expected] of [
  ["openai","api.openai.com","alpha",{data:[{id:"private"},{id:"whisper-1"}]},["whisper-1"]],
  ["google","generativelanguage.googleapis.com","beta",{models:[{name:"models/veo-3.0-generate-001"}]},["veo-3.0-generate-001"]],
  ["elevenlabs","api.elevenlabs.io","gamma",[{model_id:"eleven_multilingual_v2"}],["eleven_multilingual_v2"]],
  ["runway","api.dev.runwayml.com","delta",{tier:{private:1}},undefined]
 ]){
  let request
  const result=await check(name,env,async(url,options)=>{request={url,...options};return Response.json(body)})
  assert.equal(new URL(request.url).origin,"https://"+host)
  assert.equal(request.method,"GET")
  assert.equal(request.redirect,"error")
  assert.equal(request.body,undefined)
  assert.ok(Object.values(request.headers).some(value=>value.endsWith(key)))
  for(const value of Object.values(env))if(value!==key)assert.ok(!JSON.stringify(request).includes(value))
  assert.equal(result.ok,true)
  assert.deepEqual(result.listed,expected)
  assert.doesNotMatch(JSON.stringify(result),/private|alpha|beta|gamma|delta/)
 }
})
test("provider failures, redirects and unknown models cannot disclose raw data or pass",async()=>{
 for(const send of [()=>{throw Error("sensitive")},()=>Response.json({error:"sensitive"},{status:403}),()=>Response.redirect("https://example.org"),()=>Response.json({data:[{id:"sensitive"}]}),()=>Response.json({})]){
  const result=await check("openai",{OPENAI_API_KEY:"sensitive"},send)
  assert.equal(result.ok,false)
  assert.ok(!JSON.stringify(result).includes("sensitive"))
 }
})

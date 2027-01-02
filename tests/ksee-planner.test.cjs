const {test}=require("node:test")
const assert=require("node:assert/strict")
const {interpret,plannerConfig,dailyMemberLimit,dailyGlobalLimit,modelName}=require("../trust/lib/model-planner.ts")
const enabled={enabled:true,key:"synthetic-only"}
const wrap=(value)=>({status:"completed",output:[{type:"message",role:"assistant",content:[{type:"output_text",text:JSON.stringify(value)}]}]})
const answer=(value)=>async()=>Response.json(wrap(value))
test("KSEE planner is opt-in and deterministic commands never touch provider or quota",async()=>{
 let calls=0
 const impossible=()=>{calls++;throw Error("unexpected")}
 assert.deepEqual(plannerConfig({OPENAI_API_KEY:"test"}),{enabled:false})
 assert.deepEqual(plannerConfig({KSEE_MODEL_ENABLED:"true",KSEE_MODEL:"anything",OPENAI_API_KEY:"test"}),{enabled:false})
 assert.deepEqual(plannerConfig({KSEE_MODEL_ENABLED:"true",KSEE_MODEL:modelName,OPENAI_API_KEY:"test"}),{enabled:true,key:"test"})
 assert.deepEqual(await interpret("Check my TrustCloud",enabled,impossible,impossible),{source:"local",command:"Check my TrustCloud"})
 assert.deepEqual(await interpret("Please create incident: test",enabled,impossible,impossible),{source:"local",command:"Create incident: test"})
 assert.deepEqual(await interpret("Please tell me the cloud situation",{enabled:false},impossible,impossible),{source:"unavailable",command:null})
 assert.deepEqual(await interpret("password: example",enabled,impossible,impossible),{source:"unsupported",command:null})
 assert.deepEqual(await interpret("Read x@example.invalid",enabled,impossible,impossible),{source:"unsupported",command:null})
 assert.deepEqual(await interpret("My passport is X1234567",enabled,impossible,impossible),{source:"unsupported",command:null})
 assert.equal(calls,0)
 assert.equal(dailyMemberLimit,3);assert.equal(dailyGlobalLimit,50)
})
test("KSEE sends only bounded text and returns a command suggestion, not model prose or action",async()=>{
 let reserved=0,called=0
 const prompt="Could you show how my cloud storage is doing?"
 const result=await interpret(prompt,enabled,async()=>{reserved++;return true},async(url,opts)=>{
   called++
   assert.equal(url,"https://api.openai.com/v1/responses")
   assert.equal(opts.redirect,"error")
   assert.equal(opts.headers.Authorization,"Bearer synthetic-only")
   const body=JSON.parse(opts.body)
   assert.equal(body.input,prompt);assert.equal(body.store,false);assert.equal(body.model,modelName)
   assert.equal(body.max_output_tokens,180);assert.equal(body.reasoning.effort,"none")
   assert.equal(body.text.format.strict,true)
   assert.equal(body.tools,undefined);assert.equal(body.metadata,undefined);assert.equal(body.previous_response_id,undefined)
   return Response.json(wrap({tool:"check",title:""}))
 })
 assert.deepEqual(result,{source:"model",command:"Check my TrustCloud"});assert.equal(reserved,1);assert.equal(called,1)
 assert.deepEqual(await interpret("Make a draft case for the example",enabled,async()=>true,answer({tool:"incident",title:"Example review"})),{source:"model",command:"Create incident: Example review"})
})
test("KSEE model fails closed for quota, malformed or malicious provider output, and network errors",async()=>{
 const prompt="Please interpret this example"
 const denied=await interpret(prompt,enabled,async()=>false,()=>{throw Error("must not call")})
 assert.deepEqual(denied,{source:"limit",command:null})
 for(const bad of [
   {tool:"email",title:"send"},
   {tool:"incident",title:"password: test"},
   {tool:"incident",title:"bad\nline"},
   {tool:"check",title:"extra"},
   {tool:"check",title:"",owner:"other"},
   {tool:"unsupported",title:""},
   "arbitrary text"
 ]){
  assert.equal((await interpret(prompt,enabled,async()=>true,answer(bad))).command,null)
 }
 for(const bad of [
  {status:"incomplete",output:[]},
  {status:"completed",output:[{type:"function_call",name:"delete",arguments:"{}"}]},
  {status:"completed",output:[{type:"message",role:"assistant",content:[{type:"refusal",refusal:"No"}]}]}
 ]){
  assert.equal((await interpret(prompt,enabled,async()=>true,async()=>Response.json(bad))).command,null)
 }
 assert.deepEqual(await interpret(prompt,enabled,async()=>true,async()=>{throw Error("network")}),{source:"unavailable",command:null})
 assert.deepEqual(await interpret(prompt,enabled,async()=>{throw Error("ledger")},()=>{throw Error("must not call")}),{source:"unavailable",command:null})
})

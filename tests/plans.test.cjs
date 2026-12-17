const {test}=require("node:test")
const assert=require("node:assert/strict")
const {defaults,allowance,validate}=require("../app/lib/business-settings.ts")
const {activeTier,resourcesEnabled}=require("../app/lib/entitlements.ts")
const {checkReservation,budget,requestSchema}=require("../app/lib/creative/policy.ts")
const {openAI,generate}=require("../app/lib/creative/provider.ts")
const {randomUUID}=require("node:crypto")

test("tier quotas, expiry boundary, production approval and configuration ceilings",()=>{
 const now=new Date()
 for(const [tier,gb,cameras,days,images,team] of [["essential",10,1,7,5,0],["professional",50,3,30,20,0],["premium",150,10,90,50,5]]){
  const l=allowance(defaults(),tier)
  assert.deepEqual([l.storageBytes,l.cameras,l.days,l.images,l.team],[gb*1e9,cameras,days,images,team])
  for(const status of ["trialing","active","canceled","past_due","incomplete","unpaid","paused"]){
   const a={status,plan:tier,accessUntil:new Date(+now+1)}
   assert.equal(activeTier(a,now),["trialing","active"].includes(status)?tier:null)
   assert.equal(activeTier(a,a.accessUntil),null)
  }
 }
 const env={VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main"}
 assert.equal(resourcesEnabled(env),false)
 assert.equal(resourcesEnabled({...env,KINSESO_RESOURCE_COSTS_APPROVED:"true"}),true)
 assert.equal(allowance(defaults(),null).cameras,0)
 const config=defaults()
 config.plans.premium.images=12
 assert.equal(allowance(validate(config,false),"premium").images,12)
 config.plans.premium.images=-1
 assert.throws(()=>validate(config,false))
})
test("AI requires explicit scoped approvals, positive prices, budget, rate and credits",()=>{
 const env={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"trustcloud-development",CREATIVE_RATES_VALID_UNTIL:"2099-01-01",CREATIVE_MAX_PENCE:'{"image":10,"video":40,"script":2}',OPENAI_API_KEY:"mock"}
 const usage={minute:0,images:0,other:0,day:0,month:0,videos:0}
 assert.equal(budget(env).enabled,false)
 env.CREATIVE_SPEND_APPROVED="preview"
 const policy=budget(env)
 assert.equal(policy.enabled,true)
 for(const branch of ["main","fork",undefined])assert.equal(budget({...env,VERCEL_GIT_COMMIT_REF:branch}).enabled,false)
 assert.equal(budget({...env,VERCEL_ENV:"development"}).enabled,false)
 const production={...env,VERCEL_ENV:"production",CREATIVE_SPEND_APPROVED:"production"}
 assert.equal(budget(production).enabled,false)
 assert.equal(budget({...production,VERCEL_GIT_COMMIT_REF:"main"}).enabled,true)
 assert.equal(checkReservation("image",usage,5,policy),null)
 for(const override of [{day:191},{month:1991},{images:5},{minute:3}])assert.ok(checkReservation("image",{...usage,...override},5,policy))
 assert.ok(checkReservation("script",usage,5,policy))
 assert.ok(checkReservation("edit",usage,5,policy))
 assert.ok(checkReservation("video",usage,5,policy))
 assert.equal(checkReservation("video",{...usage,videos:1},5,policy),null)
 assert.equal(budget({...env,VERCEL_ENV:"production"}).enabled,false)
 assert.equal(budget({...env,VERCEL_ENV:"production"}).month,5000)
 assert.equal(budget({...env,CREATIVE_RATES_VALID_UNTIL:"2020-01-01"}).enabled,false)
})
test("mock generations require consent, moderate input and output and never publish",async()=>{
 const job={kind:"caption",prompt:"A sunrise",rights:true,consent:true,requestId:randomUUID()}
 assert.equal(requestSchema.safeParse({...job,publish:true}).success,false)
 assert.equal(requestSchema.safeParse({...job,consent:false}).success,false)
 assert.equal(requestSchema.safeParse({...job,kind:"edit"}).success,false)
 let calls=[]
 const provider=openAI("mock",async(url,req)=>{
  calls.push(url)
  assert.equal(req.redirect,"error")
  if(url.endsWith("moderations"))return Response.json({results:[{flagged:false}]})
  if(url.endsWith("responses"))return Response.json({output:[{type:"message",content:[{type:"output_text",text:"Morning"}]}]})
  if(url.includes("images/"))return Response.json({data:[{b64_json:"YWJj"}]})
  if(url.endsWith("audio/speech"))return new Response("test")
  throw Error()
 })
 for(const kind of ["script","caption","hashtags","brief","advert","image","edit","voice"]){
  const result=await generate(provider,{...job,kind,image:kind==="edit"?"data:image/png;base64,iVBORw0KGgo=":undefined})
  assert.ok(result.bytes.length)
 }
 const before=calls.length
 await assert.rejects(generate({...provider,moderate:async()=>false},job))
 await assert.rejects(generate(provider,{...job,rights:false}))
 assert.equal(calls.length,before)
})

test("business settings reject unknown keys, excessive budgets and invalid permissions",()=>{
 const s=defaults()
 assert.deepEqual(validate(s,false),s)
 assert.deepEqual(validate(defaults(true),true),defaults(true))
 assert.throws(()=>validate({...s,secret:"forbidden"},false))
 assert.throws(()=>validate({...s,ai:{...s.ai,monthlyPence:2001}},false))
 assert.throws(()=>validate({...s,ai:{...s.ai,monthlyPence:5001}},true))
 assert.throws(()=>validate({...s,coupon:"abc",promotionCodes:true},false))
 assert.throws(()=>validate({...s,trialDays:365},false))
 s.plans.essential.recording=false
 assert.equal(allowance(s,"essential").storageBytes,0)
 assert.equal(allowance(s,"essential").cameras,0)
 assert.equal(allowance(s,null).arrival,false)
})
test("Existing camera pilot retains its limits while paid services stay closed",()=>{
 const {pilotAllowance}=require("../app/lib/business-settings.ts")
 const plan=pilotAllowance(defaults(true))
 assert.deepEqual([plan.cameras,plan.storageBytes,plan.days,plan.recording,plan.arrival],[5,96000000,30,true,true])
 assert.deepEqual([plan.creative,plan.team,plan.analytics,plan.images],[false,0,"none",0])
})

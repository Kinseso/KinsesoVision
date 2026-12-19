// Preload for local-bacs-return.py. Only fictitious provider responses.
const assert=require("node:assert/strict")
const fs=require("node:fs")
const env=process.env
assert.match(env.DATABASE_URL,/^postgresql:\/\/qa@127\.0\.0\.1:55437\/qa_[a-f0-9]{24}$/)
assert.equal(env.GOCARDLESS_SANDBOX_TOKEN,"sandbox_fixture_only")
assert.equal(env.VERCEL_ENV,"preview")
assert.equal(env.VERCEL_URL,"fixture.vercel.app")
const dir=env.QA_BACS_DIR
const original=globalThis.fetch
const {paths}=require("./bacs-monitor-fixture.cjs").fixture()
const read=name=>fs.readFileSync(dir+"/"+name,"utf8")
let request,plan,closed=false
globalThis.fetch=async(input,init)=>{
 const url=new URL(input.url||input)
 if(["localhost","127.0.0.1"].includes(url.hostname))return original(input,init)
 assert.equal(url.origin,"https://api-sandbox.gocardless.com")
 assert.equal(init.redirect,"error")
 const body=init.body&&JSON.parse(init.body)
 const reply=data=>Response.json(data)
 if(init.method==="GET"&&Object.hasOwn(paths,url.pathname+url.search))return reply(paths[url.pathname+url.search])
 if(init.method==="POST")fs.appendFileSync(dir+"/writes",url.pathname+"\n")
 switch(url.pathname){
  case "/creditors":return reply({creditors:[]})
  case "/billing_requests":
   assert.ok(!request)
   request={...body.billing_requests,id:"BRQ001",status:"pending"}
   return reply({billing_requests:request})
  case "/billing_requests/BRQ001":
   if(read("approval")==="approved"){
    request.status="fulfilled"
    request.links={mandate_request_mandate:"MD001"}
   }
   return reply({billing_requests:request})
  case "/billing_request_flows":{
   const {redirect_uri,exit_uri,links}=body.billing_request_flows
   assert.equal(links.billing_request,request.id)
   fs.writeFileSync(dir+"/urls",JSON.stringify({redirect_uri,exit_uri}))
   return reply({billing_request_flows:{links,authorisation_url:"https://pay-sandbox.gocardless.com/local-test"}})
  }
  case "/mandates/MD001/actions/cancel":closed=true;return reply({})
  case "/mandates/MD001":
   return reply({mandates:{id:"MD001",scheme:"bacs",status:closed?"cancelled":"active"}})
  case "/subscriptions":
   assert.ok(!plan)
   assert.equal(request.status,"fulfilled")
   plan={...body.subscriptions,id:"SB001",status:"active"}
   assert.equal(plan.amount,999)
   return reply({subscriptions:plan})
  case "/subscriptions/SB001":return reply({subscriptions:plan})
  case "/payments":{
   assert.equal(url.searchParams.get("subscription"),plan.id)
   const result=read("outcome")
   return reply({payments:[{id:"PM001",amount:999,currency:"GBP",links:{subscription:plan.id,mandate:"MD001"},
    status:result==="chargeback"?"charged_back":"paid_out",
    amount_refunded:result==="refund"?999:result==="partial"?125:0}],meta:{cursors:{after:null}}})
  }
  default:throw Error("Unexpected provider request")
 }
}

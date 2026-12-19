const {test}=require("node:test")
const assert=require("node:assert/strict")
const {customerCheckout}=require("../app/lib/gateway-sandbox.ts")
const {customerRef,customerInvite,saveCustomerState}=require("../app/lib/member-bacs.ts")
const env={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"trustcloud-development",KINSESO_BILLING_MODE:"test",GOCARDLESS_SANDBOX_TOKEN:"sandbox_fixture_only"}
const user={id:"synthetic",email:"qa-directdebit-"+"a".repeat(24)+"@example.invalid"}
const origin="https://fixture.vercel.app",ref=customerRef(env,user)
test("An invite is limited to one synthetic, ordinary member and an unexpired development record",async()=>{
 assert.match(ref,/^[a-f0-9]{32}$/)
 assert.notEqual(customerRef(env,{...user,id:"different"}),ref)
 for(const patch of [{email:"real@example.org"},{id:""},{canAdmin:true},{adminVerified:true},{staffVerified:true},{enrolledMember:true}])
  assert.equal(customerRef(env,{...user,...patch}),null)
 for(const patch of [{VERCEL_ENV:"production"},{VERCEL_GIT_COMMIT_REF:"main"},{KINSESO_BILLING_MODE:"live"},{GOCARDLESS_SANDBOX_TOKEN:"live_1234567891234567"}]){
   assert.equal(customerRef({...env,...patch},user),null)
   await assert.rejects(customerCheckout({...env,...patch},{ref},"start",origin,assert.fail,assert.fail))
 }
 const sqlCheck=sql=>{
  assert.match(sql.join("?"),/member-approval/)
  assert.match(sql.join("?"),/interval '2 hours'/)
  assert.match(sql.join("?"),/br-winter-bonus-abqrnwis/)
 }
 const db={$queryRaw:async(sql,owner)=>{sqlCheck(sql);assert.equal(owner,ref);return []},
   $executeRaw:async(sql)=>{sqlCheck(sql);return 0}}
 assert.equal(await customerInvite(db,ref),null)
 await assert.rejects(saveCustomerState(db,ref,"BRQ111",true))
})
function fixture(){
 const invite={ref,request:null,closed:false},writes=[],saved=[]
 const item={id:"BRQ111",metadata:{test_ref:ref},mandate_request:{scheme:"bacs"},status:"pending",links:{mandate_request_mandate:"MD111"}}
 const mandate={id:"MD111",status:"active",scheme:"bacs"}
 const flow={links:{billing_request:item.id},authorisation_url:"https://pay-sandbox.gocardless.com/example"}
 const send=async(url,init)=>{
  const u=new URL(url)
  assert.equal(u.origin,"https://api-sandbox.gocardless.com")
  assert.equal(init.redirect,"error")
  if(init.method==="POST"){
   writes.push(u.pathname)
   assert.ok(init.headers["Idempotency-Key"].startsWith(ref+"-member-"))
  }
  switch(u.pathname){
   case "/billing_requests":
    assert.deepEqual(JSON.parse(init.body),{billing_requests:{mandate_request:{scheme:"bacs",currency:"GBP"},metadata:{test_ref:ref}}})
   case "/billing_requests/BRQ111":return Response.json({billing_requests:item})
   case "/billing_request_flows":{
    const body=JSON.parse(init.body).billing_request_flows
    assert.equal(body.redirect_uri,origin+"/payments?directDebit=return#direct-debit")
    assert.equal(body.exit_uri,origin+"/payments?directDebit=exit#direct-debit")
    return Response.json({billing_request_flows:flow})
   }
   case "/mandates/MD111":return Response.json({mandates:mandate})
   case "/billing_requests/BRQ111/actions/cancel":item.status="cancelled";return Response.json({})
   case "/mandates/MD111/actions/cancel":mandate.status="cancelled";return Response.json({})
   default:assert.fail("Unexpected sandbox call")
  }
 }
 const run=action=>customerCheckout(env,invite,action,origin,async(request,closed)=>{
    saved.push({request,closed});Object.assign(invite,{request,closed})
 },send)
 return {run,invite,item,mandate,flow,writes,saved}
}
test("Customer checkout restores from provider data, never pays or creates a subscription and verifies cleanup",async()=>{
 const f=fixture()
 assert.deepEqual(await f.run("status"),{stage:"invited"})
 assert.deepEqual(f.writes,[])
 assert.equal((await f.run("start")).url,f.flow.authorisation_url)
 assert.deepEqual(await f.run("status"),{stage:"pending"})
 f.item.status="ready_to_fulfil"
 assert.deepEqual(await f.run("status"),{stage:"approved"})
 f.item.status="fulfilled"
 for(const action of ["start","status","status"])assert.deepEqual(await f.run(action),{stage:"fulfilled"})
 assert.deepEqual(f.writes,["/billing_requests","/billing_request_flows"])
 for(const action of ["close","close","start","status"])assert.deepEqual(await f.run(action),{stage:"closed"})
 assert.equal(f.mandate.status,"cancelled")
 assert.deepEqual(f.writes.slice(2),["/mandates/MD111/actions/cancel"])
 assert.doesNotMatch(JSON.stringify(f.saved),/example|sandbox|https|MD111/)
})
test("Resuming reuses the request and closing an abandoned form only cancels that request",async()=>{
 const f=fixture()
 await f.run("start")
 await f.run("start")
 await f.run("close")
 assert.deepEqual(f.writes,["/billing_requests","/billing_request_flows","/billing_request_flows","/billing_requests/BRQ111/actions/cancel"])
 assert.equal(f.item.status,"cancelled")
})
test("Wrong request, payment, mandate or flow cannot authorise or close a different checkout",async()=>{
 for(const patch of [f=>f.item.metadata.test_ref="wrong",f=>f.item.payment_request={amount:1},f=>f.mandate.id="MD333",f=>f.mandate.scheme="sepa_core"]){
  const f=fixture()
  await f.run("start")
  f.item.status="fulfilled"
  patch(f)
  await assert.rejects(f.run("status"))
  await assert.rejects(f.run("close"))
  assert.equal(f.writes.length,2)
 }
 const f=fixture()
 f.flow.authorisation_url="https://example.com"
 await assert.rejects(f.run("start"))
})

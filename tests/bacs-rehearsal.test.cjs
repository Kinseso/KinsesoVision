const {test}=require("node:test")
const assert=require("node:assert/strict")
const env={VERCEL:"1",VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"trustcloud-development",KINSESO_BILLING_MODE:"test",
  VERCEL_URL:"kinseso-vision-qa.vercel.app",GOCARDLESS_SANDBOX_TOKEN:"sandbox_only_for_test"}
const ref="b".repeat(32)
test("Bacs acceptance requires an isolated development sandbox even with a valid token",async()=>{
  const {rehearse}=await import("../scripts/bacs-rehearsal.mjs")
  let calls=0
  for(const change of [{VERCEL:"0"},{VERCEL_ENV:"production"},{VERCEL_GIT_COMMIT_REF:"main"},{KINSESO_BILLING_MODE:"live"},
    {VERCEL_URL:"www.kinsesogroups.co.uk"},{GOCARDLESS_SANDBOX_TOKEN:"live_invalid_example"}]){
    await assert.rejects(rehearse({...env,...change},ref,{send:()=>{calls++}}))
  }
  assert.equal(calls,0)
})
for(const stop of ["none","confirm","retry","standard","unknown-event","automatic","chargeback","wrong-debit","duplicate-event","missing-payout"]){
  test("Bacs rehearsal closes its synthetic resources, interruption at "+stop,async()=>{
    const {rehearse}=await import("../scripts/bacs-rehearsal.mjs")
    const logs=[],issues=[],writes=[],actions=["collect_customer_details","collect_bank_account","confirm_payer_details"].map(type=>({type,status:"pending"}))
    const chargeback=["chargeback","wrong-debit","duplicate-event","missing-payout"].includes(stop)
    let br,sub,m,p,proof,eventReads=0
    const send=async(url,init)=>{
      const {pathname,origin}=new URL(url)
      if(origin!=="https://api-sandbox.gocardless.com"||init.redirect!=="error")issues.push("origin")
      const body=init.body&&JSON.parse(init.body)
      if(init.method==="POST")writes.push(pathname)
      const ok=Response.json.bind(Response)
      switch(pathname){
        case "/billing_requests":return ok({billing_requests:br={...body.billing_requests,id:"BRQ111",status:"pending",actions}})
        case "/billing_requests/BRQ111":return ok({billing_requests:br})
        case "/billing_request_flows":return ok({billing_request_flows:{links:body.billing_request_flows.links,authorisation_url:"https://pay-sandbox.gocardless.com/secret"}})
        case "/billing_requests/BRQ111/actions/collect_customer_details":
          if(!body.data.customer.email.endsWith("@example.com"))issues.push("email")
          actions[0].status="completed";return ok({})
        case "/billing_requests/BRQ111/actions/collect_bank_account":actions[1].status="completed";return ok({})
        case "/billing_requests/BRQ111/actions/confirm_payer_details":
          if(stop==="confirm")return Response.json({error:{message:"secret"}},{status:403})
          actions[2].status="completed";br.status="ready_to_fulfil";return ok({})
        case "/billing_requests/BRQ111/actions/cancel":br.status="cancelled";return ok({})
        case "/billing_requests/BRQ111/actions/fulfil":
          br.status="fulfilled";br.links={mandate_request_mandate:"MD111"}
          m={id:"MD111",next_possible_charge_date:"2026-12-22",scheme:"bacs",status:"pending_submission"};return ok({})
        case "/mandates/MD111":return ok({mandates:m})
        case "/scenario_simulators/mandate_activated/actions/run":m.status="active";return ok({})
        case "/subscriptions":
          if(m.status!=="active"||sub)issues.push("unexpected plan")
          sub={...body.subscriptions,id:"SB111",status:"active",upcoming_payments:[
            {charge_date:"2026-12-23",amount:999},{charge_date:"2027-01-25",amount:999}]}
          p={id:"PM111",charge_date:"2026-12-23",amount:999,currency:"GBP",amount_refunded:0,status:"pending_submission",links:{subscription:sub.id,mandate:m.id}}
          return ok({subscriptions:sub})
        case "/subscriptions/SB111":return ok({subscriptions:sub})
        case "/scenario_simulators/payment_charged_back/actions/run":
          if(p.status!=="pending_submission"||body.data.links.resource!==p.id||sub.count!==2)issues.push("wrong debit")
          p.status="charged_back";return ok({})
        case "/events":
          if(chargeback)return ok({events:[
            {resource_type:"payments",action:"paid_out",id:"EV111",links:{payment:p.id}},
            {resource_type:"payments",action:"charged_back",id:stop==="duplicate-event"?"EV111":"EV222",
              links:{payment:stop==="wrong-debit"?"PM222":p.id}}
          ].slice(stop==="missing-payout"||++eventReads<3?1:0)})
          return ok({events:[{action:"failed",links:{payment:p.id},details:{cause:stop==="unknown-event"?"bank_account_closed":"refer_to_payer"}}]})
        case "/payments":return ok({payments:[p]})
        case "/payments/PM111":return ok({payments:p})
        case "/scenario_simulators/payment_failed/actions/run":p.status="failed";p.retry_if_possible=stop==="automatic";return ok({})
        case "/payments/PM111/actions/retry":
          if(stop==="retry")throw Error("secret")
          if(p.status!=="failed"||body.data.charge_date!=="2026-12-30")issues.push("retry")
          p.status="pending_submission";return ok({})
        case "/scenario_simulators/payment_paid_out/actions/run":p.status="paid_out";return ok({})
        case "/subscriptions/SB111/actions/cancel":sub.status="cancelled";return ok({})
        case "/mandates/MD111/actions/cancel":m.status="cancelled";return ok({})
        default:issues.push(pathname);throw Error("secret")
      }
    }
    const result=await rehearse(env,ref,{send,chargeback,record:async v=>{proof=v},recovery:!chargeback&&stop!=="standard",log:line=>logs.push(line),sleep:async()=>{}})
    assert.deepEqual(issues,[])
    assert.deepEqual(result,{complete:["none","standard","chargeback"].includes(stop),clean:true})
    assert.doesNotMatch(logs.join(" "),/secret|BRQ111|PM111|SB111|MD111|sandbox_only_for_test/)
    if(stop==="confirm")assert.equal(br.status,"cancelled")
    else {
      assert.equal(sub.status,"cancelled")
      assert.equal(m.status,"cancelled")
      assert.equal(writes.filter(v=>v==="/subscriptions").length,1)
      assert.equal(writes.filter(v=>v.endsWith("/retry")).length,["none","retry"].includes(stop)?1:0)
      assert.equal(p.status,chargeback?"charged_back":result.complete?"paid_out":"failed")
      if(stop==="chargeback"){
        assert.equal(eventReads,3)
        const hash=s=>require("node:crypto").createHash("sha256").update(s).digest("hex")
        assert.deepEqual(proof,{payment:hash("PM111"),payout:hash("EV111"),reversal:hash("EV222")})
      }else assert.equal(proof,undefined)
    }
  })
}

test("The chargeback test checks its merchant, preview and unique claim before any provider writes",async()=>{
  const {checkReversal}=await import("../scripts/bacs-sandbox/chargeback.mjs")
  let runs=0,claimed=false,stored
  const db={$executeRaw:async(sql,...args)=>{
    assert.match(sql.join("?"),/current_setting\('neon.branch_id'/)
    if(sql[0].includes("INSERT")){
      assert.equal(args[0],ref)
      if(claimed)return 0
      claimed=true
    }else stored=JSON.parse(args[0])
    return 1
  }}
  const opts={send:async(url,init)=>{
    assert.equal(url,"https://api-sandbox.gocardless.com/creditors?limit=1")
    assert.equal(init.method,"GET")
    return Response.json({creditors:[{name:"K&B GROUPS LTD",verification_status:"successful"}]})
  },run:async(_,key,hooks)=>{
    runs++
    assert.equal(key,ref)
    assert.equal(hooks.chargeback,true)
    await hooks.record({payment:"a".repeat(64),payout:"b".repeat(64),reversal:"c".repeat(64)})
    return {complete:true,clean:true}
  }}
  await assert.rejects(checkReversal({...env,VERCEL_ENV:"production"},db,ref,opts))
  await assert.rejects(checkReversal(env,db,ref,{...opts,send:async()=>Response.json({creditors:[{name:"other"}]})}))
  assert.equal(claimed,false)
  const results=await Promise.all([checkReversal(env,db,ref,opts),checkReversal(env,db,ref,opts)])
  assert.equal(results.filter(r=>r.skipped).length,1)
  assert.equal(runs,1)
  assert.equal(stored.complete&&stored.clean,true)
  assert.equal(stored.evidence.payment,"a".repeat(64))
})

test("Late reconciliation reads only the closed test and never issues another payment",async()=>{
  const {reconcileReversal}=await import("../scripts/bacs-sandbox/chargeback.mjs")
  const {fixture,ref:testRef}=require("./bacs-monitor-fixture.cjs")
  const f=fixture(),saved=[]
  f.subscription.status=f.mandate.status="cancelled"
  f.payment.status="charged_back"
  const db={$queryRaw:async()=>[{updated_at:new Date()}],$executeRaw:async(sql,...args)=>{
    assert.match(sql.join("?"),/state @> .*"clean":true,"complete":false/)
    saved.push(args[0]);return 1
  }}
  const events=["charged_back","paid_out"].map((action,i)=>({id:"EV10"+i,action,resource_type:"payments",links:{payment:f.payment.id}}))
  const send=async(url,opt)=>{
    const u=new URL(url)
    assert.equal(u.origin,"https://api-sandbox.gocardless.com")
    assert.equal(opt.method,"GET")
    if(u.pathname==="/subscriptions")return Response.json({subscriptions:[f.subscription]})
    if(u.pathname==="/events")return Response.json({events})
    return Response.json(f.paths[u.pathname+u.search])
  }
  assert.equal(await reconcileReversal(env,db,testRef,send),true)
  assert.doesNotMatch(saved[0],/PM111|EV10|MD111|SB111/)
  events.pop()
  assert.equal(await reconcileReversal(env,db,testRef,send),false)
  f.mandate.status="active"
  await assert.rejects(reconcileReversal(env,db,testRef,send))
  await assert.rejects(reconcileReversal(env,db,ref,send))
  assert.equal(saved.length,1)
})

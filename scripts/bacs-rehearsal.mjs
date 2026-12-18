// Manual, disposable GBP 9.99 acceptance test. Uses only the provider's sandbox,
// no application account, callback, database, webhook or entitlement write.
import {createHash} from "node:crypto"
import {gatewayKeys, runTrial, readCollections} from "../app/lib/gateway-sandbox.ts"
import {setTimeout as wait} from "node:timers/promises"

const base = "https://api-sandbox.gocardless.com"
const valid = condition => { if (!condition) throw Error("Unexpected sandbox response") }
const id = (value, prefix) => {
  valid(typeof value === "string" && value.startsWith(prefix) && /^[A-Za-z0-9_-]{4,100}$/.test(value))
  return value
}

export async function rehearse(env, ref, {send=fetch, log=console.log, sleep=wait, recovery=false, chargeback=false, record=async()=>{}}={}) {
  valid(!(chargeback && recovery))
  valid(env.VERCEL==="1" && gatewayKeys(env).gocardless && /^[a-f0-9]{32}$/.test(ref))
  valid(/^kinseso-vision-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL))
  const origin="https://"+env.VERCEL_URL
  const trial={}
  let phase="start", mandate, complete=false, clean=true
  const note=s=>log("Bacs QA | "+(chargeback?"chargeback | ":recovery?"recovery | ":"standard | ")+s)
  const through=async(url,init)=>{
    const u=new URL(url)
    valid(u.origin===base && !u.username && !u.password && init.redirect==="error")
    const r=await send(url,init)
    if(!r.ok) {
      // Only a status and well-known reason may leave this process.
      const e=await r.clone().json().catch(()=>null)
      const reason=e?.error?.errors?.[0]?.reason
      const retry = reason==="retry_failed"
      note(phase+" HTTP "+r.status+(retry?" retry_failed":""))
    }
    return r
  }
  const api=async(path,body)=>{
    const headers={Authorization:"Bearer "+env.GOCARDLESS_SANDBOX_TOKEN,"GoCardless-Version":"2015-07-06","Content-Type":"application/json"}
    const r=await through(base+path,{method:body?"POST":"GET",redirect:"error",cache:"no-store",
      signal:AbortSignal.timeout(9000),headers,body:body?JSON.stringify(body):undefined})
    valid(r.ok)
    return r.status===204?{}:r.json()
  }
  const action=(path,data={})=>api(path,{data})
  const simulate=(scenario,resource)=>action("/scenario_simulators/"+scenario+"/actions/run",{links:{resource}})
  const run=()=>runTrial(env,"gocardless","professional",ref,trial,origin,async()=>{},through,chargeback?2:undefined)
  const history=()=>readCollections(env,"gocardless","professional",ref,trial,through)
  async function poll(read,ready,seconds=12){
    for(let i=0;i<=seconds;i++){
      const result=await read()
      if(ready(result))return result
      if(i<seconds)await sleep(1000)
    }
    throw Error("Pending")
  }
  async function request(){
    const k=id(trial.request,"BRQ")
    const b=(await api("/billing_requests/"+k)).billing_requests
    valid(b.id===k && b.metadata?.test_ref===ref && b.mandate_request?.scheme==="bacs")
    return b
  }
  async function getMandate(){
    const k=id(mandate,"MD")
    const m=(await api("/mandates/"+k)).mandates
    valid(m.id===k && m.scheme==="bacs")
    return m
  }
  async function subscription(){
    const s=(await api("/subscriptions/"+id(trial.subscription,"SB"))).subscriptions
    valid(s.id===trial.subscription && s.metadata?.test_ref===ref && s.links?.mandate===mandate &&
      s.amount===999 && s.currency==="GBP" && s.interval===1 && s.interval_unit==="monthly")
    return s
  }
  try {
    phase="hosted approval link"
    const first=await run()
    valid(first.stage==="approval" && new URL(first.url).origin==="https://pay-sandbox.gocardless.com")
    let b=await request()
    valid(b.status==="pending")
    note("sandbox billing request and approval link verified")
    for(const [step,data] of [
      ["collect_customer_details",{customer:{given_name:"Test",family_name:"Customer",email:"kinseso-test-"+ref.slice(0,10)+"@example.com"},
        customer_billing_detail:{address_line1:"1 Test Street",city:"London",postal_code:"SW1A 1AA",country_code:"GB"}}],
      ["collect_bank_account",{account_holder_name:"Test Customer",account_number:"55779911",branch_code:"200000",country_code:"GB"}],
      ["confirm_payer_details",{}]
    ]){
      phase=step
      if(!b.actions?.some(a=>a.type===step && a.status==="pending"))continue
      await action("/billing_requests/"+b.id+"/actions/"+step,data)
      b=await request()
      note(step+" accepted")
    }
    phase="mandate fulfilment"
    if(b.status==="ready_to_fulfil")await run()
    b=await poll(request,b=>b.status==="fulfilled")
    mandate=id(b.links?.mandate_request_mandate,"MD")
    phase="mandate status"
    const m=await getMandate()
    if(["pending_submission","submitted"].includes(m.status)){
      valid((await run()).stage==="pending" && !trial.subscription)
      note("pending mandate blocked subscription")
      phase="mandate activation"
      await simulate("mandate_activated",mandate)
    }
    await poll(getMandate,m=>m.status==="active")
    note("Bacs mandate active")
    phase="monthly plan"
    valid((await run()).stage==="active")
    const sub=await subscription()
    const subscribed=sub.id
    valid(sub.status==="active")
    valid((await run()).stage==="active" && trial.subscription===subscribed)
    note("monthly GBP 9.99 subscription verified and rechecked without a duplicate")
    valid(sub.upcoming_payments?.length>=2&&sub.upcoming_payments.slice(0,2).every(p=>p.amount===999)&&
      sub.upcoming_payments[0].charge_date<sub.upcoming_payments[1].charge_date)
    note("next two scheduled instalments match")
    phase="first collection"
    const rows=async()=>(await api("/payments?subscription="+subscribed+"&limit=10")).payments
    const payments=await poll(rows,rows=>rows.length>0,26)
    valid(payments.length===1)
    const p=payments[0], pid=id(p.id,"PM")
    valid(p.links?.subscription===subscribed && p.links?.mandate===mandate && p.amount===999 && p.currency==="GBP")
    const getPayment=async()=>{
      const item=(await api("/payments/"+pid)).payments
      valid(item.id===pid&&item.links?.subscription===subscribed&&item.links?.mandate===mandate&&item.currency==="GBP"&&item.amount===999)
      return item
    }
    const status=async()=>(await getPayment()).status
    valid(p.status==="pending_submission" && (await history()).pending===1)
    note("one matching pending collection")
    if(recovery){
      phase="failed debit"
      await simulate("payment_failed",pid)
      await poll(status,v=>v==="failed")
      const fail=await history()
      valid(fail.failed===1 && fail.collected===0)
      note("failure detected with zero collected")
      phase="same payment retry"
      // The simulator advances the status but the first charge date may still be in the future.
      await sleep(10000)
      const latest=await getPayment()
      valid(latest.status==="failed")
      if(latest.retry_if_possible===true){
        note("provider automatic retries enabled, manual retry skipped")
        throw Error("Already managed")
      }
      const current=await getMandate()
      valid(current.status==="active")
      const dates=[p.charge_date,current.next_possible_charge_date]
      valid(dates.every(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))))
      const later=new Date(Math.max(...dates.map(d=>Date.parse(d))) + 7*86400000)
      const charge_date=later.toISOString().slice(0,10)
      const audit=await api("/events?payment="+pid+"&limit=10")
      const event=audit.events?.find(e=>e.action==="failed" && e.links?.payment===pid)
      const cause=event?.details?.cause
      // Only the provider simulator's known recoverable cases are in scope.
      valid(cause==="refer_to_payer" || cause==="insufficient_funds")
      note("failure event "+cause)
      await action("/payments/"+pid+"/actions/retry",{charge_date})
      await poll(status,v=>v==="pending_submission")
      note("retry pending on original debit")
    }
    if(chargeback){
      phase="simulated chargeback"
      // This scenario advances the one pending debit through payout to chargeback.
      await simulate("payment_charged_back",pid)
      await poll(status,v=>v==="charged_back",30)
      const result=await history()
      valid(result.collected===0 && result.pending===0 && result.failed===0 && result.reversed===1 && !result.partial)
      note("one reversal and zero collected")
      phase="payment event reconciliation"
      const proof=await poll(async()=>reversalEvidence(pid,await api("/events?payment="+pid+"&limit=50")),
        evidence=>!!evidence,40)
      await record(proof)
      note("provider payout and chargeback events verified")
    }else{
      phase="simulated payout"
      await simulate("payment_paid_out",pid)
      await poll(status,v=>v==="paid_out",22)
      const result=await history()
      valid(result.collected===1 && result.pending===0 && result.failed===0 && result.reversed===0 && !result.partial)
      note("same GBP 9.99 debit paid out in sandbox and counted once")
    }
    complete=true
  } catch {
    note("stopped at "+phase)
  } finally {
    if(trial.request) {
      phase="request cleanup"
      try {
        const b=await request()
        if(b.status==="fulfilled")mandate=id(b.links?.mandate_request_mandate,"MD")
        else if(["pending","ready_to_fulfil"].includes(b.status)){
          await action("/billing_requests/"+b.id+"/actions/cancel")
          valid((await request()).status==="cancelled")
          note("unused request cancelled")
        }else valid(b.status==="cancelled")
      }catch{clean=false;note("request cleanup unverified")}
    }
    if(trial.subscription && mandate) {
      phase="subscription cleanup"
      try {
        const s=await subscription()
        if(s.status==="active")await action("/subscriptions/"+s.id+"/actions/cancel")
        valid((await subscription()).status==="cancelled")
        note("subscription cancelled and read back")
      }catch{clean=false;note("subscription cleanup unverified")}
    }
    if(mandate) {
      phase="mandate cleanup"
      try {
        const m=await getMandate()
        if(m.status!=="cancelled")await action("/mandates/"+m.id+"/actions/cancel")
        await poll(getMandate,m=>m.status==="cancelled")
        note("mandate cancelled and read back")
      }catch{clean=false;note("mandate cleanup unverified")}
    }
  }
  note(complete&&clean?"verified and closed":"incomplete")
  return {complete,clean}
}


// GoCardless can publish paid_out after charged_back. Neither event on its
// own is sufficient. Hash only the two exact events for this synthetic debit.
export function reversalEvidence(payment,audit){
  id(payment,"PM")
  valid(Array.isArray(audit.events) && !audit.meta?.cursors?.after)
  const hash=value=>createHash("sha256").update(value).digest("hex")
  const event=action=>{
    const found=audit.events.filter(e=>e.resource_type==="payments" && e.action===action && e.links?.payment===payment)
    valid(found.length<=1)
    return found.length?hash(id(found[0].id,"EV")):null
  }
  const payout=event("paid_out"), reversal=event("charged_back")
  if(!payout||!reversal)return null
  valid(payout!==reversal)
  return {payment:hash(payment),payout,reversal}
}

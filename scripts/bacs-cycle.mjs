// This module has no entry point. Only a pre-provisioned synthetic test can run.
import {setTimeout as wait} from "node:timers/promises"
import {gatewayKeys, readCollections, runTrial} from "../app/lib/gateway-sandbox.ts"

function check(ok){ if(!ok) throw Error("Unexpected sandbox response") }
const base="https://api-sandbox.gocardless.com"
const note=s=>console.log("Bacs QA | "+s)

export async function cycle(env, ref, task) {
  check(env.VERCEL==="1" && gatewayKeys(env).gocardless && /^[a-f0-9]{32}$/.test(ref))
  check(/^kinseso-vision-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL))
  const origin="https://"+env.VERCEL_URL
  const api=async(path,body)=>{
    const headers={Authorization:"Bearer "+env.GOCARDLESS_SANDBOX_TOKEN,"GoCardless-Version":"2015-07-06","Content-Type":"application/json"}
    const r=await fetch(base+path,{method:body?"POST":"GET",redirect:"error",cache:"no-store",
      signal:AbortSignal.timeout(9000),headers,body:body?JSON.stringify(body):undefined})
    if(!r.ok)note("provider HTTP "+r.status)
    check(r.ok)
    return r.status===204?{}:r.json()
  }
  if(task==="hosted"){
    const {creditors}=await api("/creditors?limit=1")
    const c=creditors[0]
    const match=c?.name?.replace(/\s/g,"").toUpperCase()==="K&BGROUPSLTD"
    const status=c?.verification_status
    note("sandbox merchant match "+!!match+" verification "+(["successful","action_required","in_review"].includes(status)?status:"unknown"))
    check(match)
  }
  const {PrismaClient}=await import("@prisma/client")
  const db=new PrismaClient()
  try{
    const [row]=await db.$queryRaw`SELECT state FROM kinseso_bacs_qa.runs WHERE ref=${ref} AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
    check(!!row)
    const state=row.state
    const save=async()=>{
      const changed=await db.$executeRaw`UPDATE kinseso_bacs_qa.runs SET state=${JSON.stringify(state)}::jsonb, updated_at=now() WHERE ref=${ref} AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
      check(changed===1)
    }
    const run=()=>runTrial(env,"gocardless","professional",ref,state.trial,origin,save,fetch,2)
    if(task==="hosted"){
      check(Object.keys(state).length===0)
      state.trial={}
      state.origin=origin
      const view=await run()
      check(view.stage==="approval" && view.url===state.trial.approval)
      note("private hosted checkout prepared")
      return
    }
    check(task==="first"||task==="renewal")
    await collect({task,ref,state,save,api,run,history:()=>readCollections(env,"gocardless","professional",ref,state.trial)})
  }finally{await db.$disconnect()}
}

function validId(id,prefix) {
  check(typeof id==="string" && id.startsWith(prefix) && /^[a-zA-Z0-9_-]{4,100}$/.test(id))
  return id
}

export async function collect({task,ref,state,save,api,run,history,sleep=wait,log=note}){
  check(task==="first" || task==="renewal")
  const first=task==="first"
  const trial=state.trial
  check(first || (state.first && state.mandate && trial?.subscription && state.dates?.length===2))
  const get=async(type,id)=>(await api("/"+type+"/"+id))[type]
  const simulate=(action,resource)=>api("/scenario_simulators/"+action+"/actions/run",{data:{links:{resource}}})
  const poll=async(read,ready)=>{
    for(let i=0;i<25;i++){
      const v=await read()
      if(ready(v))return v
      await sleep(1200)
    }
    throw Error("Pending")
  }
  const request=async()=>{
    const b=await get("billing_requests",validId(trial.request,"BRQ"))
    check(b.id===trial.request && b.metadata?.test_ref===ref && b.mandate_request?.scheme==="bacs")
    return b
  }
  let b=await request()
  if(first && b.status==="ready_to_fulfil"){
    await run()
    b=await poll(request,v=>v.status==="fulfilled")
  }
  check(b.status==="fulfilled")
  const mid=validId(b.links?.mandate_request_mandate,"MD")
  if(state.mandate)check(mid===state.mandate)
  state.mandate=mid
  delete trial.approval
  await save()
  log("hosted authorisation fulfilled")
  const mandate=async()=>{
    const m=await get("mandates",mid)
    check(m.id===mid && m.scheme==="bacs")
    return m.status
  }
  const before=await mandate()
  if(first && !trial.subscription && ["pending_submission","submitted"].includes(before)){
    await simulate("mandate_activated",mid)
  }
  if(state.closed){
    check(before==="cancelled")
    log("already closed")
    return
  }
  await poll(mandate,v=>v==="active")
  log("Bacs mandate active")
  if(first && !trial.subscription)check((await run()).stage==="active")
  const sid=validId(trial.subscription,"SB")
  const subscription=async()=>{
    const s=await get("subscriptions",sid)
    check(s.id===sid && s.metadata?.test_ref===ref && s.links?.mandate===mid && s.amount===999 &&
      s.count===2 && s.currency==="GBP" && s.interval===1 && s.interval_unit==="monthly")
    return s
  }
  const sub=await subscription()
  check(["active","finished"].includes(sub.status)||(!first && sub.status==="cancelled" && state.second))
  log("matched two-instalment monthly subscription")
  const rows=async()=>{
    const result=await api("/payments?subscription="+sid+"&limit=10")
    const list=result.payments
    check(Array.isArray(list)&&list.length<=2&&!result.meta?.cursors?.after)
    for(const p of list){
      validId(p.id,"PM")
      check(p.amount===999 && p.amount_refunded===0 && p.currency==="GBP" && p.links?.subscription===sid &&
        p.links?.mandate===mid && /^\d{4}-\d\d-\d\d$/.test(p.charge_date))
    }
    return list.sort((a,b)=>a.charge_date.localeCompare(b.charge_date))
  }
  async function recordEvents(p,key){
    // Only identifiers and action names for the signed replay, never bank or payer data.
    const {events}=await api("/events?payment="+p.id+"&limit=50")
    const selected=events.filter(e=>e.resource_type==="payments" && e.links?.payment===p.id &&
      ["created","submitted","confirmed","paid_out"].includes(e.action))
    state[key]=selected.map(e=>({id:validId(e.id,"EV"),resource_type:"payments",action:e.action,links:{payment:p.id}}))
    await save()
  }
  let list=await poll(rows,v=>v.length>0)
  if(!state.dates){
    check(first && list.length===1)
    const dates=[...new Set([list[0].charge_date,...sub.upcoming_payments.map(p=>{
      check(p.amount===999 && /^\d{4}-\d\d-\d\d$/.test(p.charge_date))
      return p.charge_date
    })])].sort()
    check(dates.length===2 && dates[0]===list[0].charge_date && dates[1]>dates[0])
    state.dates=dates
    await save()
  }
  check(list[0].charge_date===state.dates[0])
  if(state.first)check(list[0].id===state.first)
  if(!first){
    check(list[0].status==="paid_out")
    if(list.length===1){
      const h=await history()
      check(h.collected===1 && !h.partial && !h.failed && !h.pending && !h.reversed)
      await recordEvents(list[0],"firstEvents")
      log("second debit has not been generated")
      return
    }
    check(list[1].id!==state.first && list[1].charge_date===state.dates[1] && state.dates[1]>state.dates[0])
    if(state.second)check(state.second===list[1].id)
  }else check(list.length===1)
  const index=first?0:1, p=list[index]
  const summary=await history()
  check(!summary.partial && !summary.failed && !summary.reversed)
  if(p.status==="pending_submission"){
    check(summary.pending===1 && summary.collected===index)
    await simulate("payment_paid_out",p.id)
  }else check(["submitted","confirmed","paid_out"].includes(p.status))
  list=await poll(rows,v=>v[index]?.status==="paid_out")
  check(list.length===index+1 && list[index].id===p.id && list[index].charge_date===state.dates[index] &&
    list[0].status==="paid_out" && (first || (list[0].id===state.first && list[0].charge_date===state.dates[0])))
  const h=await history()
  check(!h.partial && !h.failed && !h.reversed && !h.pending && h.collected===index+1)
  state[first?"first":"second"]=p.id
  await save()
  log(first?"first GBP 9.99 sandbox payment paid out":"distinct GBP 9.99 renewal paid out")
  await recordEvents(p,first?"firstEvents":"secondEvents")
  if(first)return
  const current=await subscription()
  if(current.status==="active")await api("/subscriptions/"+sid+"/actions/cancel",{data:{}})
  check(["finished","cancelled"].includes((await subscription()).status))
  if((await mandate())==="active")await api("/mandates/"+mid+"/actions/cancel",{data:{}})
  await poll(mandate,v=>v==="cancelled")
  state.closed=true
  await save()
  log("test plan ended and mandate cancelled")
}

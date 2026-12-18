// This module has no entry point. Only a pre-provisioned synthetic test can run.
import {gatewayKeys, runTrial} from "../app/lib/gateway-sandbox.ts"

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
    const run=()=>runTrial(env,"gocardless","professional",ref,state.trial,origin,save)
    if(task==="hosted"){
      check(Object.keys(state).length===0)
      state.trial={}
      state.origin=origin
      const view=await run()
      check(view.stage==="approval" && view.url===state.trial.approval)
      note("private hosted checkout prepared")
      return
    }
    throw Error("Unknown task")
  }finally{await db.$disconnect()}
}

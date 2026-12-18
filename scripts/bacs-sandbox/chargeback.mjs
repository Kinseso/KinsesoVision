// Explicit, single-use acceptance run with an independent test payer. Never use
// a checkout reference from the shared renewal test or customer accounts.
import {gatewayKeys,checkConnection,readClosedReversal} from "../../app/lib/gateway-sandbox.ts"
import {rehearse,reversalEvidence} from "../bacs-rehearsal.mjs"

export async function checkReversal(env,db,ref,{run=rehearse,send=fetch}={}){
  if(env.VERCEL!=="1" || !gatewayKeys(env).gocardless || !/^[a-f0-9]{32}$/.test(ref) ||
     !/^kinseso-vision-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL))throw Error("Protected preview required")
  // Verify the test merchant before creating any synthetic objects.
  await checkConnection(env,"gocardless",async(url,init)=>{
    const response=await send(url,init)
    const merchant=(await response.clone().json()).creditors?.[0]
    if(merchant?.name?.replace(/\s/g,"").toUpperCase()!=="K&BGROUPSLTD" ||
       merchant.verification_status!=="successful")throw Error("Unverified sandbox")
    return response
  })
  // PostgreSQL guarantees just one worker claims this reference, even on a
  // concurrent rebuild. A stopped test must be investigated, never resubmitted.
  const claimed=await db.$executeRaw`INSERT INTO kinseso_bacs_qa.runs (ref,state)
    SELECT ${ref}, '{"test":"chargeback"}'::jsonb WHERE current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'
    ON CONFLICT(ref) DO NOTHING`
  if(claimed!==1)return {skipped:true}
  let evidence
  const result=await run(env,ref,{chargeback:true,record:async proof=>{evidence=proof}})
  const state={test:"chargeback",complete:result.complete,clean:result.clean,evidence}
  const saved=await db.$executeRaw`UPDATE kinseso_bacs_qa.runs SET state=${JSON.stringify(state)}::jsonb, updated_at=now()
    WHERE ref=${ref} AND state->>'test'='chargeback' AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
  if(saved!==1)throw Error("Unable to record result")
  return result
}

// Only the evidence on an already closed, incomplete sandbox test may change.
export async function reconcileReversal(env,db,ref,send=fetch){
  if(env.VERCEL!=="1" || !gatewayKeys(env).gocardless || !/^[a-f0-9]{32}$/.test(ref))return false
  const [row]=await db.$queryRaw`SELECT updated_at FROM kinseso_bacs_qa.runs
    WHERE ref=${ref} AND state @> '{"test":"chargeback","clean":true,"complete":false}'::jsonb
    AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
  if(!row)return false
  const {payment,audit}=await readClosedReversal(env,ref,row.updated_at,send)
  const evidence=reversalEvidence(payment,audit)
  if(!evidence)return false
  const saved=await db.$executeRaw`UPDATE kinseso_bacs_qa.runs SET state=state || ${JSON.stringify({complete:true,evidence})}::jsonb
    WHERE ref=${ref} AND state @> '{"test":"chargeback","clean":true,"complete":false}'::jsonb
    AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
  return saved===1
}

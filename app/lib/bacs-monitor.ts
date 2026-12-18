import {createHash} from "node:crypto"
import type {PrismaClient} from "@prisma/client"
import {gatewayKeys,readBacsRun} from "./gateway-sandbox.ts"
import {monthlyPence} from "./subscription-summary.ts"
import {summarise} from "./test-collections.ts"

// Only the isolated two-payment test is shared among verified administrators.
// No client input can select a different subscription or Neon branch.
const ref="45de9a4dc8fb5b0d1c3ededcddfc553d"
const dates=["2026-12-23","2027-01-25"] as const
const pence=monthlyPence.professional
type Run={request:string;mandate:string;subscription:string;first:string;second:string|null;dates:string[]}
type Delivery={direct:number;replay:number;receiverSeen:boolean}
type Stage="scheduled"|"pending"|"confirmed"|"paid_out"|"failed"|"reversed"|"cancelled"|"review"
type Cycle={date:string;stage:Stage}
type Merchant="successful"|"in_review"|"action_required"|"unknown"
type Mandate="active"|"cancelled"|"review"
type Plan="active"|"finished"|"cancelled"|"review"
export type HostedReport={status:"unavailable"|"review"|"missing"}|{
 status:"checked";pence:number;merchant:Merchant;liveApproval:"unverified";checkout:"fulfilled"
 mandate:Mandate;plan:Plan;first:Cycle;renewal:Cycle;delivery:Delivery|null
}

function match(condition:unknown):asserts condition {
 if(!condition)throw Error("Unexpected test record")
}
function stage(payment:{status:string;amount_refunded:number}):Stage{
 if(payment.amount_refunded>0||payment.status==="charged_back")return "reversed"
 switch(payment.status){
  case "paid_out":case "confirmed":case "cancelled":return payment.status
  case "pending_customer_approval":case "pending_submission":case "submitted":return "pending"
  case "failed":case "customer_approval_denied":return "failed"
  default:return "review"
 }
}

async function readRun(db:PrismaClient){
 const [ready]=await db.$queryRaw<{ok:boolean}[]>`SELECT current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'
  AND to_regclass('kinseso_bacs_qa.runs') IS NOT NULL AS ok`
 if(!ready?.ok)return
 const [row]=await db.$queryRaw<Run[]>`SELECT state#>>'{trial,request}' AS request,
  state#>>'{trial,subscription}' AS subscription, state->>'mandate' AS mandate,
  state->>'first' AS first, state->>'second' AS second, state->'dates' AS dates
  FROM kinseso_bacs_qa.runs WHERE ref=${ref} AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
 return row
}

async function receipts(db:PrismaClient,payments:string[]):Promise<Delivery>{
 const hashes=payments.map(id=>createHash("sha256").update(id).digest("hex"))
 const [counts]=await db.$queryRaw<Delivery[]>`SELECT
   count(*) FILTER (WHERE source='sandbox')::int AS direct,
   count(*) FILTER (WHERE source='replay')::int AS replay,
   EXISTS(SELECT 1 FROM kinseso_bacs_qa.receipts WHERE source='sandbox') AS "receiverSeen"
   FROM kinseso_bacs_qa.receipts WHERE kind='payments' AND resource_hash=ANY(${hashes}::text[])`
 match(counts && Number.isInteger(counts.direct) && Number.isInteger(counts.replay) && typeof counts.receiverSeen==="boolean")
 return {direct:counts.direct,replay:counts.replay,receiverSeen:counts.receiverSeen}
}

export async function hostedReport(env:Record<string,string|undefined>,db:PrismaClient,send=fetch):Promise<HostedReport>{
 if(!gatewayKeys(env).gocardless)return {status:"missing"}
 try{
  const row=await readRun(db)
  if(!row)return {status:"unavailable"}
  match(row.dates?.length===2 && dates.every((d,i)=>d===row.dates[i]) && /^PM[0-9a-zA-Z_-]{2,98}$/.test(row.first))
  const {merchant,checkout,authority,plan,payments}=await readBacsRun(env,ref,row,send).catch(()=>({merchant:null,checkout:null,authority:null,plan:null,payments:null}))
  if(!payments)return {status:"unavailable"}
  match(merchant?.name?.replace(/\s/g,"").toUpperCase()==="K&BGROUPSLTD" &&
    merchant.id && authority?.links?.creditor===merchant.id)
  match(checkout?.id===row.request && checkout.status==="fulfilled" && checkout.metadata?.test_ref===ref &&
    checkout.mandate_request?.scheme==="bacs" && checkout.links?.mandate_request_mandate===row.mandate)
  match(authority?.id===row.mandate && authority.scheme==="bacs" && plan?.id===row.subscription &&
    plan.links?.mandate===row.mandate && plan.metadata?.test_ref===ref && plan.count===2 &&
    plan.currency==="GBP" && plan.amount===pence && plan.interval===1 && plan.interval_unit==="monthly")
  const summary=summarise("gocardless",payments,row.subscription,pence)
  const rows=payments.payments
  match(!summary.partial && rows.length>=1 && rows.length<=2)
  for(const payment of rows)match(/^PM[0-9a-zA-Z_-]{2,98}$/.test(payment.id) && payment.links?.mandate===row.mandate)
  const original=rows.find((p:{id:string})=>p.id===row.first)
  const next=rows.find((p:{id:string})=>p.id!==row.first)
  match(original?.charge_date===dates[0] && (!next||next.charge_date===dates[1]) && (!row.second||row.second===next?.id))
  const scheduled=plan.upcoming_payments?.some((p:{charge_date:string;amount:number})=>p.charge_date===dates[1] && p.amount===pence)
  const renewal=next?stage(next):plan.status==="cancelled"||authority.status==="cancelled"?"cancelled":
    plan.status==="active"&&authority.status==="active"&&scheduled?"scheduled":"review"
  const delivery=await receipts(db,rows.map((p:{id:string})=>p.id)).catch(()=>null)
  return {status:"checked",pence,liveApproval:"unverified",checkout:"fulfilled",
   merchant:["successful","in_review","action_required"].includes(merchant.verification_status)?merchant.verification_status:"unknown",
   mandate:["active","cancelled"].includes(authority.status)?authority.status:"review",
   plan:["active","cancelled","finished"].includes(plan.status)?plan.status:"review",
   first:{date:dates[0],stage:stage(original)},renewal:{date:dates[1],stage:renewal},delivery}
 }catch{return {status:"review"}}
}

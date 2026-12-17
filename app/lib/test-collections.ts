import type {Method} from "./gateway-sandbox.ts"

export type Collections={collected:number;pending:number;failed:number;reversed:number;partial:boolean}
type Entry={id:string;status:string;currency:string;pence:number;refunded:number}

function pence(value:unknown){
 if(typeof value!=="string"||!/^\d{1,9}(\.\d{1,2})?$/.test(value))return NaN
 const [p,f=""]=value.split(".")
 return Number(p)*100+Number(f.padEnd(2,"0"))
}

// Fail closed on ambiguous or duplicate records. Never send provider IDs, bank data,
// payer names or emails to the browser. These counts never affect entitlements.
export function summarise(method:Method,payload:any,subscription:string,expected:number):Collections{
 const pp=method==="paypal"
 const rows=pp?payload?.transactions:payload?.payments
 if(!Array.isArray(rows)||rows.length>100)throw Error("Invalid payment history")
 const summary={collected:0,pending:0,failed:0,reversed:0,
  partial:pp?!!(payload.total_pages>1||payload.total_items>rows.length||payload.links?.some((l:any)=>l.rel==="next")):
   !!payload.meta?.cursors?.after}
 const seen=new Set<string>()
 for(const row of rows){
  if(!pp&&row?.links?.subscription!==subscription)throw Error("Unexpected subscription")
  const gross=row?.amount_with_breakdown?.gross_amount
  const entry:Entry={id:row.id,status:row.status,currency:pp?gross?.currency_code:row.currency,
   pence:pp?pence(gross?.value):row.amount,refunded:pp?0:row.amount_refunded}
  if(!entry.id||typeof entry.id!=="string"||seen.has(entry.id)||entry.currency!=="GBP"||
    entry.pence!==expected||!Number.isSafeInteger(entry.refunded)||entry.refunded<0||entry.refunded>entry.pence)
    throw Error("Payment details did not match this test")
  seen.add(entry.id)
  const state=entry.status
  if(entry.refunded>0||(pp?["REFUNDED","PARTIALLY_REFUNDED"]:["charged_back"]).includes(state))summary.reversed++
  else if((pp?["COMPLETED"]:["confirmed","paid_out"]).includes(state))summary.collected++
  else if((pp?["PENDING"]:["submitted","pending_customer_approval","pending_submission"]).includes(state))summary.pending++
  else if((pp?["DECLINED","FAILED"]:["failed","cancelled","customer_approval_denied"]).includes(state))summary.failed++
  else throw Error("Unknown payment status")
 }
 return summary
}

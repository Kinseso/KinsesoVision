const ref="45de9a4dc8fb5b0d1c3ededcddfc553d"
function fixture(){
 const run={request:"BRQ111",mandate:"MD111",subscription:"SB111",first:"PM111",second:null,dates:["2026-12-23","2027-01-25"]}
 const merchant={id:"CR111",name:"K&B GROUPS LTD",verification_status:"successful"}
 const checkout={id:run.request,metadata:{test_ref:ref},mandate_request:{scheme:"bacs"},status:"fulfilled",
  links:{mandate_request_mandate:run.mandate},email:"secret@example.invalid"}
 const mandate={id:run.mandate,scheme:"bacs",links:{creditor:merchant.id},status:"active"}
 const subscription={id:run.subscription,links:{mandate:run.mandate},metadata:{test_ref:ref},count:2,amount:999,currency:"GBP",
  interval:1,interval_unit:"monthly",status:"active",upcoming_payments:[{charge_date:run.dates[1],amount:999}]}
 const payment={id:run.first,charge_date:run.dates[0],links:{subscription:run.subscription,mandate:run.mandate},status:"paid_out",
  description:"Private reference",amount:999,amount_refunded:0,currency:"GBP"}
 const renewal={...structuredClone(payment),id:"PM222",charge_date:run.dates[1]}
 const history={payments:[payment],meta:{cursors:{after:null}}}
 const paths={
  "/events?payment=PM111&limit=50":{events:[{id:"EV103",resource_type:"payments",action:"paid_out",links:{payment:"PM111"}}]},
  "/events?payment=PM222&limit=50":{events:[{id:"EV203",resource_type:"payments",action:"paid_out",links:{payment:"PM222"}}]},
  "/creditors?limit=1":{creditors:[merchant]},
  "/billing_requests/BRQ111":{billing_requests:checkout},
  "/mandates/MD111":{mandates:mandate},
  "/subscriptions/SB111":{subscriptions:subscription},
  "/payments?subscription=SB111&limit=10":history
 }
 return {run,merchant,checkout,mandate,subscription,payment,renewal,history,paths}
}
module.exports={fixture,ref}

const test=require("node:test"),assert=require("node:assert/strict")
const {callDetails,localTestDraft,disabledEmergencyDispatch}=require("../trust/lib/emergency-assist.ts")
test("UK manual call link only for explicit actual UK choice; display locales cannot select number",()=>{
 assert.equal(callDetails("uk").href,"tel:999")
 for(const v of [null,"GB","UK","unknown","elsewhere","US","112","tel:999",{}])assert.equal(callDetails(v),null)
})
test("only fixed fictional concerns and owner preferences produce unsent sample",()=>{
 for(const concern of ["Urgent safety threat","Fire","Road accident","Medical emergency"]){
  const draft=localTestDraft(concern,"Text and sound example")
  assert.match(draft.text,/^TEST ONLY/);assert.match(draft.text,/no contact or emergency service has been notified/)
  assert.equal(draft.status,"Draft only · not sent");assert.equal(draft.maskedOwner,"•••• 1234 (fictional example)")
 }
 for(const input of ["999","Real name","Emergency detected","actual private details",null])assert.equal(localTestDraft(input,"Text message example"),null)
 assert.equal(localTestDraft("Fire","Send live"),null)
})
test("dispatch permanently fails closed; no transport or recipient operation",async()=>{
 for(const method of ["GET","POST","PATCH","DELETE"]){
  const r=disabledEmergencyDispatch(method)
  assert.equal(r.status,method==="GET"?200:403)
  assert.deepEqual(await r.json(),{enabled:false,mode:"disabled",delivery:"not-sent",reason:"approval-required"})
  assert.equal(r.headers.get("cache-control"),"private, no-store")
 }
})

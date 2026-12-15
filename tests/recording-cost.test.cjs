const {test}=require("node:test")
const assert=require("node:assert/strict")
const {estimate,rateDefaults}=require("../app/lib/recording-cost.ts")
test("continuous plans need extra capacity, playback affects egress independently",()=>{
 for(const [count,days,gb] of [[1,7,75.6],[3,30,972],[10,90,9720]]){
  const a=estimate(count,1,1440,days,10)
  assert.ok(Math.abs(a.rawGB-gb)<1e-8)
  assert.equal(a.playbackGB,4.5)
  assert.equal(a.writes,259200*count)
  assert.ok(a.pricePence*.65>=a.costPence)
  assert.ok(a.costPence<estimate(count,1,1440,days,10,{...rateDefaults,egressMicrosUSD:50000}).costPence)
 }
})
test("event minutes, codec rates, invalid limits and rounding",()=>{
 assert.ok(estimate(10,1,5,90,0).capacityGB<150)
 assert.equal(estimate(1,2,10,7,0).rawGB,2*estimate(1,1,10,7,0).rawGB)
 for(const v of [[1,1,1441,7,0],[0,1,10,1,0],[1,Infinity,1,1,0],[1,1,1,1,-1],[1,1,1,1,0,{...rateDefaults,targetMarginPercent:100}]]){
  assert.throws(()=>estimate(...v))
 }
})

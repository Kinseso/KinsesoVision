const {test}=require("node:test")
const assert=require("node:assert/strict")
const {RecordingHold,verifyReceipt,retryDelay}=require("../trust/lib/receipt.ts")
const {exclusiveExport,ExportBusy}=require("../app/studio/export-lock.ts")

test("recording receipts bind every segment field, reject expired or quarantined results",()=>{
 const clip={capture:500,device:"one",bytes:45000,sha256:"a".repeat(64)}
 const good={...clip,id:"upload",sequence:500,status:"Verified",verified:600,until:900}
 verifyReceipt(good,clip,"upload",700)
 for(const diff of [{id:"other"},{device:"two"},{capture:501},{sequence:501},{bytes:2},{sha256:"b".repeat(64)},
                    {status:"Quarantined"},{verified:null},{verified:0},{until:700},{until:undefined}]){
  assert.throws(()=>verifyReceipt({...good,...diff},clip,"upload",700),RecordingHold)
 }
})
test("transient recording retries slow down and cap at five minutes",()=>{
 assert.deepEqual([0,1,2,3,4,5,80].map(retryDelay),[1000,2000,4000,8000,16000,32000,300000])
})
test("same-tab exports exclude overlapping work and release after cancellation",async()=>{
 let release
 const first=exclusiveExport(()=>new Promise(resolve=>{release=resolve}),null)
 await assert.rejects(exclusiveExport(async()=>assert.fail(),null),ExportBusy)
 release()
 await first
 await assert.rejects(exclusiveExport(async()=>{throw Error("canceled")},null),/canceled/)
 assert.equal(await exclusiveExport(async()=>42,null),42)
})
test("browser lock rejects competing tabs before creating media streams",async()=>{
 const locks={request:async(name,opt,run)=>{
  assert.equal(name,"kinseso-video-export")
  assert.equal(opt.ifAvailable,true)
  return run(null)
 }}
 await assert.rejects(exclusiveExport(async()=>assert.fail(),locks),ExportBusy)
})

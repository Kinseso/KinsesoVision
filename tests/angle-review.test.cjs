const {test}=require("node:test")
const assert=require("node:assert/strict")
const {overlap,pairNotes}=require("../trust/lib/angle-review.ts")
test("show only the interval covered by both sources around manual anchors",()=>{
 assert.deepEqual(overlap(1000,1500,5000,2500),{first:-1000,last:999})
 assert.deepEqual(overlap(0,500,2000,2000),{first:0,last:1499})
 assert.deepEqual(overlap(50,0,51,700),{first:0,last:0})
 for(const v of [NaN,-1,Infinity,1000,1.1])assert.throws(()=>overlap(v,50,1000,1000))
})
test("comparison notes preserve both identities and selected offsets but omit local names",()=>{
 const a={file:{name:"private",size:200},sha256:"a".repeat(64),view:"Rear",from:200}
 const b={...a,sha256:"b".repeat(64),view:"Front",from:900}
 const out=pairNotes([a,b],-150,true)
 assert.equal(out.kind,"Inset")
 assert.deepEqual(out.sources.map(s=>s.requestedMs),[50,750])
 assert(!JSON.stringify(out).includes("private"))
 assert.equal(out.sources[1].sha256,b.sha256)
})

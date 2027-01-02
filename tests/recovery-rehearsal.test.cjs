const test=require('node:test'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto')
const {rehearseRecovery,sampleClip,sampleProvenance,exampleFingerprint}=require('../trust/lib/recovery-rehearsal.ts')
const {fingerprint,timelineArchive,inspectCopy}=require('../trust/lib/check-copy.ts')
test('built-in synthetic clip hash matches known original bytes and rejects mutation; missing remains unchecked',async()=>{
 const bytes=sampleClip();assert.equal(bytes.length,630);assert.equal(await fingerprint(new Blob([bytes])),exampleFingerprint)
 assert.deepEqual(await rehearseRecovery(webcrypto.subtle),{intact:true,alteredRejected:true,missing:'not checked'})
})
test('crypto failure never reports successful rehearsal',async()=>{await assert.rejects(rehearseRecovery({digest:async()=>{throw Error('unavailable')}}))})
test('incorrect checksum engine cannot pass intact check',async()=>{const r=await rehearseRecovery({digest:async()=>new Uint8Array(32).buffer});assert.equal(r.intact,false)})
test('fictional provenance distinguishes timestamp source, expected missing clip and estimated gap',()=>{
 const x=sampleProvenance()
 assert.equal(x.gap,'Estimated gap · 1.00 s')
 assert.equal(Date.parse(x.missingExpectedUTC)-Date.parse(x.firstUTC),1000)
 assert.equal(x.differenceSeconds,120)
 assert.equal(x.importedTimeSource,'File modified; actual capture time unknown')
})
test('existing case archive roundtrip retains original clip bytes, ordering, marked moments and separate saved provenance; missing/tampered clips fail',async()=>{
 const b=sampleClip(),hash=await fingerprint(new Blob([b])),first=Date.parse('2030-01-01T12:00:00Z'),next=first+2000
 const stamp={capture:first,bytes:b.length,sha256:hash}
 const item={id:'test-case',title:'Fictional evidence review',rev:0,clip:'a',recording:stamp,context:[{...stamp,id:'b',capture:next}],notes:'Fictional clock difference 120 seconds; one expected clip missing. Actual incident time unknown.',moments:[{clip:'b',ms:500,note:'Sample marked moment'}]}
 const originals=new Map([['a',new Blob([b])],['b',new Blob([b])]])
 const zip=await timelineArchive(item,originals)
 let restored=[]
 const report=await inspectCopy(zip,(clips,summary)=>{restored=clips;assert.equal(summary.notes,item.notes)})
 assert.equal(report.clips.length,2);assert.equal(restored.length,2)
 for(const row of restored)assert.deepEqual(new Uint8Array(await row.video.arrayBuffer()),b)
 assert.equal(restored[1].moments[0].note,'Sample marked moment')
 await assert.rejects(timelineArchive(item,new Map([['a',new Blob([b])]])))
 const modified=sampleClip();modified[modified.length-1]^=1
 await assert.rejects(timelineArchive(item,new Map([['a',new Blob([b])],['b',new Blob([modified])]])))
})

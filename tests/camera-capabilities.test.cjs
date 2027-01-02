const {test}=require("node:test")
const assert=require("node:assert/strict")
const {cameraPlan,cameraFamilies,sourceChoices}=require("../trust/lib/camera-capabilities.ts")
const baseline={family:cameraFamilies[0],model:"",firmware:"",sources:[],consent:true}
test("Local camera plan is permission gated; malformed identities/interfaces fail closed",()=>{
 assert.equal(cameraPlan({...baseline,consent:false}),null)
 assert.equal(cameraPlan({...baseline,family:"fake"}),null)
 assert.equal(cameraPlan({...baseline,sources:["auto-scan"]}),null)
 for(const model of ["http://private.invalid","192.168.0.1","a".repeat(49),"line\nnext"])assert.equal(cameraPlan({...baseline,model}),null)
})
test("Documented leads never grant direct pairing, live view, control or retrieval",()=>{
 for(const family of cameraFamilies){
  const plan=cameraPlan({...baseline,family,model:"Test-model",firmware:"v1.2",sources:sourceChoices.map(s=>s.id)})
  assert.equal(plan.identified,true)
  assert.equal(plan.localReview,true)
  assert.equal(plan.systemPreview,true)
  assert.equal(plan.authorisedGateway,true)
  assert.deepEqual(plan.documentationLeads,["profile-t","profile-g","vendor-sdk"])
  for(const key of ["directPairing","directControl","directLive","directRetrieval"])assert.equal(plan[key],false)
 }
})
test("Missing model or firmware does not infer a network route while independent file review stays available",()=>{
 const plan=cameraPlan({...baseline,family:"GPLUSPR / possible W6 family",sources:["files","gateway","vendor-sdk"]})
 assert.equal(plan.identified,false)
 assert.equal(plan.localReview,true)
 assert.equal(plan.systemPreview,false)
 assert.equal(plan.authorisedGateway,false)
 assert.deepEqual(plan.documentationLeads,[])
 assert.equal(plan.directPairing,false)
 const empty=cameraPlan(baseline)
 assert.equal(empty.localReview,false)
 assert.equal(empty.systemPreview,false)
 assert.equal(empty.authorisedGateway,false)
})

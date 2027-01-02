const {test}=require("node:test")
const assert=require("node:assert/strict")
const {negotiateLocalRead}=require("../trust/lib/onvif-local-contract.ts")
const identity={model:"Synthetic T-G",firmware:"fixture-1"}
const endpoint="https://192.168.10.40/onvif/device_service"
const claim={identity,profiles:["T","G"],services:["media","recording","search","replay"],tlsVerified:true,peerOrigin:"https://192.168.10.40"}
const input={permission:true,identity,endpoint,claim}
test("Synthetic conformant-style local device capability fixture allows read-only operations only",()=>{
 const plan=negotiateLocalRead(input)
 assert.deepEqual(plan.operations,["preview-read","recording-list-read","recorded-media-read"])
 assert.deepEqual(plan.writes,[])
 assert.equal(plan.requiresVerifiedTLS,true)
 assert.equal(negotiateLocalRead({...input,claim:{...claim,profiles:["T"]}}).operations.length,1)
 assert.deepEqual(negotiateLocalRead({...input,claim:{...claim,profiles:["G"],services:["recording","replay"]}}).operations,[])
 assert.deepEqual(negotiateLocalRead({...input,claim:{...claim,profiles:[]}}).operations,[])
})
test("Explicit permission, peer identity and verified TLS are required even for read-only fixture",()=>{
 for(const change of [{permission:false},{identity:{...identity,firmware:"other"}},{claim:{...claim,tlsVerified:false}},{claim:{...claim,peerOrigin:"https://192.168.10.41"}}]) assert.equal(negotiateLocalRead({...input,...change}),null)
})
test("No server fetch, DNS, broad scan, arbitrary public/loopback/metadata addresses or URL credentials",()=>{
 for(const endpoint of ["http://192.168.10.40/onvif/device_service","https://127.0.0.1/test","https://169.254.169.254/test","https://8.8.8.8/test","https://camera.local/test","https://user:pass@192.168.10.40/test","https://192.168.010.40/test","https://3232238120/test","https://192.168.10.40/test?secret=foo","https://192.168.10.40/test#secret","https://192.168.10.40/test/../secret","https://192.168.10.40/test/%2e%2e","https://192.168.10.40//test"])assert.equal(negotiateLocalRead({...input,endpoint}),null)
})

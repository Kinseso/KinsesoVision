const {test}=require("node:test"),assert=require("node:assert/strict")
const {mediaRoute,relayAvailable}=require("../trust/lib/media-route.ts")
test("relay-only setup needs authenticated TURN, never STUN alone",()=>{
 for(const servers of [[],[{urls:"stun:example.invalid"}],[{urls:"turn:example.invalid"}]])assert.equal(relayAvailable(servers),false)
 assert.ok(relayAvailable([{urls:["turns:example.invalid"],username:"fixture",credential:"test"}]))
})
test("media path uses only selected candidates, covers either end and withholds incomplete results",async()=>{
 const report=(local,remote)=>({getStats:async()=>new Map([
  ["transport",{type:"transport",selectedCandidatePairId:"chosen"}],
  ["unused",{candidateType:"relay"}],["chosen",{localCandidateId:"a",remoteCandidateId:"b"}],
  ["a",{candidateType:local}],["b",{candidateType:remote}]
 ])})
 for(const pair of [["relay","host"],["host","relay"]])assert.equal(await mediaRoute(report(...pair)),"relay")
 assert.equal(await mediaRoute(report("srflx","host")),"direct")
 assert.equal(await mediaRoute(report("host",undefined)),"unknown")
 assert.equal(await mediaRoute({getStats:async()=>{throw Error()}}),"unknown")
})

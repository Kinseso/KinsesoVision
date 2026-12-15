// Reconstruct recognition accounting from the ordered event journal alone.
const assert=require("node:assert/strict")
module.exports=function replay(logs){
 const events=new Map(),balances=new Map()
 let gross=0n,net=0n,reversals=0
 for(const {name,args} of logs){
  const key=args[0]
  if(name==="Proposed"){
   assert(!events.has(key))
   const [,author,member,score]=args
   assert(author!==member&&score>0n&&score<=100n)
   events.set(key,{member:member.toLowerCase(),score,state:1n})
   continue
  }
  const item=events.get(key)
  assert(item)
  const {member,score,state}=item
  const update=delta=>{
   const next=(balances.get(member)??0n)+delta
   assert(next>=0n)
   balances.set(member,next)
   net+=delta
  }
  if(name==="Disputed"){
   assert.equal(state,3n)
   item.reason=args[1]
   item.state=4n
  }else if(name==="Reversed"){
   assert.equal(state,4n)
   assert.equal(item.reason,args[1])
   item.state="awaiting-reversal-confirmation"
  }else{
   assert.equal(name,"Reviewed")
   const decision=args[1]
   if(state===1n){
    assert(decision===2n||decision===3n)
    if(decision===3n){gross+=score;assert(gross<=10000n);update(score)}
   }else if(state===4n){
    assert.equal(decision,3n)
   }else{
    assert.equal(state,"awaiting-reversal-confirmation")
    assert.equal(decision,5n)
    update(-score)
    reversals++
   }
   item.state=decision
  }
 }
 for(const item of events.values())assert.notEqual(item.state,"awaiting-reversal-confirmation")
 return {gross,net,reversals,balances}
}

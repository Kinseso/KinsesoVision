// No RPC, wallet, keys, external network or persistent state.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const solc=require('solc')
const {createVM}=require('@ethereumjs/vm')
const {Mainnet,createCustomCommon}=require('@ethereumjs/common')
const {createAddressFromBigInt}=require('@ethereumjs/util')
const {Interface,getBytes,id}=require('ethers')
const source=fs.readFileSync(__dirname+'/LocalPoints.sol','utf8')
const compiled=JSON.parse(solc.compile(JSON.stringify({
 language:'Solidity',sources:{'LocalPoints.sol':{content:source}},
 settings:{evmVersion:'shanghai',outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}
})))
assert.deepEqual(compiled.errors??[],[])
const {abi,evm}=compiled.contracts['LocalPoints.sol'].LocalPoints
const iface=new Interface(abi)
const replay=require('./replay.cjs')
const journal=[]
const [proposer,reviewer,author,member]=[501n,502n,503n,504n].map(n=>createAddressFromBigInt(n))
async function deploy(chainId,second=reviewer){
 const common=createCustomCommon({chainId},Mainnet)
 const vm=await createVM({common})
 const result=await vm.evm.runCall({caller:proposer,data:getBytes('0x'+evm.bytecode.object+iface.encodeDeploy([String(second)]).slice(2)),gasLimit:3000000n})
 return {vm,result}
}
async function check(){
 for(const chain of [1,11155111])assert.ok((await deploy(chain)).result.execResult.exceptionError)
 for(const second of [proposer,createAddressFromBigInt(0n)])assert.ok((await deploy(31337,second)).result.execResult.exceptionError)
 const {vm,result}=await deploy(31337)
 assert.ifError(result.execResult.exceptionError)
 const to=result.createdAddress
 assert.ok(to)
 const call=async(caller,name,args,accept=true)=>{
  const data=getBytes(iface.encodeFunctionData(name,args))
  const {execResult:r}=await vm.evm.runCall({to,caller,data,gasLimit:500000n})
  assert.equal(!r.exceptionError,accept,name)
  if(!accept)assert.equal(r.logs?.length??0,0)
  for(const [address,topics,bytes] of r.logs??[]){
   assert.deepEqual(address,to.bytes)
   const log=iface.parseLog({topics:topics.map(t=>"0x"+Buffer.from(t).toString("hex")),data:"0x"+Buffer.from(bytes).toString("hex")})
   assert.ok(log)
   journal.push(log)
  }
  if(accept&&r.returnValue.length)return iface.decodeFunctionResult(name,r.returnValue)[0]
 }
 const award=(n,score=100)=>[id('synthetic-'+n),String(author),String(member),score]
 const a=award(0),event=a[0],reason=id("duplicate-source"),zero=id("x").replace(/[a-f0-9]/g,"0")
 const stats=async(net,gross)=>{
  const result=replay(journal)
  assert.equal(result.net,BigInt(net))
  assert.equal(result.gross,BigInt(gross))
  assert.equal(result.balances.get(String(member))??0n,BigInt(net))
  assert.equal(await call(member,'points',[String(member)]),BigInt(net))
  assert.equal(await call(member,'total',[]),BigInt(net))
  assert.equal(await call(member,'gross',[]),BigInt(gross))
 }
 for(const bad of [award(0,101),award(0,0),[zero,...a.slice(1)],[event,String(member),String(member),1],
    [event,String(author),String(proposer),10],[event,String(reviewer),String(member),10]]){
  await call(proposer,'propose',bad,false)
 }
 for(const who of [member,reviewer])await call(who,'propose',a,false)
 const rejected=award(-1)
 await call(proposer,'propose',rejected)
 await call(reviewer,'review',[rejected[0],false])
 await call(reviewer,'review',[rejected[0],true],false)
 await call(proposer,'propose',rejected,false)
 await call(proposer,'propose',a)
 await call(proposer,'propose',a,false)
 for(const who of [member,proposer])await call(who,'review',[event,true],false)
 await stats(0,0)
 await call(reviewer,'review',[event,true])
 await call(reviewer,'review',[event,true],false)
 await stats(100,100)
 await call(proposer,'dispute',[event,zero],false)
 await call(reviewer,'dispute',[event,reason],false)
 await call(proposer,'dispute',[event,reason])
 await call(proposer,'resolve',[event,reason,true],false)
 await call(reviewer,'resolve',[event,id('other'),true],false)
 await stats(100,100)
 await call(reviewer,'resolve',[event,reason,false])
 await stats(100,100)
 await call(proposer,'dispute',[event,reason])
 await call(reviewer,'resolve',[event,reason,true])
 await call(reviewer,'resolve',[event,reason,true],false)
 await call(proposer,'propose',a,false)
 await stats(0,100)
 // Outstanding proposals cannot bypass the lifetime cap after approval or reversal.
 await call(proposer,'propose',award(100))
 for(let i=1;i<100;i++){
  await call(proposer,'propose',award(i))
  await call(reviewer,'review',[award(i)[0],true])
 }
 await call(reviewer,'review',[award(100)[0],true],false)
 await call(proposer,'propose',award(101,1),false)
 await stats(9900,10000)
 const reversal=journal.findIndex(log=>log.name==="Reversed")
 assert.ok(reversal>0)
 assert.equal(replay(journal).reversals,1)
 assert.throws(()=>replay(journal.filter((_,i)=>i!==reversal)))
 assert.throws(()=>replay(journal.slice(0,reversal+1)))
 assert.throws(()=>replay([...journal,journal[0]]))
 console.log("Journal replay passed for",journal.length,"logs. Missing, incomplete and duplicate reversal or proposal tests passed.")
 assert.equal(iface.hasFunction('transfer'),false)
 console.log('Local chain only. Dual review, dispute, reversal, duplicate, cap and role checks passed.')
}
check().catch(e=>{console.error(e);process.exitCode=1})

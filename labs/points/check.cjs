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
const [reviewer,author,member]=[501n,502n,503n].map(n=>createAddressFromBigInt(n))
async function deploy(chainId){
 const common=createCustomCommon({chainId},Mainnet)
 const vm=await createVM({common})
 const result=await vm.evm.runCall({caller:reviewer,data:getBytes('0x'+evm.bytecode.object),gasLimit:3000000n})
 return {vm,result}
}
async function check(){
 for(const chain of [1,11155111])assert.ok((await deploy(chain)).result.execResult.exceptionError)
 const {vm,result}=await deploy(31337)
 assert.ifError(result.execResult.exceptionError)
 const to=result.createdAddress
 assert.ok(to)
 const call=async(caller,name,args,accept=true)=>{
  const data=getBytes(iface.encodeFunctionData(name,args))
  const {execResult:r}=await vm.evm.runCall({to,caller,data,gasLimit:500000n})
  assert.equal(!r.exceptionError,accept,name)
  if(accept&&r.returnValue.length)return iface.decodeFunctionResult(name,r.returnValue)[0]
 }
 const award=(n,score=100)=>[id('synthetic-'+n),String(author),String(member),score]
 await call(member,'recognise',award(0),false)
 await call(reviewer,'recognise',[id('self'),String(member),String(member),1],false)
 await call(reviewer,'recognise',award(0,101),false)
 await call(reviewer,'recognise',award(0))
 await call(reviewer,'recognise',award(0),false)
 for(let i=1;i<100;i++)await call(reviewer,'recognise',award(i))
 await call(reviewer,'recognise',award(101,1),false)
 assert.equal(await call(member,'points',[String(member)]),10000n)
 assert.equal(await call(member,'total',[]),10000n)
 assert.equal(iface.hasFunction('transfer'),false)
 console.log('Local simulation only, chain 31337, temporary address',String(to))
 console.log('Chain restrictions, reviewer, self-award, duplicate, award limit and total cap passed')
}
check().catch(e=>{console.error(e);process.exitCode=1})

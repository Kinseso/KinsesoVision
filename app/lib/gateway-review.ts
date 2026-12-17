import {checkConnection,gatewayKeys,readCollections,rehearsal,type Method,type Trial} from "./gateway-sandbox.ts"
import {monthlyPence} from "./subscription-summary.ts"
import type {Collections} from "./test-collections.ts"

export type Tier=keyof typeof monthlyPence
export type Rehearsal={slot:string;ref:string;state:Trial}
export type Check={method:Method;tier:Tier;pence:number;stage:"missing"|"unavailable"|"new"|"incomplete"|"review"|"checked";counts?:Collections}
const methods:Method[]=["paypal","gocardless"]
const tiers=Object.keys(monthlyPence) as Tier[]
export function reviewSlots(owner:string){
 if(!/^[a-f0-9]{32}$/.test(owner))throw Error("Invalid account")
 return methods.flatMap(m=>tiers.map(t=>owner+"-"+m+"-"+t))
}

// Read-only overview. Never call runTrial or make a financial decision from counts.
export async function gatewayReview(env:Record<string,string|undefined>,owner:string,rows:Rehearsal[],send=fetch){
 if(!rehearsal(env))throw Error("Preview required")
 const permitted=new Set(reviewSlots(owner)),ready=gatewayKeys(env)
 const own=new Map<string,Rehearsal>()
 for(const row of rows){
  if(!permitted.has(row.slot))continue
  if(own.has(row.slot))throw Error("Duplicate plan")
  own.set(row.slot,row)
 }
 const results=await Promise.all(methods.map(async method=>{
  const connected=ready[method]&&await checkConnection(env,method,send).then(()=>true,()=>false)
  return Promise.all(tiers.map(async (tier):Promise<Check>=>{
   const info={method,tier,pence:monthlyPence[tier]}
   if(!ready[method])return {...info,stage:"missing"}
   if(!connected)return {...info,stage:"unavailable"}
   const row=own.get(owner+"-"+method+"-"+tier)
   if(!row)return {...info,stage:"new"}
   if(!row.state?.subscription)return {...info,stage:"incomplete"}
   try{
    const counts=await readCollections(env,method,tier,row.ref,row.state,send)
    return {...info,stage:"checked",counts}
   }catch{return {...info,stage:"review"}}
  }))
 }))
 return {checked:new Date().toISOString(),checks:results.flat()}
}

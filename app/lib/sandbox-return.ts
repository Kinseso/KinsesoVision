import {monthlyPence} from "./subscription-summary.ts"
import type {Method} from "./gateway-sandbox.ts"

type Tier=keyof typeof monthlyPence
type Params=Record<string,string|string[]|undefined>
export type SandboxReturn={method:Method;tier:Tier;step:"return"|"exit"}

// A session cookie belongs to the exact preview host used at sign-in. Only
// Vercel's own configured addresses are valid return destinations.
export function previewOrigin(env:Record<string,string|undefined>,requestOrigin:string){
 const valid=(host:string|undefined)=>host&&/^[a-z0-9-]+\.vercel\.app$/.test(host)
 if(valid(env.VERCEL_BRANCH_URL)&&requestOrigin==="https://"+env.VERCEL_BRANCH_URL)return requestOrigin
 return valid(env.VERCEL_URL)?"https://"+env.VERCEL_URL:null
}

export function sandboxLanding(origin:string,method:Method,tier:Tier,step:SandboxReturn["step"]){
 const params=new URLSearchParams({sandboxProvider:method,sandboxPlan:tier,sandboxStep:step})
 return origin+"/payments?"+params+"#sandbox"
}

// These untrusted hints restore UI selections only. Never treat a return
// URL as proof of a mandate, charge, subscription, or entitlement.
export function sandboxSelection(params:Params):SandboxReturn|null{
 const {sandboxProvider:method,sandboxPlan:tier,sandboxStep:step}=params
 if((method!=="gocardless"&&method!=="paypal")||typeof tier!=="string"||
   !Object.hasOwn(monthlyPence,tier)||(step!=="return"&&step!=="exit"))return null
 return {method,tier:tier as Tier,step}
}

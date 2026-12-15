import type {Settings} from "./business-settings"

type Environment=Record<string,string|undefined>
type Read=(path:string)=>Promise<any>

// Bind independent release sign-off to the deployed code and tested configuration.
// The runtime release hold is checked separately, including on every checkout.
export async function eligible(env:Environment,revision:number,settings:Settings,read:Read){
 const sha=env.VERCEL_GIT_COMMIT_SHA
 const expected=env.STRIPE_APPROVED_ACCOUNT
 if(!sha||!/^[a-f0-9]{40}$/.test(sha)||!expected||!/^acct_[A-Za-z0-9]+$/.test(expected)||
  env.VERCEL_ENV!=="production"||env.VERCEL_GIT_COMMIT_REF!=="main"||
  env.KINSESO_BILLING_MODE!=="live"||env.KINSESO_RESOURCE_COSTS_APPROVED!=="true"||
  env.KINSESO_SUBSCRIPTION_APPROVAL!==expected+":"+sha+":"+revision||
  !Number.isSafeInteger(revision)||revision<1||!settings.checkout||settings.maintenance)return false
 try{
  const a=await read("account")
  const r=a?.requirements
  return a?.id===expected&&a.charges_enabled===true&&a.payouts_enabled===true&&a.details_submitted===true&&
   a.capabilities?.card_payments==="active"&&r?.disabled_reason===null&&
   ["currently_due","past_due","pending_verification","errors"].every(k=>Array.isArray(r[k])&&r[k].length===0)
 }catch{return false}
}

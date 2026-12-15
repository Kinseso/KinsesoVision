import {liveCheckoutAllowed} from "../payments/config"
import {eligible} from "./commercial"
import type {Settings} from "./business-settings"
import {resourcesEnabled} from "./entitlements"
const sandbox={essential:"price_1UmXIfJQmRqVm2CuQOaTNboP",professional:"price_1UmXIhJQmRqVm2CuiAbbVRKX",premium:"price_1UmXIjJQmRqVm2CuwlA9hAvL"}
const live={essential:"price_1UmWrCJQmRqVm2CuLlg6zKF1",professional:"price_1UmWroJQmRqVm2CuqifRv3QE",premium:"price_1UmWsFJQmRqVm2CuxadalpY6"}
export function stripeConfig(){
 const mode=process.env.KINSESO_BILLING_MODE
 const isLive=mode==="live"
 if(isLive&&process.env.VERCEL_ENV!=="production")throw Error("Live billing outside production")
 if(!isLive&&process.env.VERCEL_ENV==="production")throw Error("Test billing outside preview")
 const key=isLive?process.env.STRIPE_LIVE_SECRET_KEY:process.env.STRIPE_TEST_SECRET_KEY
 if((mode!=="live"&&mode!=="test")||!key||!(isLive?/^(sk|rk)_live_/:/^(sk|rk)_test_/).test(key))throw Error("Billing disabled")
 return {key,isLive,prices:isLive?live:sandbox,secret:isLive?process.env.STRIPE_LIVE_WEBHOOK_SECRET:process.env.STRIPE_TEST_WEBHOOK_SECRET}
}
export async function stripeRequest(path:string,body?:URLSearchParams,idempotency?:string){
 const {key}=stripeConfig()
 const headers:Record<string,string>={Authorization:"Bearer "+key,"Stripe-Version":"2025-02-24.acacia"}
 if(body)headers["Content-Type"]="application/x-www-form-urlencoded"
 if(idempotency)headers["Idempotency-Key"]=idempotency
 const response=await fetch("https://api.stripe.com/v1/"+path,{method:body?"POST":"GET",headers,body,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6500)})
 if(!response.ok)throw Error("Stripe request failed")
 return response.json()
}

// Configuring webhook verification alone must never open checkout.
export function checkoutConfig(){
 try{
  const cfg=stripeConfig()
  const origin=process.env.KINSESO_BILLING_ORIGIN
  if(!cfg.secret||!origin||new URL(origin).origin!==origin)return null
  if(cfg.isLive){
   if(!liveCheckoutAllowed()||!resourcesEnabled()||process.env.VERCEL_GIT_COMMIT_REF!=="main"||origin!=="https://www.kinsesogroups.co.uk"||
      process.env.KINSESO_LIVE_CHECKOUT!=="true"||process.env.KINSESO_BILLING_SANDBOX==="true")return null
  }else if(process.env.KINSESO_BILLING_SANDBOX!=="true"||
     (process.env.VERCEL && (process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="trustcloud-development"||!origin.startsWith("https://"))))return null
  return {isLive:cfg.isLive,prices:cfg.prices,origin}
 }catch{return null}
}

export async function approvedForCheckout(revision:number,settings:Settings){
 return settings.approvedRevision===revision&&checkoutConfig()?.isLive===true&&
  await eligible(process.env,revision,settings,stripeRequest)
}

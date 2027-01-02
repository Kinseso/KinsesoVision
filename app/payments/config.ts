// Release hold. Keep independent of credentials, portal access and webhook processing.
// Remove only in a reviewed release after Stripe restores payouts and readiness is verified.
export function liveCheckoutAllowed():boolean{return false}

// Separate release hold for live catalog writes; an admin config save is not approval
// to create a Stripe Price, even after checkout readiness is separately reviewed.
export function livePriceChangesAllowed():boolean{return false}

export function hosted(e:Record<string,string|undefined>){
 const enabled=e.VERCEL_ENV==="production"&&e.VERCEL_GIT_COMMIT_REF==="main"&&e.KINSESO_HOSTED_PAYMENTS==="enabled"
 const link=e.STRIPE_PAYMENT_LINK||"",portal=e.STRIPE_PORTAL_LINK||"",name=e.STRIPE_PRODUCT_LABEL?.trim()
 return {
  checkout:enabled&&name&&name.length<=100&&/^https:\/\/buy\.stripe\.com\/[a-zA-Z0-9]{10,}$/.test(link)?{link,name}:null,
  portal:enabled&&/^https:\/\/billing\.stripe\.com\/p\/login\/[a-zA-Z0-9]{10,}$/.test(portal)?portal:null
 }
}

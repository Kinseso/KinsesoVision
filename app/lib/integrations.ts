// Only return fixed labels and local destinations. Never return configuration strings.
export function integrationChecks(env:Record<string,string|undefined>){
 const has=(key:string)=>!!env[key]?.trim()
 const preview=env.VERCEL_ENV==="preview"&&env.VERCEL_GIT_COMMIT_REF==="trustcloud-development"
 const live=env.VERCEL_ENV==="production"&&env.VERCEL_GIT_COMMIT_REF==="main"
 const relay=has("TURN_KEY_ID")&&has("TURN_API_TOKEN")
 const care=preview&&env.CARE_QUOTES_MODE==="sandbox"&&has("CARE_AGENCIES_JSON")&&/^[a-f0-9]{64}$/.test(env.CARE_DATA_KEY??"")
 const stripe=live?env.KINSESO_BILLING_MODE==="live"&&/^(sk|rk)_live_/.test(env.STRIPE_LIVE_SECRET_KEY??"")&&has("STRIPE_LIVE_WEBHOOK_SECRET"):
  preview&&env.KINSESO_BILLING_MODE==="test"&&/^(sk|rk)_test_/.test(env.STRIPE_TEST_SECRET_KEY??"")&&has("STRIPE_TEST_WEBHOOK_SECRET")
 return [
  ["Calls and broadcasts",relay?"Relay settings present":"Direct connections only","Test a private call across separate networks. Check audio, video and guest removal.","/trust/creators?view=live"],
  ["Recording and recovery","Browser queue","Test a disconnected recording, its local checksum and the verified upload after reconnecting.","/trust/app/live"],
  ["Agency quotes",care?"Sandbox settings present":"Private file exchange only","Use two fictional quotes. Check agency isolation and withdrawal before onboarding providers.","/health"],
  ["ArrivalID","Synthetic data only","Review the example fields with a contracted partner. No identity or travel decisions.","/arrival-partners"],
  ["Insurance","Manual comparisons only","Verify a worksheet against insurer documents. No quote engine or policy binding.","/insurance"],
  ["Stripe subscriptions",stripe?live?"Live settings present":"Test settings present":"Configuration incomplete or outside scope","Verify webhook delivery, access and account restrictions separately. This check does not enable checkout.","/pricing"],
  ["AI Creative Pilot",has("OPENAI_API_KEY")?"OpenAI credential present":"OpenAI credential missing","Check model access, budgets and usage reconciliation before enabling chargeable requests.","/studio/local"]
 ] as const
}

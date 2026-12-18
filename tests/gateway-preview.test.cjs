const {test} = require("node:test")
const assert = require("node:assert/strict")
const env = {
  VERCEL: "1", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "trustcloud-development",
  KINSESO_BILLING_MODE: "test", GOCARDLESS_SANDBOX_TOKEN: "sandbox_fixture_only",
}

test("preview provider reads are disabled outside the designated test deployment", async () => {
  const {previewChecks} = await import("../scripts/check-sandbox-connections.mjs")
  let calls = 0
  for (const patch of [{VERCEL: ""}, {VERCEL_ENV: "production"}, {VERCEL_GIT_COMMIT_REF: "main"}, {KINSESO_BILLING_MODE: "live"}]) {
    assert.deepEqual(await previewChecks({...env,...patch}, () => {calls++}), [])
  }
  const unavailable = await previewChecks({...env,GOCARDLESS_SANDBOX_TOKEN:"live_fixture_only"}, () => {calls++})
  assert.equal(calls,0)
  assert.ok(unavailable.every(line => line.endsWith("missing or invalid configuration")))
})

test("preview checks make one read with GoCardless only and redact both results and errors", async () => {
  const {previewChecks} = await import("../scripts/check-sandbox-connections.mjs")
  const calls = []
  const report = await previewChecks(env, async (url,opts) => {
    calls.push([url,opts.method,opts.redirect])
    return Response.json({creditors:[{id:"private creditor"}]})
  })
  assert.deepEqual(calls,[["https://api-sandbox.gocardless.com/creditors?limit=1","GET","error"]])
  assert.deepEqual(report,["Payment sandbox · gocardless · authenticated read passed",
    "Payment sandbox · paypal · missing or invalid configuration"])
  const failure = await previewChecks(env, async () => {throw Error(env.GOCARDLESS_SANDBOX_TOKEN)})
  assert.equal(failure[0],"Payment sandbox · gocardless · could not verify access")
})

test("PayPal test authentication and plan lookup are independent of a failed bank connection", async () => {
  const {previewChecks} = await import("../scripts/check-sandbox-connections.mjs")
  const config = {...env, PAYPAL_SANDBOX_CLIENT_ID:"fixture-client-id",PAYPAL_SANDBOX_CLIENT_SECRET:"fixture-secret-123"}
  const calls = []
  const report = await previewChecks(config,async (url,opts) => {
    calls.push([url,opts.method])
    if(url.includes("gocardless")) return new Response(null,{status:401})
    if(url.endsWith("/token")) return Response.json({token_type:"Bearer",access_token:"fictional"})
    return Response.json({plans:[]})
  })
  // The two providers authenticate independently.
  assert.deepEqual(calls.toSorted(),[
    ["https://api-sandbox.gocardless.com/creditors?limit=1","GET"],
    ["https://api-m.sandbox.paypal.com/v1/oauth2/token","POST"],
    ["https://api-m.sandbox.paypal.com/v1/billing/plans?page_size=1","GET"]
  ].toSorted())
  assert.deepEqual(report,["Payment sandbox · gocardless · could not verify access",
    "Payment sandbox · paypal · authenticated read passed"])
})

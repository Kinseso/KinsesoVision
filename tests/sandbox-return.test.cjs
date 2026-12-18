const {test}=require("node:test")
const assert=require("node:assert/strict")
const {previewOrigin,sandboxLanding,sandboxSelection}=require("../app/lib/sandbox-return.ts")
const env={VERCEL_URL:"build.vercel.app",VERCEL_BRANCH_URL:"branch.vercel.app"}

test("Return to the signed-in branch host only when Vercel confirms its exact address",()=>{
 const original="https://build.vercel.app"
 assert.equal(previewOrigin(env,"https://branch.vercel.app"),"https://branch.vercel.app")
 for(const candidate of [original,"http://branch.vercel.app","https://branch.vercel.app.invalid","https://unrelated.vercel.app","https://example.com"])
   assert.equal(previewOrigin(env,candidate),original)
 assert.equal(previewOrigin({VERCEL_URL:"site.vercel.app@other.test"},"https://other.test"),null)
 assert.equal(previewOrigin({VERCEL_BRANCH_URL:"other.test"},"https://other.test"),null)
})
test("Checkout and exit restore each test choice and discard payment claims",()=>{
 for(const method of ["paypal","gocardless"])for(const tier of ["essential","professional","premium"])for(const step of ["return","exit"]){
  const u=new URL(sandboxLanding("https://build.vercel.app",method,tier,step))
  assert.equal(u.pathname,"/payments")
  assert.equal(u.hash,"#sandbox")
  const params={...Object.fromEntries(u.searchParams),paid:"true",subscription:"untrusted"}
  assert.deepEqual(sandboxSelection(params),{method,tier,step})
  for(const key of ["sandboxPlan","sandboxProvider","sandboxStep"]){
   for(const v of [undefined,"constructor","__proto__","active",[params[key],params[key]]])
    assert.equal(sandboxSelection({...params,[key]:v}),null)
  }
 }
})

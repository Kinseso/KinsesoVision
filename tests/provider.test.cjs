const {test}=require("node:test");
const assert=require("node:assert/strict");
const ts=require("typescript"), React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
const fs=require("node:fs");
function load(file,mocks){
  const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  const exports={};
  new Function("exports","require",code)(exports,key=>mocks[key]??require(key));
  return exports;
}
test("Hosted payments require production opt-in and strict Stripe destinations",()=>{
 const {hosted}=load("app/payments/config.ts",{})
 const e={VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",KINSESO_HOSTED_PAYMENTS:"enabled",STRIPE_PAYMENT_LINK:"https://buy.stripe.com/abc123456789",STRIPE_PRODUCT_LABEL:"Service",STRIPE_PORTAL_LINK:"https://billing.stripe.com/p/login/abcdefghijk"}
 assert.equal(hosted(e).checkout.link,e.STRIPE_PAYMENT_LINK)
 assert.equal(hosted(e).portal,e.STRIPE_PORTAL_LINK)
 for(const patch of [{VERCEL_ENV:"preview"},{VERCEL_GIT_COMMIT_REF:"dev"},{KINSESO_HOSTED_PAYMENTS:""}])assert.deepEqual(hosted({...e,...patch}),{checkout:null,portal:null})
 for(const url of ["https://buy.stripe.com.evil.org/abcdefghijk","https://buy.stripe.com/test_abcdefghijk","javascript:foo"])assert.equal(hosted({...e,STRIPE_PAYMENT_LINK:url}).checkout,null)
})
test("Payout hold blocks hosted checkout while retaining receipt validation and portal access",()=>{
 const config=load("app/payments/config.ts",{})
 const {billing}=load("app/payments/receipts.ts",{"./config":config})
 const e={VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",KINSESO_HOSTED_PAYMENTS:"enabled",KINSESO_LIVE_CHECKOUT:"true",STRIPE_PRODUCT_LABEL:"Example",STRIPE_PAYMENT_LINK:"https://buy.stripe.com/abc123456789",STRIPE_PORTAL_LINK:"https://billing.stripe.com/p/login/abcdefghijk",STRIPE_PAYMENT_LINK_ID:"plink_example",STRIPE_RECEIPT_SECRET:"whsec_"+"x".repeat(25)}
 assert.equal(config.liveCheckoutAllowed(),false)
 assert.deepEqual(billing(e),{checkout:null,portal:e.STRIPE_PORTAL_LINK,receiptsConfigured:true})
 assert.equal(billing({...e,STRIPE_RECEIPT_SECRET:""}).receiptsConfigured,false)
})
test("Kraken snapshots reject guests, stale quotes and crossed markets",async t=>{
 let signed=false,age=0,ask="3"
 const {GET}=load("app/api/v1/quotes/route.ts",{"next-auth":{getServerSession:async()=>signed?{user:{}}:null},"@/app/lib/auth":{}})
 t.mock.method(global,"fetch",async()=>Response.json({error:[],result:{XXBTZGBP:{a:[ask],b:["2"]},XETHZGBP:{a:["2"],b:["1"]}}},{headers:{date:new Date(Date.now()-age).toUTCString()}}))
 assert.equal((await GET()).status,401)
 signed=true
 assert.equal((await (await GET()).json()).quotes[0].bid,2)
 age=120000
 assert.equal((await GET()).status,503)
 age=0;ask="1"
 assert.equal((await GET()).status,503)
})

test("Coinbase snapshots require authentication, recent timestamps and positive prices",async t=>{
 let signed=false,age=0,eth=0.0004
 const {GET}=load("app/api/v1/markets/route.ts",{"next-auth":{getServerSession:async()=>signed?{user:{}}:null},"@/app/lib/auth":{}})
 t.mock.method(global,"fetch",async()=>Response.json({data:{currency:"GBP",rates:{BTC:0.00001,ETH:eth,SOL:1,XRP:1,ADA:1,DOGE:1}}},{headers:{date:new Date(Date.now()-age).toUTCString()}}))
 assert.equal((await GET()).status,401)
 signed=true
 assert.equal((await (await GET()).json()).prices.ETH,2500)
 age=150000
 assert.equal((await GET()).status,503)
 age=0;eth=0
 assert.equal((await GET()).status,503)
})
test("Webhook rejects ambiguous timestamp and malformed signatures while allowing signing key rotation",()=>{
 const {validStripeSignature}=require("../app/lib/stripe-signature.ts")
 const now=1800000000,body='{"sample":1}',secret="fixture"
 const sig=require("node:crypto").createHmac("sha256",secret).update(now+"."+body).digest("hex")
 const header="t="+now+",v1="+sig
 assert.ok(validStripeSignature(body,header+",v1="+"0".repeat(64),secret,now*1000))
 for(const invalid of [header+",t="+now,header+"=extra","t="+now+"=extra,v1="+sig])assert.equal(validStripeSignature(body,invalid,secret,now*1000),false)
 assert.equal(validStripeSignature(body,header,secret,(now+301)*1000),false)
 assert.equal(validStripeSignature(body+" ",header,secret,now*1000),false)
})

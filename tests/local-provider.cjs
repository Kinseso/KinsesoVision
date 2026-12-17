// Test-only process preload. Never imported by the application.
const assert=require("node:assert/strict")
assert.match(process.env.DATABASE_URL,/^postgresql:\/\/qa@127\.0\.0\.1:55437\/qa_[a-f0-9]{24}$/)
assert.equal(process.env.OPENAI_API_KEY,"fixture-only")
assert.equal(process.env.VERCEL_ENV,"preview")
const original=globalThis.fetch
globalThis.fetch=async function(input,init){
 const url=new URL(input.url||input)
 if(["localhost","127.0.0.1"].includes(url.hostname))return original(input,init)
 if(process.env.QA_STRIPE_DIR&&url.origin==="https://api.stripe.com")
   return require("./local-stripe.cjs")(url.pathname,init)
 assert.equal(url.origin,"https://api.openai.com")
 if(url.pathname==="/v1/moderations")return Response.json({results:[{flagged:false}]})
 if(url.pathname==="/v1/responses"){
  const body=JSON.parse(init.body)
  const text=body.instructions.includes("only valid JSON")?
   JSON.stringify({ratio:"16:9",post:"QA mock copy",scenes:[{title:"Mock campaign",visual:"Private sample",narration:"Preview",caption:"Preview",duration:3}]}):
   "Try opening with a close-up."
  return Response.json({output:[{type:"message",content:[{type:"output_text",text}]}]})
 }
 if(url.pathname==="/v1/images/generations")return Response.json({data:[{b64_json:"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="}]})
 throw Error("Network disabled in isolated browser fixture")
}

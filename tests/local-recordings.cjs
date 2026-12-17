const assert=require("node:assert/strict")
assert.match(process.env.DATABASE_URL,/^postgresql:\/\/qa@127\.0\.0\.1:55437\/qa_[a-f0-9]{24}$/)
assert.equal(process.env.VERCEL_ENV,"development")
const original=globalThis.fetch
globalThis.fetch=async(input,init)=>{
 const {hostname}=new URL(input.url||input)
 if(["localhost","127.0.0.1"].includes(hostname))return original(input,init)
 throw Error("External provider disabled in local tests")
}

const test=require("node:test"),assert=require("node:assert/strict")
const fs=require("node:fs"),crypto=require("node:crypto")
const dir="public/founder-records/"
const c=require("../public/founder-records/catalogue.json")
test("Founder catalogue contains only the approved four public certificates and twelve photo references",()=>{
 const files=["kennedy-phd.pdf","health-social-care-level-5.pdf","health-social-care-management-level-7.png","infection-prevention.pdf"]
 assert.deepEqual(c.certificates.map(x=>x.file),files)
 assert.deepEqual(fs.readdirSync(dir).sort(),[...files,"catalogue.json","Kingsley-Agbeso-certificates.zip"].sort())
 assert.equal(new Set(c.photoIndex.map(x=>x.reference)).size,12)
 for(const row of c.certificates){
  const b=fs.readFileSync(dir+row.file)
  assert.equal(b.length,row.bytes)
  assert.equal(crypto.createHash("sha256").update(b).digest("hex"),row.sha256)
 }
})
test("Published ZIP matches the reviewed bundle byte for byte",()=>{
 const data=fs.readFileSync(dir+"Kingsley-Agbeso-certificates.zip")
 assert.equal(crypto.createHash("sha256").update(data).digest("hex"),"5a43902d28965bf59a37fa0d7ebd375e9aca26bcf57a5c11cba4e9fb01cd535c")
})

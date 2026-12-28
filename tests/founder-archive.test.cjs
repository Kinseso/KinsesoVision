const test=require("node:test"),assert=require("node:assert/strict")
const fs=require("node:fs"),path=require("node:path")
const {createHash}=require("node:crypto")
const summary=require("../app/founder-archive/summary.json")
test("Founder summary includes descriptive fields only",()=>{
 assert.deepEqual(Object.keys(summary).sort(),["certificates","holder","photoIndex","photoStatus"])
 assert.equal(summary.certificates.length,4)
 assert.equal(new Set(summary.photoIndex.map(x=>x.reference)).size,12)
 for(const item of summary.certificates)assert.deepEqual(Object.keys(item).sort(),["date","description","issuer","title"])
 for(const item of summary.photoIndex)assert.deepEqual(Object.keys(item).sort(),["date","description","recognition","reference"])
 assert.doesNotMatch(JSON.stringify(summary),/data:|https?:|\.pdf|\.zip|\.png|\.jpe?g|[a-f0-9]{64}/i)
})
test("Retired archive and copies of the originals stay out of public assets",()=>{
 assert.equal(fs.existsSync("public/founder-records"),false)
 const blocked=new Set(["kennedy-phd.pdf","health-social-care-level-5.pdf","health-social-care-management-level-7.png","infection-prevention.pdf","kingsley-agbeso-certificates.zip"])
 // Match copies even if an asset is moved or renamed.
 const retired=new Map([
  [1440143,"5a43902d28965bf59a37fa0d7ebd375e9aca26bcf57a5c11cba4e9fb01cd535c"],
  [3781,"f3e586316aa6b91be63ea6ffec98175dcf129e6a08e4a4b4751ebe4f2f855c2c"],
  [271816,"0d5e3a4e0ab3ea8ff6223ce169c89067d69b8ef3b83cc37238684b31bd718ba6"],
  [208010,"07707ef34f18d6e101472ed6d6730a4f1d7225e21f6aeff262f1432962585b25"],
  [303355,"faf9e5488f1b7583641a173ff0f9ded10b4111a428091d4afcbd3a4aaf6c48c4"],
  [814623,"c84f1c2f6223143db299ba4f22642e506bc22454a03219757cd7ad6795814af7"],
 ])
 for(const name of fs.readdirSync("public",{recursive:true})){
  assert.ok(!blocked.has(path.basename(name).toLowerCase()))
  const file=path.join("public",name),st=fs.statSync(file)
  if(st.isFile()&&retired.has(st.size)){
   assert.notEqual(createHash("sha256").update(fs.readFileSync(file)).digest("hex"),retired.get(st.size))
  }
 }
 assert.doesNotMatch(fs.readFileSync("app/founder-archive/page.tsx","utf8"),/founder-records|\bdownload\b/)
})

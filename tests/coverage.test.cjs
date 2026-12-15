const {test}=require("node:test")
const assert=require("node:assert/strict")
const coverage=require("../trust/app/coverage.json")
test("Founder press links are unique HTTPS sources with no trackers or unrelated redirect",()=>{
 const seen=new Set()
 for(const [name,date,headline,href] of coverage){
  const u=new URL(href)
  assert.ok(name && date && headline)
  assert.equal(u.protocol,"https:")
  assert.equal(u.username+u.password+u.search+u.hash,"")
  assert.equal(seen.has(u.href),false)
  seen.add(u.href)
  assert.doesNotMatch(u.pathname,/1699954-/)
  assert.notEqual(u.hostname,"pmnewsnigeria.com")
 }
})

const test=require("node:test")
const assert=require("node:assert/strict")
const fs=require("node:fs")
const {defaults,sanitize,displayLocale,formatExample,translated,currencies,regions,languages}=require("../app/lib/display-preferences.ts")
test("untrusted display preferences cannot add entitlements or introduce arbitrary locale data",()=>{
 assert.deepEqual(sanitize({language:"__proto__",region:"ZZ",currency:"BTC",admin:true}),defaults)
 assert.deepEqual(sanitize(null),defaults)
 assert.deepEqual(sanitize({language:"fr",region:"CA",currency:"CAD",countryOfNationality:"anything",paid:true}),{language:"fr",region:"CA",currency:"CAD"})
})
test("country, language and display currency are independently selectable; formatting is never currency conversion",()=>{
 for(const language of Object.keys(languages))for(const region of regions)for(const currency of currencies){
  const actual=sanitize({language,region,currency})
  assert.deepEqual(actual,{language,region,currency})
  const example=formatExample(actual)
  const parts=new Intl.NumberFormat(displayLocale(actual),{style:"currency",currency,currencyDisplay:"code"}).formatToParts(1234.56)
  assert.equal(example.number,parts.map(p=>p.value).join(""))
  assert.ok(example.number.includes(currency))
  assert.ok(example.date)
 }
})
test("all 56 directory links retain original routes and non-English menu labels",()=>{
 const dir=fs.readFileSync("app/Directory.tsx","utf8")
 const rows=[...dir.matchAll(/\["([^"\n]+)","(\/[^"\n]+)"\]/g)].slice(0,56)
 assert.equal(rows.length,56)
 for(const [,label,path] of rows){
  assert.equal(translated("en",label,path),label)
  for(const language of ["nl","sv","fr","es"])assert.ok(translated(language,label,path).trim())
 }
 assert.equal(translated("fr","Unknown","/unlisted"),"Unknown")
 assert.equal(translated("fr","Marketplace","/marketplace"),"Place de marché")
 assert.equal(translated("sv","All apps"),"Alla appar")
})
test("preference changes have no connection to payment, session or API authorization code",()=>{
 const helper=fs.readFileSync("app/lib/display-preferences.ts","utf8")
 const component=fs.readFileSync("app/GlobalDisplay.tsx","utf8")
 assert.doesNotMatch(helper+component,/fetch\(|navigator\.geolocation|api\/billing|stripe\.com|useSession\(/)
 assert.match(fs.readFileSync("app/payments/config.ts","utf8"),/liveCheckoutAllowed\(\):boolean\{return false\}/)
})

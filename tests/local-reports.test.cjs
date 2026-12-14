const {test}=require("node:test")
const assert=require("node:assert/strict")
const {parseCSV,aggregate,exportCSV}=require("../app/analytics/csv.ts")
const {providerReadiness}=require("../app/lib/provider-readiness.ts")
test("CSV preserves quoted names and decimal totals and excludes invalid cells",()=>{
 const {columns,data}=parseCSV('\ufeffName,Amount\r\n"North, UK",1.10\r\n"North, UK",2.20\r\n"Remote\nstore",-1.20\r\nUnknown,N/A')
 assert.deepEqual(columns,["Name","Amount"])
 const report=aggregate(data,0,1)
 assert.deepEqual([report.sum,report.invalid,report.n],[210,1,3])
 assert.equal(report.groups[0].value,330)
 assert.ok(exportCSV(report).includes('"North, UK",2,3.30'))
})
test("CSV rejects malformed fields and neutralises spreadsheet formulas",()=>{
 for(const file of ['X,X\na,1','x,y\n"a,1','x,y\na,2,3','a,b\n"oops"x,1','a,b\n'+('x'.repeat(4001))+',2'])assert.throws(()=>parseCSV(file))
 for(const ch of ["=","-","+","@"]){
  const report=aggregate([[ch+"cmd","2.03"]],0,1)
  assert.ok(exportCSV(report).includes('"\''+ch+'cmd"'))
 }
})
test("admin readiness never serialises a credential or attests account verification",()=>{
 const fixture="test-string-never-display"
 const rows=providerReadiness({OPENAI_API_KEY:fixture,GOOGLE_API_KEY:fixture,ELEVENLABS_API_KEY:fixture})
 assert.ok(!JSON.stringify(rows).includes(fixture))
 assert.match(rows[0][1],/pending/)
 assert.equal(rows[3][1],"Missing")
 assert.equal(rows[4][1],"Deferred")
})

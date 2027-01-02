const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript"),React=require("react")
const {renderToStaticMarkup}=require("react-dom/server")
const h=require("../app/lib/international-cover.ts"),{csv}=require("../app/lib/planning.ts")
const today="2027-01-02"
const a={...h.emptyQuote(),country:"GB",currency:"GBP",start:"2027-02-01",end:"2028-02-01",mode:"full",premium:"100.05",fee:"0.05",source:"Written quote",expiry:"2027-01-31"}
test("exact integer minor units and explicit zero, fees, instalments, precision and no conversion",()=>{
 assert.equal(h.minor("0","GBP"),0);assert.equal(h.minor("0.00","GBP"),0)
 assert.equal(h.minor("12.34","GBP"),1234);assert.equal(h.minor("100","JPY"),100)
 assert.equal(h.minor("100.1","JPY"),null);assert.equal(h.minor("1.234","KWD"),1234)
 assert.equal(h.money(1234,"KWD"),"KWD 1.234");assert.equal(h.money(0,"JPY"),"JPY 0")
 assert.equal(h.cost(a),10010)
 assert.equal(h.cost({...a,mode:"instalments",initial:"10.01",count:"3",each:"30.03",fee:"0.10"}),10020)
 assert.equal(h.cost({...a,premium:"0",fee:"0"}),0)
 for(const v of ["","1e2","-1","+1","1.234","1,200","Infinity","=1","00.000","9999999999"])assert.equal(h.minor(v,"GBP"),null,v)
 assert.equal(h.minor("123","BTC"),null);assert.equal(h.minor("123","__proto__"),null)
 for(const v of ["", "0", "61", "2.5","-1","1e2"])assert.equal(h.cost({...a,mode:"instalments",initial:"1",each:"1",fee:"0",count:v}),null)
 assert.equal(h.cost({...a,fee:""}),null)
})
test("only same complete jurisdiction, exact term, currency and source group compare",()=>{
 const b={...a,premium:"100.15"}
 assert.deepEqual(h.comparisons([a,b],today),[[{index:0,total:10010,difference:0},{index:1,total:10020,difference:10}]])
 for(const update of [{currency:"USD"},{country:"NL"},{start:"2027-01-31"},{end:"2028-02-02"},{expiry:"2026-12-31"},{expiry:""},{fee:""},{source:""},{source:"Practice example"},{country:""},{country:"constructor"},{end:"2027-02-30"}])
   assert.equal(h.comparisons([a,{...b,...update}],today).length,0,JSON.stringify(update))
 const us={...a,country:"US",currency:"USD",region:"NY"}
 assert.equal(h.comparisons([us,{...us,region:"CA"}],today).length,0)
 assert.equal(h.comparisons([{...us,region:""},{...us,region:""}],today).length,0)
 assert.equal(h.comparisons([us,{...us,premium:"0",fee:"0"}],today)[0][1].difference,0)
 assert.ok(h.priceIssues({...a,start:"2026-01-01",end:"2026-12-31"},today).some(x=>/ended/.test(x)))
})
test("unknown coverage is flagged separately; export exposes no arbitrary user fields/formulas",()=>{
 const q={...a,excess:"0",waiting:"0",benefits:Object.fromEntries(h.benefitNames("Car").map(name=>[name,{state:"included",limit:"amount",value:"5000"}])),documents:[...h.documentNames]}
 assert.deepEqual(h.coverageIssues(q,"Car"),[])
 assert.ok(h.coverageIssues({...q,excess:"",waiting:"",benefits:{},documents:[]},"Car").includes("Total excess per claim"))
 assert.ok(h.coverageIssues({...q,benefits:{...q.benefits,"Third-party liability":{state:"included",limit:"unknown",value:""}}},"Car").includes("Third-party liability limit"))
 const hostile={...a,country:"=cmd",currency:"=evil",premium:"=HYPERLINK()",region:"@x",source:"-evil",expiry:"=1",excess:"=cmd",waiting:"@sum",documents:["=bad"],benefits:{"Third-party liability":{state:"included",limit:"amount",value:"=bad"}}}
 const text=csv(h.csvRows([hostile,q],"Car",today))
 assert.doesNotMatch(text,/=cmd|=evil|=HYPERLINK|@x|-evil|@sum|=bad/)
 assert.match(text,/Manual planning only/);assert.match(text,/Not compared/);assert.match(text,/Coverage questions still to review/)
})
test("international worksheet renders accessible quote sections and explicit no purchase/currency promises; no provider calls/storage",()=>{
 const src=fs.readFileSync("app/InsuranceInternational.tsx","utf8")
 const result=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const exports={}
 new Function("exports","require",result)(exports,key=>key==="./lib/international-cover"?h:key.endsWith(".module.css")?{}:require(key))
 const markup=renderToStaticMarkup(React.createElement(exports.default,{kind:"Car",quotes:[a,h.emptyQuote(),h.emptyQuote()],update:()=>{}}))
 assert.match(markup,/International quote A/);assert.match(markup,/Policy issuing country or territory/);assert.match(markup,/Policy currency/);assert.match(markup,/No provider is connected/);assert.match(markup,/Prices are not annualised or converted/)
 assert.doesNotMatch(markup,/Buy now|Get live quote|Best policy/)
 assert.doesNotMatch(src,/fetch\(|localStorage|sessionStorage|navigator\.geolocation|XMLHttpRequest/)
})

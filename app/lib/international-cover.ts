// Local arithmetic only. Never derive coverage, currency, jurisdiction or eligibility
// from a profile, browser location, preferred display currency, or another quote.
export const currencyUnits:Record<string,number>={
 GBP:2,EUR:2,USD:2,NGN:2,CAD:2,AUD:2,NZD:2,SEK:2,NOK:2,DKK:2,CHF:2,PLN:2,CZK:2,HUF:2,
 JPY:0,KRW:0,ISK:0,VND:0,KWD:3,BHD:3,OMR:3,JOD:3,TND:3,IQD:3,LYD:3,
 INR:2,PKR:2,BDT:2,AED:2,SAR:2,QAR:2,ZAR:2,KES:2,GHS:2,BRL:2,MXN:2,
 CNY:2,HKD:2,SGD:2,THB:2,IDR:2,MYR:2,PHP:2
}
export const currencies=Object.keys(currencyUnits).sort()
// ISO 3166-1 alpha-2 geographic labels, not a statement of operating permissions.
export const countries=("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW").split(" ")
export const regions:Record<string,string[]>={
 US:("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY").split(" "),
 CA:("AB BC MB NB NL NS NT NU ON PE QC SK YT").split(" "),
 AU:("ACT NSW NT QLD SA TAS VIC WA").split(" ")
}
export const regionOptions=(country:string)=>Object.hasOwn(regions,country)?regions[country]:[]
export const benefitNames=(kind:string)=>Object.hasOwn(benefits,kind)?benefits[kind]:[]
export function countryName(code:string){
 try{return new Intl.DisplayNames(["en"],{type:"region",fallback:"none"}).of(code)||code}catch{return code}
}
export const benefits:Record<string,readonly string[]>={
 Car:["Third-party liability","Own vehicle damage","Theft and fire","Courtesy car and glass"],
 Van:["Third-party liability","Own van damage","Business use and deliveries","Tools and replacement van"],
 Home:["Buildings","Contents","Accidental damage","Alternative accommodation"],
 Landlord:["Buildings","Landlord liability","Loss of rent","Unoccupied property"],
 Business:["Public liability","Employers’ liability","Tools and stock","Business interruption"],
 Travel:["Cancellation","Baggage","Emergency medical cover (no personal details)","Trip and geographic restrictions"],
 Fleet:["Third-party liability","Own vehicle damage","Vehicle and driver usage","Replacement vehicles"]
}
export const sourceNames=["Written quote","Policy schedule","Indicative estimate","Practice example"] as const
export type Source=(typeof sourceNames)[number]|""
export const documentNames=["Written total and payment schedule","Policy wording and summary","Coverage limits and main exclusions","Excess, waiting period and claims terms","Authorised provider and local regulator checked"] as const
export type Benefit={state:"unknown"|"included"|"excluded";limit:"unknown"|"amount"|"no-limit"|"not-applicable";value:string}
export type InternationalQuote={
 country:string;region:string;currency:string;start:string;end:string;mode:"full"|"instalments";
 premium:string;initial:string;count:string;each:string;fee:string;source:Source;expiry:string;
 excess:string;waiting:string;benefits:Record<string,Benefit>;documents:string[]
}
export function emptyQuote():InternationalQuote{
 return {country:"",region:"",currency:"",start:"",end:"",mode:"full",premium:"",initial:"",count:"",each:"",fee:"",source:"",expiry:"",excess:"",waiting:"",benefits:{},documents:[]}
}
export const blankBenefit:Benefit={state:"unknown",limit:"unknown",value:""}
// All sums use integer minor units. No exchange rates, extrapolation or annualisation.
export function minor(raw:string,currency:string){
 if(!Object.hasOwn(currencyUnits,currency))return null
 const digits=currencyUnits[currency]
 const pattern=digits===0?/^\d{1,9}$/:new RegExp("^\\d{1,9}(?:\\.\\d{1,"+digits+"})?$")
 if(!pattern.test(raw))return null
 const [whole,fraction=""]=raw.split(".")
 const n=Number(whole)*10**digits+Number(fraction.padEnd(digits,"0"))
 return Number.isSafeInteger(n)?n:null
}
export function money(n:number,currency:string){
 if(!Object.hasOwn(currencyUnits,currency)||!Number.isSafeInteger(n)||n<0)return ""
 const digits=currencyUnits[currency],scale=10**digits
 return currency+" "+Math.floor(n/scale)+(digits?"."+String(n%scale).padStart(digits,"0"):"")
}
export function cost(q:InternationalQuote){
 const fee=minor(q.fee,q.currency)
 if(fee===null)return null
 let base:number|null
 if(q.mode==="full")base=minor(q.premium,q.currency)
 else if(q.mode==="instalments"){
  const initial=minor(q.initial,q.currency),each=minor(q.each,q.currency),n=/^\d{1,2}$/.test(q.count)?Number(q.count):NaN
  base=initial!==null&&each!==null&&Number.isInteger(n)&&n>=1&&n<=60?initial+n*each:null
 }else base=null
 return base!==null&&Number.isSafeInteger(base+fee)?base+fee:null
}
function day(v:string){
 if(!/^20\d\d-\d\d-\d\d$/.test(v))return null
 const n=Date.parse(v+"T00:00:00Z")
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:null
}
export function validTerm(q:InternationalQuote){
 const start=day(q.start),end=day(q.end)
 return start!==null&&end!==null&&end>start&&end-start<=3660*86400000
}
export function waitDays(raw:string){return /^\d{1,4}$/.test(raw)&&Number(raw)<=3660?Number(raw):null}
export function priceIssues(q:InternationalQuote,today:string){
 const issues:string[]=[]
 if(!countries.includes(q.country))issues.push("Choose the policy jurisdiction.")
 if(regionOptions(q.country).length&&!regionOptions(q.country).includes(q.region))issues.push("Choose the policy state, province or territory.")
 if(!Object.hasOwn(currencyUnits,q.currency))issues.push("Choose a supported policy currency.")
 if(!validTerm(q))issues.push("Enter valid matching policy start and end dates.")
 else if(day(today)!==null&&q.end<=today)issues.push("The policy term has ended.")
 if(cost(q)===null)issues.push("Enter complete valid prices and fees (0 if none).")
 if(!sourceNames.includes(q.source as typeof sourceNames[number]))issues.push("Choose the quote source.")
 if(day(q.expiry)===null)issues.push("Enter the quote expiry date; verify the exact expiry time.")
 else if(day(today)===null||q.expiry<today)issues.push("The quote expiry date has passed or could not be checked.")
 return issues
}
export function coverageIssues(q:InternationalQuote,kind:string){
 const missing:string[]=[]
 if(minor(q.excess,q.currency)===null)missing.push("Total excess per claim")
 if(waitDays(q.waiting)===null)missing.push("Waiting period")
 for(const name of benefitNames(kind)){
  const b=q.benefits[name]||blankBenefit
  if(b.state==="unknown"||!["included","excluded"].includes(b.state))missing.push(name+" status")
  if(b.state==="included"&&(b.limit==="unknown"||!["amount","no-limit","not-applicable"].includes(b.limit)||b.limit==="amount"&&minor(b.value,q.currency)===null))missing.push(name+" limit")
 }
 if(documentNames.some(name=>!q.documents.includes(name)))missing.push("Document review")
 return missing
}
export function comparisons(rows:InternationalQuote[],today:string){
 const buckets=new Map<string,{index:number;total:number}[]>()
 rows.forEach((q,index)=>{
  const total=cost(q)
  if(total===null||priceIssues(q,today).length)return
  const key=[q.country,regionOptions(q.country).length?q.region:"",q.currency,q.start,q.end,q.source].join("|")
  const same=buckets.get(key)||[]
  same.push({index,total});buckets.set(key,same)
 })
 return [...buckets.values()].filter(group=>group.length>=2).map(group=>{
  const lowest=Math.min(...group.map(q=>q.total))
  return group.map(q=>({...q,difference:q.total-lowest}))
 })
}
export function csvRows(rows:InternationalQuote[],kind:string,today:string):(string|number)[][]{
 const groups=comparisons(rows,today),out:(string|number)[][]=[["Manual planning only","No suitability assessment or cover"],["Cover category",kind]]
 for(const [i,q] of rows.entries()){
  const total=cost(q),delta=groups.flat().find(x=>x.index===i)?.difference
  const amount=(v:string)=>{const n=minor(v,q.currency);return n===null?"Not entered or invalid":money(n,q.currency)}
  out.push(["Quote",String.fromCharCode(65+i)],["Policy jurisdiction",countries.includes(q.country)?q.country:"Not entered"],["State/province/territory",regionOptions(q.country).includes(q.region)?q.region:"Not entered / not selected"],["Currency",Object.hasOwn(currencyUnits,q.currency)?q.currency:"Not entered"],["Term start",day(q.start)!==null?q.start:"Not entered"],["Term end",day(q.end)!==null?q.end:"Not entered"],["Source",sourceNames.includes(q.source as typeof sourceNames[number])?q.source:"Not entered"],["User-entered expiry",day(q.expiry)!==null?q.expiry:"Unknown"],["Payment schedule",q.mode==="full"?"Full term":"Instalments"])
  if(q.mode==="full")out.push(["Full term premium",amount(q.premium)])
  else out.push(["Initial payment",amount(q.initial)],["Remaining payments",/^\d{1,2}$/.test(q.count)?q.count:"Not entered"],["Each remaining payment",amount(q.each)])
  out.push(["Additional fees",amount(q.fee)],["Entered total for term",total===null?"Incomplete":money(total,q.currency)],["Difference from lowest in comparable group",delta===undefined?"Not compared":money(delta,q.currency)],["Price issues",priceIssues(q,today).join(" ")||"None identified by arithmetic checks"],["Total excess per claim",amount(q.excess)],["Waiting days",waitDays(q.waiting)??"Unknown"])
  for(const name of benefitNames(kind)){
   const b=q.benefits[name]||blankBenefit
   out.push([name,b.state==="included"?"Included / permitted":b.state==="excluded"?"Excluded / not permitted":"Unknown",b.state==="excluded"?"Not applicable":b.state!=="included"?"Unknown / check documents":b.limit==="amount"?amount(b.value):b.limit==="no-limit"?"Explicitly no monetary cap stated":b.limit==="not-applicable"?"Not applicable":"Unknown"])
  }
  out.push(["Coverage questions still to review",coverageIssues(q,kind).join("; ")||"None flagged by this checklist"],["Self-marked documents reviewed",documentNames.filter(x=>q.documents.includes(x)).join("; ")||"None"])
 }
 return out
}

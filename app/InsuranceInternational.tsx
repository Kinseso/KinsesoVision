"use client"
import {useState} from "react"
import {blankBenefit,benefitNames,countries,countryName,currencies,cost,coverageIssues,priceIssues,comparisons,csvRows,documentNames,regionOptions,sourceNames,money,type InternationalQuote,type Benefit} from "./lib/international-cover"
import styles from "./InsuranceInternational.module.css"

const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const letter=(i:number)=>String.fromCharCode(65+i)
const countryOptions=countries.map(code=>({code,name:countryName(code)}))
function Quote({q,index,kind,now,onChange}:{q:InternationalQuote;index:number;kind:string;now:string;onChange:(quote:InternationalQuote)=>void}){
 const total=cost(q),issues=priceIssues(q,now),missing=coverageIssues(q,kind)
 const field=(label:string,key:"premium"|"initial"|"count"|"each"|"fee"|"excess"|"waiting",placeholder?:string)=>
  <label>{label}<input maxLength={14} inputMode={key==="count"||key==="waiting"?"numeric":"decimal"} value={q[key]} placeholder={placeholder} onChange={e=>onChange({...q,[key]:e.target.value})}/></label>
 function editBenefit(name:string,change:Partial<Benefit>){
  const previous=q.benefits[name]||blankBenefit
  onChange({...q,benefits:{...q.benefits,[name]:{...previous,...change}}})
 }
 function currency(value:string){
  if(value===q.currency)return
  if((["premium","initial","each","fee","excess"] as const).some(key=>q[key]!=="")||Object.values(q.benefits).some(b=>b.value!=="")){
   if(!window.confirm("Changing the policy currency clears monetary amounts. Enter them again using the new quote currency."))return
  }
  onChange({...q,currency:value,premium:"",initial:"",each:"",fee:"",excess:"",documents:[],benefits:Object.fromEntries(Object.entries(q.benefits).map(([k,b])=>[k,{...b,value:"",limit:b.limit==="amount"?"unknown":b.limit}]))})
 }
 return <article className={styles.quote} aria-label={"International quote "+letter(index)}>
  <h3>Quote {letter(index)}</h3>
  <label>Policy issuing country or territory<select value={q.country} onChange={e=>onChange({...q,country:e.target.value,region:"",documents:[]})}>
   <option value="">Choose jurisdiction</option>{countryOptions.map(({code,name})=><option key={code} value={code}>{name} ({code})</option>)}
  </select></label>
  {regionOptions(q.country).length>0&&<label>Policy issuing state, province or territory<select value={q.region} onChange={e=>onChange({...q,region:e.target.value,documents:[]})}><option value="">Choose region</option>{regionOptions(q.country).map(code=><option key={code}>{code}</option>)}</select></label>}
  <label>Policy currency<select value={q.currency} onChange={e=>currency(e.target.value)}><option value="">Choose quoted currency</option>{currencies.map(code=><option key={code}>{code}</option>)}</select></label>
  <div className={styles.fields}>
   <label>Policy term start date<input type="date" value={q.start} onChange={e=>onChange({...q,start:e.target.value})}/></label>
   <label>Policy term end date<input type="date" value={q.end} onChange={e=>onChange({...q,end:e.target.value})}/></label>
  </div>
  <label>Price source (entered by you)<select value={q.source} onChange={e=>onChange({...q,source:e.target.value as InternationalQuote["source"]})}><option value="">Choose source</option>{sourceNames.map(name=><option key={name}>{name}</option>)}</select></label>
  <label>Quote expiry date (as shown in document)<input type="date" value={q.expiry} onChange={e=>onChange({...q,expiry:e.target.value})}/></label>
  <label>Payment schedule<select value={q.mode} onChange={e=>onChange({...q,mode:e.target.value as InternationalQuote["mode"]})}><option value="full">Full term (including annual policies)</option><option value="instalments">Initial payment and equal remaining instalments</option></select></label>
  {q.mode==="full"?field("Premium for the whole term","premium","0 or exact amount"):<>
   {field("Initial payment","initial","0 if none")}
   {field("Number of equal remaining payments","count","1 to 60")}
   {field("Each remaining payment","each")}
  </>}
  {field("Separate fees / taxes for this term (enter 0 if none)","fee","0 if none")}
  <output role="status">{total===null?"Incomplete price":money(total,q.currency)+" total entered for this term"}</output>
  {issues.length>0&&<details><summary>Price questions remaining ({issues.length})</summary><ul>{issues.map(issue=><li key={issue}>{issue}</li>)}</ul></details>}
  <details>
   <summary>Cover and document questions ({missing.length} still to review)</summary>
   {field("Total excess per claim (0 only if documents say none)","excess","Unknown if empty")}
   {field("Waiting period in days (0 only if documents say none)","waiting","Unknown if empty")}
   <p>Ask whether a benefit is included, excluded or restricted. Record only document-level facts; never enter names, health information, identifiers or policy numbers.</p>
   {benefitNames(kind).map(name=>{
    const b=q.benefits[name]||blankBenefit
    return <fieldset key={name} className={styles.benefit}>
     <legend>{name}</legend>
     <label>Coverage status<select value={b.state} onChange={e=>editBenefit(name,{state:e.target.value as Benefit["state"],limit:"unknown",value:""})}>
      <option value="unknown">Unknown / check documents</option><option value="included">Included or permitted</option><option value="excluded">Excluded or not permitted</option>
     </select></label>
     {b.state==="included"&&<>
      <label>Monetary limit<select value={b.limit} onChange={e=>editBenefit(name,{limit:e.target.value as Benefit["limit"],value:""})}>
        <option value="unknown">Unknown / check documents</option><option value="amount">Specified amount in policy currency</option><option value="no-limit">Documents explicitly state no monetary cap</option><option value="not-applicable">Not applicable to this benefit</option>
      </select></label>
      {b.limit==="amount"&&<label>Limit amount<input maxLength={14} inputMode="decimal" value={b.value} onChange={e=>editBenefit(name,{value:e.target.value})}/></label>}
     </>}
    </fieldset>
   })}
   <fieldset><legend>Document review (self-marked, not verified)</legend>
    {documentNames.map(name=><label key={name} className={styles.check}><input type="checkbox" checked={q.documents.includes(name)} onChange={e=>onChange({...q,documents:e.target.checked?[...q.documents,name]:q.documents.filter(x=>x!==name)})}/>{name}</label>)}
   </fieldset>
   {!!missing.length&&<p>Still to review: {missing.join("; ")}.</p>}
   <p>All terms, restrictions, non-monetary limits and policy wording need independent confirmation. This checklist is not comprehensive.</p>
  </details>
 </article>
}
export default function InternationalComparison({kind,quotes,update}:{kind:string;quotes:InternationalQuote[];update:(quotes:InternationalQuote[])=>void}){
 const [now,setDate]=useState(today)
 const groups=comparisons(quotes,now)
 return <section className={styles.compare} aria-labelledby="international-cover-heading">
  <h2 id="international-cover-heading">International like-for-like comparison · {kind}</h2>
  <p>Enter up to three quotes you already have. This worksheet does not search insurers, assess your needs, recommend a policy, arrange cover or make a purchase. No provider is connected and no commission is generated here. This is not the entire market.</p>
  <p>Policy jurisdiction is where the policy is issued, not your nationality or proof of coverage. Select the policy currency on each quote. Only complete, unexpired entries with the same issuing country and selected subregion, currency, exact policy term dates and source category are compared. Prices are not annualised or converted. Check exact start, expiry and end times and the geographical cover in the documents. Unequal instalments: use a confirmed whole-term payable figure instead.</p>
  <div className={styles.quotes}>{quotes.map((q,index)=><Quote key={index} q={q} index={index} kind={kind} now={now} onChange={value=>{setDate(today());update(quotes.map((item,i)=>i===index?value:item))}}/>)}</div>
  <article aria-label="Comparable price groups">
   <h3>Price-only arithmetic</h3>
   <p>Checked on {now} (this browser’s date). A lower entered amount is not a better or more suitable policy. Coverage differences and missing information remain separate.</p>
   {!groups.length?<p>No two entries currently share all comparison conditions. Complete the missing information or check quotes for the same basis.</p>:groups.map(group=>{
    const q=quotes[group[0].index]
    return <div key={group.map(x=>x.index).join("-")} className={styles.result}>
     <h4>{countryName(q.country)} {q.region} · {q.currency} · {q.start} to {q.end} · {q.source}</h4>
     {group.map(x=><p key={x.index}>Quote {letter(x.index)}: {money(x.total,q.currency)} · difference from lowest entered amount {money(x.difference,q.currency)} · {coverageIssues(quotes[x.index],kind).length} cover/document questions still to review</p>)}
    </div>
   })}
   <p>Even complete entries are not verified or suitability-ranked. Discuss your requirements and the documents with an authorised insurance professional.</p>
   <button type="button" onClick={async()=>{const {downloadCSV}=await import("./lib/planning");const date=today();setDate(date);downloadCSV("kinseso-international-cover-planning",csvRows(quotes,kind,date))}}>Download entered comparison CSV</button>
   <p>Downloaded files are unencrypted. Entries are temporary in this page; no account or browser storage, no insurer record, no external sending.</p>
  </article>
  <article><h3>Check local rules and authorisation</h3>
   <p>Insurance rules and product requirements differ by jurisdiction. This worksheet is inspired by transparency principles, not certified to any worldwide standard or regulator.</p>
   <ul>
    <li><a href="https://www.fca.org.uk/publications/thematic-reviews/tr14-11-price-comparison-websites-general-insurance-sector" target="_blank" rel="noreferrer">UK FCA historical review of price comparison websites</a></li>
    <li><a href="https://www.fca.org.uk/firms/authorisation/process/insurance-sellers" target="_blank" rel="noreferrer">UK FCA insurance seller authorisation information</a></li>
    <li><a href="https://www.eiopa.europa.eu/browse/regulation-and-policy/insurance-distribution-directive-idd_en" target="_blank" rel="noreferrer">EU EIOPA Insurance Distribution Directive and product information</a></li>
    <li><a href="https://content.naic.org/insurance-topics/producer-licensing" target="_blank" rel="noreferrer">US NAIC state producer licensing information</a></li>
   </ul>
   <p>For other locations use the relevant local insurance regulator. No live quote, binding, premium collection, arranging or claims submission is available.</p>
  </article>
 </section>
}

"use client"
import {useState} from "react"
import {days,types,people,groups,times,datePlus,summary,describe,schedule,today,totalPence,type Schedule} from "./plan"
import {protect,restore,type Saved,type Exchange} from "./file"
import {pounds} from "../lib/planning"
import Costs from "./Costs"
import Agency from "./Agency"
import FamilyCarePlanner from "./FamilyCarePlanner"
import StaffingDraft from "./StaffingDraft"
import styles from "./Care.module.css"
type Offer=Saved["quotes"][number]
type RequestFile=Extract<Exchange,{kind:"request"}>
const amount=(n:number)=>new Intl.NumberFormat("en-GB",{currency:"GBP",style:"currency"}).format(n/100)
const initial=():Schedule=>({type:types[0],start:"",end:"",days:[...days],needs:[],visits:{slots:["Morning"],minutes:60}})
function Ticks({title,list,values,change}:{title:string;list:string[];values:string[];change:(v:string[])=>void}){
 return <fieldset><legend>{title}</legend><div className={styles.ticks}>{list.map(x=>
  <label key={x}><input type="checkbox" checked={values.includes(x)} onChange={e=>change(e.target.checked?[...values,x]:values.filter(v=>v!==x))}/>{x}</label>)}</div></fieldset>
}
function Summary({plan}:{plan:Schedule}){
 const [type,dates,days,period,...rest]=describe(plan)
 return <div className={styles.summary}><h3>{type} · {dates}</h3><p>{period} · {days}</p><p>{rest.join(" • ")}</p></div>
}
function QuoteForm({plan,agencyMode,submit,changed}:{plan:Schedule;agencyMode:boolean;submit:(offer:Offer)=>void;changed?:()=>void}){
 const [agency,name]=useState(""),[rate,price]=useState(""),[fees,add]=useState("0"),[basis,unit]=useState("Whole period")
 const total=totalPence(plan,pounds(rate)??0,basis,pounds(fees)??-1)
 return <form onChange={changed} onSubmit={e=>{
  e.preventDefault()
  if(total&&agency.trim()){submit({agency:agency.trim(),total});if(!agencyMode){name("");price("");add("0")}}
 }}>
  <div className={styles.grid}>
   <label>Agency name<input autoComplete="off" maxLength={60} value={agency} onChange={e=>name(e.target.value)} required/></label>
   <label>Price basis<select value={basis} onChange={e=>unit(e.target.value)}>
    {["Whole period","Day or night",...(plan.visits?["Hour","Visit"]:[])].map(t=><option key={t}>{t}</option>)}
   </select></label>
   <label>Quoted rate (£)<input inputMode="decimal" maxLength={10} value={rate} onChange={e=>price(e.target.value)} required/></label>
   <label>Extra fees for all dates (£)<input inputMode="decimal" maxLength={10} value={fees} onChange={e=>add(e.target.value)} required/></label>
  </div>
  <p role="status">{total?"Estimated full cost · "+amount(total):"Enter a positive price and any fees, using up to two decimal places."}</p>
  {agencyMode&&<label><input type="checkbox" required/>I can cover the requested period and have included all fees.</label>}
  <button disabled={!total||!agency.trim()}>{agencyMode?"Prepare quote file":"Add to comparison"}</button>
 </form>
}
export default function Care(){
 const [plan,set]=useState(initial),[person,who]=useState<Saved["person"]>("Dad")
 const [id,identify]=useState(""),[quotes,list]=useState<Offer[]>([]),[incoming,receive]=useState<RequestFile|null>(null)
 const [reply,prepare]=useState<Offer|null>(null),[pw,password]=useState(""),[message,say]=useState(""),[busy,lock]=useState(false)
 const [consent,permit]=useState(false),[duration,length]=useState(14)
 const valid=schedule.safeParse(plan).success
 const totals=summary(plan)
 function reset(){
  set(initial());who("Dad");identify("");list([]);receive(null);prepare(null);password("");permit(false);say("");length(14)
 }
 function add(offer:Offer){
  if(quotes.length>=12){say("Remove a quote before adding another.");return}
  if(quotes.some(q=>q.agency.toLowerCase()===offer.agency.toLowerCase()&&q.total===offer.total)){say("This quote is already listed.");return}
  list([...quotes,offer].sort((a,b)=>a.total-b.total));say("Quote added to comparison.")
 }
 async function download(data:Saved|Exchange){
  lock(true);say("")
  try{
   const blob=await protect(data,pw)
   const url=URL.createObjectURL(blob)
   const link=document.createElement("a")
   link.href=url;link.download="kinseso-"+("kind" in data?data.kind:"private")+".care";link.click()
   setTimeout(()=>URL.revokeObjectURL(url),60000)
   password("");permit(false);say("Encrypted download prepared. No information was sent.")
  }catch{say("File unavailable. Check your passphrase and browser settings.")}
  finally{lock(false)}
 }
 async function upload(file:File){
  lock(true);say("")
  try{
   const data=await restore(file,pw)
   if("kind" in data&&data.kind==="quote"){
    if(!id||id!==data.id||JSON.stringify(plan)!==JSON.stringify(data.plan))return say("This quote does not match the current request. Open your private file first.")
    add(data.offer)
   }else{
    if((id||incoming||plan.start||plan.needs.length)&&!confirm("Replace the current plan and any unsaved prices?"))return
    reset()
    if("kind" in data){receive(data);say("Agency view opened. Review the schedule before quoting.")}
    else{set(data.plan);who(data.person);identify(data.id);list(data.quotes);say("Private request restored.")}
   }
   password("")
  }catch{say("Could not open this file. Check the passphrase and file. Your current plan is unchanged.")}
  finally{lock(false)}
 }
 const canSave=pw.trim().length>=12&&!busy
 return <section className={styles.care} aria-label="Adult care planner">
  <div className={styles.hero}>
   <small>HEALTH · ADULT CARE</small>
   <h1>Find care for someone you love</h1>
   <p>Plan visits for Dad, arrange a break for a family carer or compare live-in support. Choose the dates and tick every task you need.</p>
   <div className="bar"><a href="#care-plan">Plan care</a><a href="#care-files">Open a file or give a quote</a><a href="#journal">Wellbeing journal</a><a href="#care-family-example">Explore fictional care options</a><a href="#care-staffing-example">Fictional staffing examples</a><a href="/health/staff-shifts">Private staff shifts &amp; timesheet</a></div>
   <p>For planned care only. No emergency response, medical advice or booking. In a UK emergency call 999. Elsewhere use your local emergency number.</p>
  </div>
  <p>Keep names, addresses and medical records out of this planner. Your choices stay on this page until you leave. Save an encrypted private file to return later.</p>
  <div id="care-family-example"><FamilyCarePlanner/></div>
  <StaffingDraft/>
  <div id="care-plan"/>
  {incoming?<article>
   <h2>Agency · Prepare a quote</h2><Summary plan={incoming.plan}/>
   <p>Confirm availability, service area, qualifications and any additional costs with the family. Verify the sender independently.</p>
   <QuoteForm key={incoming.id} plan={incoming.plan} agencyMode changed={()=>prepare(null)} submit={o=>{prepare(o);say("Enter a passphrase below to download this agency response.")}}/>
   {reply&&<p>Prepared for download · {reply.agency} · {amount(reply.total)}. Prepare again after any edits.</p>}
  </article>:!id?<>
  <article><h2>1 · Who needs care?</h2>
   <div className={styles.grid}>
    <label>Care is for<select value={person} onChange={e=>who(e.target.value as Saved["person"])}>{people.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Care arrangement<select value={plan.type} onChange={e=>set({...plan,type:e.target.value as Schedule["type"],visits:e.target.value===types[0]?initial().visits:null})}>{types.map(v=><option key={v}>{v}</option>)}</select></label>
   </div>
   <p>Live-in carers need breaks and rest. For continuous cover choose 24-hour shifts. Each overnight date means the night starting on that date.</p>
  </article>
  <article><h2>2 · When is help needed?</h2>
   <div className={styles.grid}>
    <label>First day<input type="date" min={today()} value={plan.start} onChange={e=>set({...plan,start:e.target.value,end:duration?datePlus(e.target.value,duration-1):plan.end})}/></label>
    <label>Length of care<select value={duration} onChange={e=>{const n=Number(e.target.value);length(n);if(n)set({...plan,end:datePlus(plan.start,n-1)})}}>
     {[[1,"One day"],[7,"One week"],[14,"Two weeks"],[28,"Four weeks"],[0,"Custom dates"]].map(([n,label])=><option key={n} value={n}>{label}</option>)}
    </select></label>
    <label>Last day included<input type="date" min={plan.start||today()} value={plan.end} onChange={e=>{length(0);set({...plan,end:e.target.value})}}/></label>
   </div>
   <div className="bar"><button onClick={()=>set({...plan,days:[...days]})}>Every day</button><button onClick={()=>set({...plan,days:days.slice(0,5)})}>Weekdays</button><button onClick={()=>set({...plan,days:days.slice(5)})}>Weekends</button></div>
   <Ticks title="Days each week" list={days} values={plan.days} change={v=>set({...plan,days:v})}/>
   {plan.visits&&<>
    <Ticks title="Visits each day" list={times} values={plan.visits.slots} change={slots=>set({...plan,visits:{...plan.visits!,slots}})}/>
    <label>Length of each visit<select value={plan.visits.minutes} onChange={e=>set({...plan,visits:{...plan.visits!,minutes:Number(e.target.value)}})}>{[15,30,45,60,90,120,180,240].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>
   </>}
   <output>{!plan.start||!plan.end?"Choose your dates.":plan.start<today()||totals.span<=0||totals.span>366?"Choose a current or future period of 1–366 days.":totals.count+" scheduled days"+(plan.visits?" · "+totals.visits+" visits · "+totals.hours+" hours":"")}</output>
  </article>
  <article><h2>3 · What help is needed?</h2>
   <p>Tick all that apply. Specialist support needs a professional assessment. Check staff qualifications, safeguarding and provider registration before agreeing to care.</p>
   {Object.entries(groups).map(([title,items])=><Ticks key={title} title={title} list={items} values={plan.needs} change={needs=>set({...plan,needs})}/>)}
   <p>{plan.needs.length} selected for {person}. {(!valid||plan.start<today())&&"Choose valid dates, at least one scheduled day, any required visit times and one or more tasks."}</p>
   <button disabled={!valid||plan.start<today()||busy} className="primary" onClick={()=>{identify(crypto.randomUUID());say("");document.getElementById("care-plan")?.scrollIntoView()}}>Review care request</button>
  </article></>:<>
  <article><h2>Care request · {person}</h2>
   <Summary plan={plan}/>
   <p>Private draft · nothing sent automatically. No live agency directory is connected. You can exchange files with agencies you choose below.</p>
   <button disabled={busy} onClick={()=>{if(!quotes.length||confirm("Editing starts a new request and clears these comparisons. Continue?")){identify("");list([]);length(0);permit(false);say("")}}}>Edit care request</button>
  </article>
  <article><h2>Compare agency quotes</h2>
   <p>Add prices you received or open returned quote files below. Compare the same level of care and staffing. Check travel, weekend charges and cancellation terms directly. Agencies and prices are unverified.</p>
   {quotes.length>0&&<Costs key={id} plan={plan} offers={quotes} remove={i=>list(quotes.filter((_,j)=>i!==j))}/>}
   <QuoteForm key={id} plan={plan} agencyMode={false} submit={add}/>
  </article>
  </>}
  <article id="care-files"><h2>Private files and agency replies</h2>
   <p>Families can save a private copy including quotes. For each agency, create a separate request file with a different passphrase. It contains only the dates, care choices and a random reference. Your relationship, other quotes and journal are excluded.</p>
   <ol className="list-decimal pl-5"><li>Send the agency file through a secure channel you trust. Give the passphrase separately.</li><li>Ask the agency to open it here at /health, prepare its price and return the encrypted quote file to you.</li><li>Open your private copy first, then each quote. Save an updated private copy to keep the results.</li></ol>
   <label>File passphrase (12 or more characters)<input type="password" autoComplete="new-password" value={pw} maxLength={256} onChange={e=>password(e.target.value)}/></label>
   <p>We cannot recover forgotten passphrases or revoke downloaded copies. Never use your account password.</p>
   <label>Open a care file<input disabled={!canSave} type="file" accept=".care" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void upload(file)}}/></label>
   {id&&<>
    <button disabled={!canSave} onClick={()=>void download({id,person,plan,quotes})}>Save private copy</button>
    <label><input type="checkbox" checked={consent} onChange={e=>permit(e.target.checked)}/>I have authority and permission to share the selected care needs and dates.</label>
    <button className="primary" disabled={!consent||!canSave} onClick={()=>void download({kind:"request",id,plan})}>Download agency request</button>
   </>}
   {incoming&&reply&&<button className="primary" disabled={!canSave} onClick={()=>void download({kind:"quote",id:incoming.id,plan:incoming.plan,offer:reply})}>Download agency quote</button>}
   <output role="status">{busy?"Processing privately…":message}</output>
  </article>
  <button disabled={busy} onClick={()=>{if(confirm("Clear this care plan and all unsaved prices?"))reset()}}>Clear care planner</button>
  <Agency plan={id?plan:undefined} id={id}/>
 </section>
}

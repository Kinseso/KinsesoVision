"use client"
import {downloadCSV} from "../lib/planning"
import {groups,aliases,matchesSearch} from "../Directory"
import {useSession} from "next-auth/react"
import {useEffect,useState} from "react"
const instructions:Record<string,string>={
 "/academy":"Find the median lesson, switch languages and pass the quiz. Check progress on reload.",
 "/business-analysis":"Compare the sample forecast errors, adjust the scenario and download your analysis.",
 "/analytics":"Open the Retail example. Check that Home totals 130, then download the grouped CSV.",
 "/studio/local":"Use a sample scene, confirm usage rights and approve the scene. Download a PNG.",
 "/pricing":"Check membership prices and checkout availability.",
 "/releases":"Read the latest changes and open the editor.",
 "/trust/app/dashboard":"Sign in. Check registered device counts and open a camera alert.",
 "/trust/app/devices":"Register a test device, refresh and check it appears once.",
 "/trust/app/live":"While stationary, allow a camera, record a blank wall briefly and wait for upload confirmation. GPS is optional.",
 "/trust/app/evidence":"Play the test recording and check its time and duration.",
 "/trust/app/incidents":"Create a case from the Vault, review a moment and export the case with the recording.",
 "/trust/app/arrival-id":"Use fictional sample details only. No identity verification takes place.",
 "/trust/app/gateway":"Review the sample consent flow. No application is sent to a lender.",
 "/trust/app/settings":"Change alerts, refresh and verify the saved setting.",
 "/trust/creators":"Create a test profile, publish original sample text and check the feed.",
 "/trust/creators?view=friends":"Using two test accounts, send and accept a friend request. Send a message and check the other account’s unread count.",
 "/trust/creators?view=design":"Use a sample image and headline. Download a PNG and play the exported video.",
 "/trust/creators?view=live":"Use two devices with accepted friends. Try voice, video and a private broadcast. End the session and check the camera stops.",
 "/profile":"Change a test bio. Reopen your profile to verify it.",
 "/trust/creators?view=saved":"Save a post in Social Hub. Check it here and remove it.",
 "/blog":"Find a creator article, play the video and check the transcript.",
 "/dating":"Explore example profiles or use a private adult test room with another account.",
 "/match":"Filter fictional profiles, like, pass or save, then open Connections.",
 "/kinseso-token":"Answer two questions, try the gold badge and reset. Points have no cash value.",
 "/arrival-partners":"Choose a demo airline, airport or seaport. Preview one field, then clear it. Nothing is transmitted.",
 "/crypto":"Run a practice order and a bot. Check the portfolio and stop the bot. Optional wallet check reads ETH only.",
 "/payments":"Check card availability and open Test plans without paying.","/trust/app/billing":"Review the simulated plan selection. No real payment or subscription.",
 "/trust/creators?view=earnings":"Check test credits after a second account sends one test tip.",
 "/trust/creators?view=advertise":"Create a sample campaign. Check eligible reads using another account.",
 "/orders":"Find an order by its MKT quote reference, download the summary and check the total. Search by the KIN number after Express test checkout.",
 "/marketplace":"Adjust quantities and check the new quote reference on the downloaded estimate. A test order needs sign-in.",
 "/insurance":"Download one sample quote and match its reference in the comparison CSV after adding a second quote. Change vehicle mileage and check the old quote clears.",
 "/logistics":"Use two accounts in BD7. Check the earlier and latest SHP prices under Track delivery. Download the KIN history after handover. For Express, try a missed handover and return.",
 "/browser":"Search for renewal, switch between Apps and Articles and check Exact phrase.",
 "/map":"Use public landmarks. Add two stops, reverse the route and download the itinerary.",
 "/stats":"Compare totals with your own posts, friends and orders.",
 "/ai":"Review motion suggestions. Automated accident detection is unavailable.",
 "/health":"Plan two weeks of sample home visits and compare agency prices. Test encrypted file recovery, then add and clear a sample journal entry.",
 "/report":"Filter cases by status, search by title and check the printed list matches.",
 "/food":"Choose a meal preference. Compare prices, then clear the comparison.",
 "/salon":"Choose a preferred UK time. Check the time on the sample basket line.",
 "/beauty":"Compare two consultations and review the selected preferences.",
 "/fashion":"Select a jacket size and tote colour, save a look and check both items in your plan.",
 "/trust/pricing":"Review pilot limits and open test billing.",
 "/trust/about":"Read the Bradford story and use the dashboard or pilot link.",
 "/trust/privacy":"Find the dating and recording notices. Open account settings.",
 "/trust/demo":"Watch three films, mark a moment in the simulated break-in and check your practice ZIP.",
 "/roadmap":"Set a milestone, owner, status and target date. Filter by status, download CSV and remove the entry.",
 "/deck":"Open the Record, Create and Shop destinations and the video guide index.",
 "/trust/faq":"Expand a question and follow the insurance comparison link.",
 "/trust/terms":"Review recording permissions and follow the privacy link.",
 "/trust/cookies":"Review storage information and open the vault before clearing browser data.",
 "/trust/securestream":"Open camera management and the recording screen.",
 "/trust/ksee":"Follow the motion review and reports links.",
 "/trust/evidence-vault":"Open the recording checklist and vault.",
 "/trust/contact":"Use a sample enquiry. This beta saves the enquiry without sending email."
}
function readChecks(key:string):Record<string,string>{
 const raw=JSON.parse(localStorage.getItem(key)||"{}")
 return Object.fromEntries(Object.keys(instructions)
  .filter(path=>["Needs work","Passed"].includes(raw?.[path])).map(path=>[path,raw[path]]))
}
const total=groups.reduce((n,g)=>n+g[2].length,0)
export default function TestCentre(){
 const {data,status}=useSession()
 const id=(data?.user as {id?:string})?.id
 const key="kv.tests.1."+(id||"guest")
 if(status==="authenticated"&&!id)return <main className="suite" role="alert">Account unavailable. Refresh before recording checks.</main>
 if(status==="loading")return <main className="suite" role="status">Loading checks…</main>
 return <Checks key={key} storageKey={key} guest={status==="unauthenticated"}/>
}
function Checks({storageKey:key,guest}:{storageKey:string;guest:boolean}){
 const [result,select]=useState("")
 const [ready,enable]=useState(false)
 const [marks,set]=useState<Record<string,string>>({}),[only,filter]=useState(false),[note,say]=useState("")
 const [category,choose]=useState("")
 useEffect(()=>{
  function sync(event?:StorageEvent){
   if(event&&event.key!==null&&event.key!==key)return
   try{set(readChecks(key));say("")}
   catch{say("Saved results unavailable. Changes stay on this page.")}
   enable(true)
  }
  sync()
  window.addEventListener("storage",sync)
  return ()=>window.removeEventListener("storage",sync)
 },[key])
 function save(path?:string,value?:string){
  function apply(previous:Record<string,string>){
   if(!path)return {}
   const next={...previous}
   if(value==="Needs work"||value==="Passed")next[path]=value
   else delete next[path]
   return next
  }
  function commit(){
   const next=apply(readChecks(key))
   localStorage.setItem(key,JSON.stringify(next))
   set(next);say("")
  }
  function fallback(){
   set(apply);say("Browser storage unavailable. Changes stay on this page.")
  }
  try{
   if(navigator.locks)void navigator.locks.request(key,commit).catch(fallback)
   else commit()
  }catch{fallback()}
 }
 const [term,search]=useState("")
 const visible=groups.map(([group,,items])=>({group,items:items.filter(([title,url])=>
   (!category||category===group)&&(!only||marks[url]!=="Passed")&&(!result||(marks[url]||"Untested")===result)&&
   matchesSearch([title,group,url,aliases[url],instructions[url]].join(" "),term))})).filter(g=>g.items.length)
 const rows=visible.flatMap(({group,items})=>items.map(([title,url])=>[group,title,url,marks[url]||"Untested",instructions[url]]))
 const passed=Object.keys(instructions).filter(url=>marks[url]==="Passed").length
 const issues=Object.keys(instructions).filter(url=>marks[url]==="Needs work").length
 return <main className="suite"><small>KINSESO VISION · LIVE BETA</small><h1>Menu test centre</h1>
 <p>Open each link in a new tab, try the check and record the result here. Use sample content only. Progress stays in this browser for this account.</p>
 {guest&&<a href="/login">Sign in first for account tests</a>}
 <output aria-live="polite">{passed} of {total} passed · {issues} need work · {total-passed-issues} untested. {note}</output>
 <label>Find a test<input type="search" placeholder="Try Community chat or Reports" value={term} onChange={e=>search(e.target.value)}/></label>
 <p role="status">{rows.length} visible · {rows.filter(row=>row[3]==="Needs work").length} need work · {rows.filter(row=>row[3]==="Untested").length} untested</p>
 <progress aria-label="Menu checks passed" value={passed} max={total} style={{width:"100%"}}/>
 <div className="bar">
 <label>Service group<select value={category} onChange={e=>choose(e.target.value)}>
 <option value="">All groups</option>{groups.map(([name])=><option key={name}>{name}</option>)}
 </select></label>
 <label>Show results<select value={result} onChange={e=>{select(e.target.value);filter(false)}}>
 <option value="">All results</option><option>Untested</option><option>Needs work</option><option>Passed</option>
 </select></label>
 <button disabled={!ready||!rows.length} onClick={()=>downloadCSV("kinseso-menu-checks",[["Category","Service","Path","Manual result","Check"],...rows])}>Download visible checks ({rows.length})</button>
 <button onClick={()=>{search("");filter(false);select("");choose("")}}>Clear filters</button>
 <button aria-pressed={only} onClick={()=>{select("");filter(!only)}}>Hide passed tests</button>
 <button disabled={!ready} onClick={()=>{if(confirm("Clear all results for this account or guest in this browser, including hidden results and other tabs?"))save()}}>Reset results</button></div>
 {!visible.length&&<p>No remaining checks match. Try clearing the filters.</p>}
 {visible.map(({group:name,items})=><section key={name}><h2>{name}</h2>
 {items.map(([title,url])=> <article key={url}>
 <a target="_blank" rel="noopener" href={url}>{title} ↗</a>
 <p>{instructions[url]}</p>
 <select disabled={!ready} aria-label={title+" result"} value={marks[url]||"Untested"} onChange={e=>save(url,e.target.value)}><option>Untested</option><option>Passed</option><option>Needs work</option></select></article>)}</section>)}</main>
}

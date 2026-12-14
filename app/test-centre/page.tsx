"use client"
import {groups} from "../Directory"
import {useSession} from "next-auth/react"
import {useEffect,useState} from "react"
const instructions:Record<string,string>={
 "/trust/app/dashboard":"Sign in. Check registered device counts and open a camera alert.",
 "/trust/app/devices":"Register a test device, refresh and check it appears once.",
 "/trust/app/live":"While stationary, allow a camera, record a blank wall briefly and wait for upload confirmation. GPS is optional.",
 "/trust/app/evidence":"Play the test recording and check its time and duration.",
 "/trust/app/incidents":"Check an incident against its original test clip. Motion flags require human review.",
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
 "/crypto":"Run a practice order and a bot. Check the portfolio and stop the bot. Optional wallet check reads ETH only.",
 "/trust/app/billing":"Review the simulated plan selection. No real payment or subscription.",
 "/trust/creators?view=earnings":"Check test credits after a second account sends one test tip.",
 "/trust/creators?view=advertise":"Create a sample campaign. Check eligible reads using another account.",
 "/orders":"Check a submitted trial order and cancel it before payment.",
 "/marketplace":"Find an item, choose a variant, change the quantity and submit one test order.",
 "/insurance":"Choose Car, change vehicle and enter a sample quote. Change mileage to verify the old quote clears.",
 "/logistics":"Use two accounts in BD7. Send a private invitation to a registered tester, approve the test price and complete handover with the code.",
 "/browser":"Search locally for pickup. Test the optional external Google search separately.",
 "/map":"Use two public landmarks. Check the route opens in Google Maps.",
 "/stats":"Compare totals with your own posts, friends and orders.",
 "/ai":"Review motion suggestions. Automated accident detection is unavailable.",
 "/health":"Try a fictional journal entry and clear it. No medical assessment.",
 "/trust/contact":"Use a sample enquiry. This beta saves the enquiry without sending email."
}
const total=groups.reduce((n,g)=>n+g[2].length,0)
export default function TestCentre(){
 const {data,status}=useSession()
 const key="kv.tests.1."+((data?.user as {id?:string})?.id||"guest")
 const [marks,set]=useState<Record<string,string>>({}),[only,filter]=useState(false),[note,say]=useState("")
 useEffect(()=>{try{set(JSON.parse(localStorage.getItem(key)||"{}"))}catch{set({})}},[key])
 function save(next:Record<string,string>){
  set(next)
  try{localStorage.setItem(key,JSON.stringify(next))}catch{say("Progress only available in this tab.")}
 }
 const passed=Object.values(marks).filter(x=>x==="Passed").length
 const issues=Object.values(marks).filter(x=>x==="Needs work").length
 return <main className="suite"><small>KINSESO VISION · LIVE BETA</small><h1>Menu test centre</h1>
 <p>Open each link in a new tab, try the check and record the result here. Use sample content only. Progress stays in this browser for this account.</p>
 {status==="unauthenticated"&&<a href="/login">Sign in first for account tests</a>}
 <output>{passed} of {total} passed · {issues} need work · {total-passed-issues} untested. {note}</output>
 <progress value={passed} max={total} style={{width:"100%"}}/>
 <div className="bar"><button aria-pressed={only} onClick={()=>filter(!only)}>Hide passed tests</button>
 <button onClick={()=>{if(confirm("Clear your results in this browser?"))save({})}}>Reset results</button></div>
 {groups.map(([name,,items])=><section key={name}><h2>{name}</h2>
 {items.map(([title,url])=>only&&marks[url]==="Passed"?null:<article key={url}>
 <a target="_blank" rel="noopener" href={url}>{title} ↗</a>
 <p>{instructions[url]||(["/food","/beauty","/fashion","/salon"].includes(url)?"Check the category opens with relevant products. Save a sample item and check the basket.":"Check the correct section opens and try its links and controls.")}</p>
 <select aria-label={title+" result"} value={marks[url]||"Untested"} onChange={e=>save({...marks,[url]:e.target.value})}><option>Untested</option><option>Passed</option><option>Needs work</option></select></article>)}</section>)}</main>
}

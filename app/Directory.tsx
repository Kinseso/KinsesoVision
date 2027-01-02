"use client";
import {Suspense,useState,useEffect,useId} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {useSession} from "next-auth/react";
import {useDisplayPreferences} from "./GlobalDisplay";
import {translated,localized} from "./lib/display-preferences";
import {Star,ArrowUpRight,Search,LayoutGrid,Shield,Users,Wallet,Compass,Briefcase,Info} from "lucide-react";
export const groups = [
  ["TrustCloud",Shield,[
    ["Dashboard","/trust/app/dashboard"],["TrustCloud videos","/trust/demo"],["Devices","/trust/app/devices"],["SecureStream • record & trip GPS","/trust/app/live"],["Cloud & evidence vault","/trust/app/evidence"],["KSEE • incidents","/trust/app/incidents"],["ArrivalID","/trust/app/arrival-id"],["ArrivalID • partner preview","/arrival-partners"],["Gateway","/trust/app/gateway"],["Settings & alerts","/trust/app/settings"]]],
  ["Social & creators",Users,[
    ["Social Hub","/trust/creators"],["AI Creative Pilot","/studio/local"],["Friends & messages","/trust/creators?view=friends"],["Creator design studio","/trust/creators?view=design"],["Calls & broadcasts","/trust/creators?view=live"],["My profile","/profile"],["Saved posts","/trust/creators?view=saved"],["Blog & video guides","/blog"],["Kinseso Dating","/dating"],["Discover profiles","/match"]]],
  ["Money & campaigns",Wallet,[
    ["Crypto terminal","/crypto"],["Kinseso Token • concept","/kinseso-token"],["Payments & billing","/payments"],["My earnings","/trust/creators?view=earnings"],["Advertise","/trust/creators?view=advertise"],["Orders","/orders"],["Free pilot limits","/trust/pricing"],["Subscription plans","/pricing"]]],
  ["Explore",Compass,[
    ["Health • care requests & journal","/health"],["Food","/food"],["Beauty","/beauty"],["Salon","/salon"],["Fashion","/fashion"],["Browser • web search","/browser"],["Map • route planner","/map"]]],
  ["Business & AI",Briefcase,[
    ["Marketplace","/marketplace"],["Insurance • compare cover","/insurance"],["Shopping Call • Logistics","/logistics"],["AI • incident review","/ai"],["Kinseso Academy","/academy"],["Business Analysis","/business-analysis"],["Business analytics","/analytics"],["Statistics • my activity","/stats"],["Incident reports","/report"]]],
  ["About Kinseso",Info,[
    ["About","/trust/about"],["Privacy","/trust/privacy"],["Roadmap","/roadmap"],["What’s new","/releases"],["Presentation","/deck"],["Contact","/trust/contact"],["FAQ","/trust/faq"],["Terms","/trust/terms"],["Cookies","/trust/cookies"],["SecureStream overview","/trust/securestream"],["KSEE overview","/trust/ksee"],["Vault overview","/trust/evidence-vault"]]]
] as const;

type ServicePath=typeof groups[number][2][number][1]
type Use="Pilot"|"Simulation"|"Tool"|"Guide"|"Account"|"Preview"
// Public descriptions only. These labels never grant access or change entitlements.
export const serviceInfo:Record<ServicePath,readonly [Use,string]>={
 "/trust/app/dashboard":["Pilot","Sign in to check your recording workspace."],
 "/trust/demo":["Guide","Try recovery with a fictional incident."],
 "/trust/app/devices":["Pilot","Manage test devices and check their status."],
 "/trust/app/live":["Pilot","Record with permission. Keep your original files."],
 "/trust/app/evidence":["Pilot","Verify uploaded copies and keep the originals."],
 "/trust/app/incidents":["Pilot","Group test recordings and review the timeline."],
 "/trust/app/arrival-id":["Simulation","Try a fictional arrival and review consent. No official ID checks."],
 "/arrival-partners":["Preview","Explore the partner workflow with sample data."],
 "/trust/app/gateway":["Simulation","Practise referrals. No partner receives a request."],
 "/trust/app/settings":["Account","Manage your preferences and notification permissions."],
 "/trust/creators":["Pilot","Explore the feed and use sample posts."],
 "/studio/local":["Tool","Edit sample media on this device."],
 "/trust/creators?view=friends":["Pilot","Manage connections and test messages."],
 "/trust/creators?view=design":["Pilot","Try creative tools with media you have rights to."],
 "/trust/creators?view=live":["Pilot","Test calls with someone who has agreed to participate."],
 "/profile":["Account","Review account details and profile visibility."],
 "/trust/creators?view=saved":["Account","Return to posts you saved."],
 "/blog":["Guide","Read articles and watch product walkthroughs."],
 "/dating":["Pilot","Use sample profiles. Keep contact details private."],
 "/match":["Pilot","Explore sample profiles and connection options."],
 "/crypto":["Simulation","Practise with test balances. No real trades."],
 "/kinseso-token":["Preview","Explore the proposed token. No token is for sale."],
 "/payments":["Simulation","Check test billing. Live checkout is disabled."],
 "/trust/creators?view=earnings":["Simulation","Review test credits. No cash payouts."],
 "/trust/creators?view=advertise":["Simulation","Try a campaign without buying ads."],
 "/orders":["Simulation","Track test orders. No goods will be dispatched."],
 "/trust/pricing":["Guide","Check pilot capacity before uploading."],
 "/pricing":["Preview","Compare proposed subscriptions. Checkout is closed."],
 "/health":["Pilot","Use fictional care requests only. No medical advice."],
 "/food":["Tool","Plan a sample meal and budget."],
 "/beauty":["Tool","Plan a sample consultation and estimate costs."],
 "/salon":["Tool","Compare services without making a booking."],
 "/fashion":["Tool","Build a sample outfit and compare costs."],
 "/browser":["Tool","Search the web or Kinseso without signing in."],
 "/map":["Tool","Plan a route using public landmarks."],
 "/marketplace":["Simulation","Create a sample basket without placing a live order."],
 "/insurance":["Tool","Compare your own estimates. No advice or cover is provided."],
 "/logistics":["Simulation","Rehearse a delivery. No courier will be booked."],
 "/ai":["Pilot","Review sample motion flags. Check every result yourself."],
 "/academy":["Tool","Practise lessons and quizzes for self-study."],
 "/business-analysis":["Tool","Try forecasts with sample business figures."],
 "/analytics":["Tool","Review a sample CSV without personal data."],
 "/stats":["Account","Review activity on your own account."],
 "/report":["Pilot","Check sample case details before exporting."],
 "/trust/about":["Guide","Learn about Kinseso and its founder."],
 "/trust/privacy":["Guide","Check how Kinseso handles personal data."],
 "/roadmap":["Tool","Organise milestones and track progress."],
 "/releases":["Guide","See recent changes and known limits."],
 "/deck":["Guide","Explore product and service demonstrations."],
 "/trust/contact":["Pilot","Use a sample enquiry. The form does not send email."],
 "/trust/faq":["Guide","Find answers to common product questions."],
 "/trust/terms":["Guide","Review permitted use and recording responsibilities."],
 "/trust/cookies":["Guide","Review cookies and local storage before clearing data."],
 "/trust/securestream":["Guide","Explore recording and device options."],
 "/trust/ksee":["Guide","Learn how to review motion suggestions."],
 "/trust/evidence-vault":["Guide","Learn how to check and preserve recordings."]
}
const uses=[...new Set(Object.values(serviceInfo).map(([use])=>use))]
function ContextNote(){
 const path=servicePath(usePathname(),useSearchParams().get("view"))
 const item=entries.find(e=>e.url===path)
 if(!item)return <>Use sample content only. Trading and orders are simulated. No insurance cover.</>
 const [use,detail]=serviceInfo[item.url]
 return <><strong>{use}</strong> · {detail}</>
}
export function ServiceNotice(){
 return <aside className="kv-use-note">Beta · <Suspense fallback="Use sample content only."><ContextNote/></Suspense> <a href="/releases">What’s new</a></aside>
}

export const aliases:Record<string,string>={
 "/studio/local":"video editor captions thumbnails storyboard PNG WebM",
 "/academy":"Kinseso academy computer studies artificial intelligence AI data analytics lessons learning school english french programming quizzes",
 "/business-analysis":"AI business analytics forecasts sales trends machine learning linear regression what if projections",
 "/analytics":"CSV spreadsheet revenue dashboard reports charts retail healthcare operations",
 "/report":"reports cases export print PDF",
 "/trust/app/dashboard":"device dashboard camera security",
 "/trust/demo":"TrustCloud dashcam dash cam body camera camera files compatibility compatible requirements will my camera work w6 w6n w6s gpluspr break-in simulation security CCTV footage replay vault video demo training case practice",
 "/trust/app/arrival-id":"arrival checklist identity",
 "/trust/app/gateway":"partner referrals",
 "/trust/creators?view=saved":"bookmarks favourites",
 "/health":"health hub care agency quotes carer live-in home visits support family respite nursing overnight wellbeing journal activity sleep energy wellbeing observation diary",
 "/roadmap":"project planner milestones blocked progress owner tasks",
 "/food":"meal planner budget menu dining",
 "/beauty":"consultation styling budget",
 "/salon":"barber grooming haircut budget",
 "/fashion":"fashion tech clothing outfit budget jacket tote size colour look",
 "/blog":"discover articles news guides",
 "/map":"navigation directions driving walking cycling transit public transport multi stop itinerary",
 "/match":"dating matches sample matches dating profiles",
 "/profile":"my account creator profile",
 "/ai":"artificial intelligence motion review",
 "/stats":"statistics analytics",
 "/trust/creators?view=earnings":"monetisation tips rewards payouts",
 "/trust/creators?view=advertise":"campaigns ads advertising",
 "/logistics":"pickup collection delivery planner courier shop groceries shopping call track parcel tracking number quote reference",
 "/insurance":"motor car home business van claims quotes reference renewal excess landlord travel fleet",
 "/browser":"kinseso browser google bing duckduckgo news images videos search articles tabs bookmarks internet web",
 "/trust/creators":"community feed social posts wall social networking",
 "/trust/creators?view=friends":"messages chat inbox community chat friend messages",
 "/trust/app/evidence":"cloud recordings footage vault automatic backup memory card microSD SD USB phone dash cam files import",
 "/trust/app/live":"camera dashcam driving gps video",
 "/trust/app/settings":"notifications alerts",
 "/payments":"pay subscription card invoice stripe",
 "/trust/creators?view=live":"voice video streaming broadcast",
 "/trust/creators?view=design":"creative studio media creator tools editor photo video",
 "/crypto":"wallet exchange paper trading bots investment simulator bitcoin ethereum",
 "/kinseso-token":"demo loyalty points rewards badge",
 "/arrival-partners":"airline airport seaport travel partner integration sandbox",
 "/marketplace":"shopping shop basket seller budget estimate crypto payments goods services orders quote reference",
 "/trust/app/incidents":"reports claims evidence"
}
const entries=groups.flatMap(([, ,items])=>items.map(([label,url])=>({label,url})))
export function servicePath(path:string,view:string|null){
 if(path!=="/trust/creators")return path
 if(view==="profile")return "/profile"
 const target=path+"?view="+view
 return entries.some(entry=>entry.url===target)?target:path
}
// Leave editorial page titles in place. Use only known directory labels in
// the browser tab, never free text from account or search parameters.
function ServiceTitle(){
 const path=servicePath(usePathname(),useSearchParams().get("view"))
 useEffect(()=>{
  const service=entries.find(e=>e.url===path)
  if(!service)return
  const title=service.label+" | Kinseso Vision"
  // Next can restore the generic layout title after a static page hydrates.
  const apply=()=>{if(document.title==="Kinseso Vision")document.title=title}
  const watcher=new MutationObserver(apply)
  watcher.observe(document.head,{childList:true,subtree:true,characterData:true})
  apply()
  return ()=>{
   watcher.disconnect()
   if(document.title===title)document.title="Kinseso Vision"
  }
 },[path])
 return null
}
export function cleanPins(value:unknown):string[]{
 if(!Array.isArray(value))return []
 return [...new Set(value.filter(path=>entries.some(item=>item.url===path)))].slice(0,6)
}
export function matchesSearch(text:string,query:string){
 const normal=(s:string)=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()
 const words=normal(query)
 const source=normal(text)
 return !query.trim()||!!words&&words.split(" ").every(w=>source.includes(w))
}
export function Directory({compact=false,art,intro,welcome}:{welcome?:React.ReactNode,compact?:boolean,intro?:React.ReactNode,art?:React.ReactNode}){
 const {prefs}=useDisplayPreferences();
 const tr=(text:string,path?:string)=>translated(prefs.language,text,path);
 const loc=(text:string,path?:string)=>localized(prefs.language,text,path); const labelsId=useId();
 const [q,search]=useState("");
 const [current,mark]=useState("")
 useEffect(()=>{
  const sync=()=>mark(servicePath(location.pathname,new URLSearchParams(location.search).get("view")))
  sync()
  window.addEventListener("popstate",sync)
  document.addEventListener("toggle",sync,true)
  return ()=>{window.removeEventListener("popstate",sync);document.removeEventListener("toggle",sync,true)}
 },[])
 const {data,status}=useSession()
 const user=(data?.user as {id?:string})?.id
 const key=status==="loading"||status==="authenticated"&&!user?"":"kv.pins.1."+(user||"guest")
 const [use,filterUse]=useState<string|null>(null)
 const [category,choose]=useState<string | null>(null)
 const [saved,update]=useState<{key:string;paths:string[];temporary:boolean}>({key:"",paths:[],temporary:false})
 const pins=saved.key===key?saved.paths:[]
 useEffect(()=>{
  if(!key)return
  try{update({key,paths:cleanPins(JSON.parse(sessionStorage.getItem(key)||"[]")),temporary:false})}
  catch{update({key,paths:[],temporary:true})}
  function sync(event:Event){
   const detail=(event as CustomEvent).detail
   if(detail?.key===key)update({key,paths:cleanPins(detail.paths),temporary:!!detail.temporary})
  }
  window.addEventListener("kv:pins",sync)
  return ()=>window.removeEventListener("kv:pins",sync)
 },[key])
 function save(paths:string[]){
  let temporary=false
  try{if(paths.length)sessionStorage.setItem(key,JSON.stringify(paths));else sessionStorage.removeItem(key)}
  catch{temporary=true}
  window.dispatchEvent(new CustomEvent("kv:pins",{detail:{key,paths,temporary}}))
 }
 const shown=groups.map(([name,icon,items])=>({name,icon,items:items.filter(([label,path])=>
   (!use||serviceInfo[path][0]===use)&&(!category||category===name)&&matchesSearch([name,tr(name),label,tr(label,path),path,aliases[path],serviceInfo[path][1]].join(" "),q))})).filter(g=>g.items.length)
 const count=shown.reduce((n,g)=>n+g.items.length,0)
 return <section className="kv-dir">
 {!compact&&welcome}
 {!compact&&<div className="kv-intro"><div>
 {welcome?<h2>Explore the pilot</h2>:<h1>Explore Kinseso</h1>}
 <p>Use sample content only. Trading and orders are simulated. Live checkout is closed. Insurance tools cannot issue cover.</p><div className="kv-actions">
 <a href="/#welcome">Watch the tour <ArrowUpRight size={18}/></a><a href="/trust/demo">Watch TrustCloud videos <ArrowUpRight size={18}/></a><a href="/studio/local">AI Creative Pilot <ArrowUpRight size={18}/></a><a href="/test-centre">Test every menu <ArrowUpRight size={18}/></a><a href="/trust/app/dashboard">Open TrustCloud <ArrowUpRight size={18}/></a></div></div>{art}</div>}
 {!compact&&!q&&!category&&!use&&intro}
 {!!pins.length&&<div className="kv-pinned">
  <div><strong>Shortcuts · {pins.length}/6</strong> <button onClick={()=>save([])}>Clear shortcuts</button></div>
  <nav aria-label="Pinned services">{pins.map(path=>{const name=loc(entries.find(x=>x.url===path)?.label||path,path);return <a key={path} href={path}><span lang={name.lang}>{name.text}</span></a>})}</nav>
 </div>}
 <div className="kv-find" id={compact?undefined:"all-apps"}><Search aria-hidden="true" size={19}/><input type="search" maxLength={150} placeholder="Find an app or service" aria-label="Find an app or service" value={q} onChange={e=>search(e.target.value)} onKeyDown={e=>{
  if(e.key==="Enter"&&!e.nativeEvent.isComposing&&shown.length===1&&shown[0].items.length===1)location.assign(shown[0].items[0][1])
 }}/>{q&&<button type="button" onClick={e=>{e.currentTarget.parentElement?.querySelector("input")?.focus();search("")}}>Clear</button>}</div>
 <div className="kv-filter">
  <select aria-label="Service category" value={category||""} onChange={e=>choose(e.target.value)}>
   <option value="">All categories</option>{groups.map(([name])=>{const label=loc(name);return <option key={name} value={name} lang={label.lang}>{label.text}</option>})}
  </select>
  <select aria-label="Service type" value={use||""} onChange={e=>filterUse(e.target.value)}>
   <option value="">All service types</option>{uses.map(kind=><option key={kind} value={kind}>{kind}</option>)}
  </select>
  {(use||category)&&<button type="button" className="kv-reset" onClick={()=>{filterUse("");choose("")}}>Reset filters</button>}
  <small aria-live="polite">{saved.key===key&&saved.temporary?"Shortcuts are available on this page only.":pins.length===6?"Six shortcuts saved. Unpin one to add another.":"Star up to six services for this tab."}</small>
 </div>
 <div className="flex items-center justify-between flex-wrap"><small role="status">{count} {count===1?"service":"services"}</small>
 <button type="button" className="text-teal-200" onClick={e=>{
  const dropdown=e.currentTarget.closest("details")
  if(dropdown)dropdown.open=false
  window.dispatchEvent(new Event("kinseso:open-chat"))
 }}>Chat with Kinseso</button></div><div className="kv-grid">{shown.map(({name,icon:Icon,items})=><section key={name}><h2><Icon size={20} aria-hidden="true"/><span lang={loc(name).lang}>{loc(name).text}</span></h2>
 {items.map(([title,path])=>{const label=loc(title,path),id=labelsId+"-"+entries.findIndex(entry=>entry.url===path);return <div key={path} className="kv-service"><a aria-current={current===path?"page":undefined} className="aria-[current=page]:bg-teal-900 aria-[current=page]:font-bold" href={path} aria-labelledby={id+"-title"} aria-describedby={id+"-kind "+id+"-hint"}>
    <span className="kv-entry"><span id={id+"-title"} lang={label.lang}>{label.text}</span><span id={id+"-hint"} className="kv-hint" lang="en">{serviceInfo[path][1]}</span></span>
    <span id={id+"-kind"} className="kv-kind" lang="en" data-kind={serviceInfo[path][0]}>{serviceInfo[path][0]}</span></a>
  <button type="button" aria-labelledby={id+"-pin "+id+"-title"} aria-pressed={pins.includes(path)}
   disabled={!key||saved.key!==key||pins.length===6&&!pins.includes(path)}
   onClick={()=>save(pins.includes(path)?pins.filter(p=>p!==path):[...pins,path])}>
   <span id={id+"-pin"} className="sr-only" lang="en">Pin / unpin:</span>
   <Star aria-hidden="true" size={18} fill={pins.includes(path)?"currentColor":"none"}/>
  </button></div>})}</section>)}</div>
 {!shown.length&&<p>No services match. <button onClick={()=>{search("");choose("");filterUse("")}}>Clear search</button></p>}
 </section>
}
export function returnTarget(path:string){
 return groups.some(([, ,items])=>items.some(([,url])=>url===path))||["/matchmaking","/trust/app/billing","/test-centre","/trust/creators?view=profile","/dating?tab=connections"].includes(path)?path:"/"
}
export function Launcher(){
 const {prefs}=useDisplayPreferences();
 useEffect(()=>{
  function remember(e:MouseEvent){
   const a=e.target instanceof Element?e.target.closest("a"):null
   if(!a||a.origin!==location.origin||!["/login","/register"].includes(a.pathname)||["/login","/register"].includes(location.pathname))return
   const path=returnTarget(location.pathname+location.search)
   try{sessionStorage.setItem("kv.return",JSON.stringify({path:path==="/"?returnTarget(location.pathname):path,time:Date.now()}))}catch{}
  }
  document.addEventListener("click",remember,true)
  return ()=>document.removeEventListener("click",remember,true)
 },[])
 useEffect(()=>{
 function close(e:Event){
 if(e instanceof KeyboardEvent && (e.ctrlKey||e.metaKey)&&e.key==="/"&&!e.repeat){
  const launcher=document.querySelector<HTMLDetailsElement>("details.kv-launch")
  if(launcher && !document.querySelector('dialog[open],[aria-modal="true"]')){
   e.preventDefault()
   document.querySelectorAll<HTMLDetailsElement>("header.kv-top > details[open]").forEach(d=>{if(d!==launcher)d.open=false})
   launcher.open=true
   const field=launcher.querySelector<HTMLInputElement>('input[type="search"]')
   field?.focus()
   field?.select()
  }
  return
 }
 if(e instanceof KeyboardEvent && e.key!=="Escape")return
 document.querySelectorAll<HTMLDetailsElement>("header details[open],details.kv-launch[open]").forEach(d=>{
 if(e instanceof KeyboardEvent || !d.contains(e.target as Node)){
 d.open=false
 if(e instanceof KeyboardEvent)d.querySelector("summary")?.focus()
 }
 })
 }
 document.addEventListener("keydown",close)
 document.addEventListener("pointerdown",close)
 return ()=>{document.removeEventListener("keydown",close);document.removeEventListener("pointerdown",close)}
 },[])
 return <><Suspense fallback={null}><ServiceTitle/></Suspense><details className="kv-launch" onBlur={e=>{
  if(e.relatedTarget instanceof Node&&!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false
 }}><summary title="All apps (Ctrl+/ or Command+/)" aria-keyshortcuts="Control+/ Meta+/"><LayoutGrid size={18} aria-hidden="true"/> <span lang={localized(prefs.language,"All apps").lang}>{localized(prefs.language,"All apps").text}</span></summary><div><Directory compact/></div></details></>
}

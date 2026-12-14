"use client";
import {useState,useEffect} from "react";
import {useSession} from "next-auth/react";
import {ArrowUpRight,Search,LayoutGrid,Shield,Users,Wallet,Compass,Briefcase,Info} from "lucide-react";
export const groups = [
  ["TrustCloud",Shield,[
    ["Dashboard","/trust/app/dashboard"],["Devices","/trust/app/devices"],["SecureStream • record & trip GPS","/trust/app/live"],["Cloud & evidence vault","/trust/app/evidence"],["KSEE • incidents","/trust/app/incidents"],["ArrivalID","/trust/app/arrival-id"],["ArrivalID • partner preview","/arrival-partners"],["Gateway","/trust/app/gateway"],["Settings & alerts","/trust/app/settings"]]],
  ["Social & creators",Users,[
    ["Social Hub","/trust/creators"],["AI Creative Pilot","/studio/local"],["Friends & messages","/trust/creators?view=friends"],["Creator design studio","/trust/creators?view=design"],["Calls & broadcasts","/trust/creators?view=live"],["My profile","/profile"],["Saved posts","/trust/creators?view=saved"],["Blog & video guides","/blog"],["Kinseso Dating","/dating"],["Discover profiles","/match"]]],
  ["Money & campaigns",Wallet,[
    ["Crypto terminal","/crypto"],["Kinseso Token • concept","/kinseso-token"],["Payments & billing","/payments"],["My earnings","/trust/creators?view=earnings"],["Advertise","/trust/creators?view=advertise"],["Orders","/orders"],["Pricing","/trust/pricing"],["Subscription plans","/pricing"]]],
  ["Explore",Compass,[
    ["Health • wellbeing journal","/health"],["Food","/food"],["Beauty","/beauty"],["Salon","/salon"],["Fashion","/fashion"],["Browser • web search","/browser"],["Map • route planner","/map"]]],
  ["Business & AI",Briefcase,[
    ["Marketplace","/marketplace"],["Insurance • compare cover","/insurance"],["Shopping Call • Logistics","/logistics"],["AI • incident review","/ai"],["Business analytics","/analytics"],["Statistics • my activity","/stats"],["Incident reports","/report"]]],
  ["About Kinseso",Info,[
    ["About","/trust/about"],["Privacy","/trust/privacy"],["Demo","/trust/demo"],["Roadmap","/roadmap"],["What’s new","/releases"],["Presentation","/deck"],["Contact","/trust/contact"],["FAQ","/trust/faq"],["Terms","/trust/terms"],["Cookies","/trust/cookies"],["SecureStream overview","/trust/securestream"],["KSEE overview","/trust/ksee"],["Vault overview","/trust/evidence-vault"]]]
] as const;
export const aliases:Record<string,string>={
 "/studio/local":"video editor captions thumbnails storyboard PNG WebM",
 "/analytics":"CSV spreadsheet revenue dashboard reports charts retail healthcare operations",
 "/report":"reports cases export print PDF",
 "/trust/app/dashboard":"device dashboard camera security",
 "/trust/app/arrival-id":"arrival checklist identity",
 "/trust/app/gateway":"partner referrals",
 "/trust/creators?view=saved":"bookmarks favourites",
 "/health":"health hub journal activity sleep energy wellbeing observation diary",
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
 "/logistics":"pickup collection delivery planner courier shop groceries shopping call",
 "/insurance":"motor car home business van claims quotes renewal excess landlord travel fleet",
 "/browser":"google news images videos search articles",
 "/trust/creators":"community feed social posts wall social networking",
 "/trust/creators?view=friends":"messages chat inbox community chat friend messages",
 "/trust/app/evidence":"cloud recordings footage vault",
 "/trust/app/live":"camera dashcam driving gps video",
 "/trust/app/settings":"notifications alerts",
 "/payments":"pay subscription card invoice stripe",
 "/trust/creators?view=live":"voice video streaming broadcast",
 "/trust/creators?view=design":"creative studio media creator tools editor photo video",
 "/crypto":"wallet exchange paper trading bots investment simulator bitcoin ethereum",
 "/kinseso-token":"demo loyalty points rewards badge",
 "/arrival-partners":"airline airport seaport travel partner integration sandbox",
 "/marketplace":"shopping shop basket seller budget estimate crypto payments goods services",
 "/trust/app/incidents":"reports claims evidence"
}
export function Directory({compact=false,art}:{compact?:boolean,art?:React.ReactNode}){
 const [q,search]=useState("");
 const [current,mark]=useState("")
 useEffect(()=>{
  const sync=()=>mark(returnTarget(location.pathname+location.search)==="/"?location.pathname:location.pathname+location.search)
  sync()
  window.addEventListener("popstate",sync)
  document.addEventListener("toggle",sync,true)
  return ()=>{window.removeEventListener("popstate",sync);document.removeEventListener("toggle",sync,true)}
 },[])
 const {data}=useSession();
 const shown=groups.map(([name,icon,items])=>({name,icon,items:items.filter(([label,path])=>q.toLowerCase().trim().split(/\s+/).every(w=>(name+" "+label+" "+path+" "+(aliases[path]||"")).toLowerCase().includes(w)))})).filter(g=>g.items.length);
 const count=shown.reduce((n,g)=>n+g.items.length,0)
 return <section className="kv-dir">
 {!compact&&<div className="kv-intro"><div><small>KINSESO VISION　/　PUBLIC BETA</small>
 <h1>{data?.user?.name?"Welcome, "+data.user.name:"Explore Kinseso"}</h1>
 <p>Use sample content only. Trading and marketplace orders are simulated. See Payments for card availability. Insurance tools cannot issue cover.</p><div className="kv-actions">
 <a href="/studio/local">AI Creative Pilot <ArrowUpRight size={18}/></a><a href="/test-centre">Test every menu <ArrowUpRight size={18}/></a><a href="/trust/app/dashboard">Open TrustCloud <ArrowUpRight size={18}/></a></div></div>{art}</div>}
 <label><Search size={19}/><input type="search" placeholder="Find an app or service" aria-label="Find an app or service" value={q} onChange={e=>search(e.target.value)} onKeyDown={e=>{
  if(e.key==="Enter"&&!e.nativeEvent.isComposing&&shown.length===1&&shown[0].items.length===1)location.assign(shown[0].items[0][1])
 }}/>{q&&<button type="button" onClick={()=>search("")}>Clear</button>}</label>
 <div className="flex items-center justify-between flex-wrap"><small role="status">{count} {count===1?"service":"services"}</small>
 <button type="button" className="text-teal-200" onClick={e=>{
  const dropdown=e.currentTarget.closest("details")
  if(dropdown)dropdown.open=false
  window.dispatchEvent(new Event("kinseso:open-chat"))
 }}>Chat with Kinseso</button></div><div className="kv-grid">{shown.map(({name,icon:Icon,items})=><section key={name}><h2><Icon size={20}/>{name}</h2>
 {items.map(([title,path])=><a key={path} aria-current={current===path?"page":undefined} className="aria-[current=page]:bg-teal-900 aria-[current=page]:font-bold" href={path}>{title}<ArrowUpRight size={15}/></a>)}</section>)}</div>
 {!shown.length&&<p>No services match. <button onClick={()=>search("")}>Clear search</button></p>}
 </section>
}
export function returnTarget(path:string){
 return groups.some(([, ,items])=>items.some(([,url])=>url===path))||["/test-centre","/trust/creators?view=profile","/dating?tab=connections"].includes(path)?path:"/"
}
export function Launcher(){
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
 return <details className="kv-launch"><summary><LayoutGrid size={18}/> All apps</summary><div><Directory compact/></div></details>
}

"use client";
import {useState,useEffect} from "react";
import {useSession} from "next-auth/react";
import {ArrowUpRight,Search,LayoutGrid,Shield,Users,Wallet,Compass,Briefcase,Info} from "lucide-react";
export const groups = [
  ["TrustCloud",Shield,[
    ["Dashboard","/trust/app/dashboard"],["Devices","/trust/app/devices"],["SecureStream • record & trip GPS","/trust/app/live"],["Cloud & evidence vault","/trust/app/evidence"],["KSEE • incidents","/trust/app/incidents"],["ArrivalID","/trust/app/arrival-id"],["Gateway","/trust/app/gateway"],["Settings & alerts","/trust/app/settings"]]],
  ["Social & creators",Users,[
    ["Social Hub","/trust/creators"],["Friends & messages","/trust/creators?view=friends"],["Creator design studio","/trust/creators?view=design"],["Calls & broadcasts","/trust/creators?view=live"],["My profile","/profile"],["Saved posts","/trust/creators?view=saved"],["Blog & video guides","/blog"],["Dating preferences","/dating"],["Sample matches","/match"]]],
  ["Money & campaigns",Wallet,[
    ["Crypto terminal","/crypto"],["Payments & billing","/trust/app/billing"],["My earnings","/trust/creators?view=earnings"],["Advertise","/trust/creators?view=advertise"],["Orders","/orders"],["Pricing","/trust/pricing"]]],
  ["Explore",Compass,[
    ["Health • wellbeing journal","/health"],["Food","/food"],["Beauty","/beauty"],["Salon","/salon"],["Fashion","/fashion"],["Browser • web search","/browser"],["Map • route planner","/map"]]],
  ["Business & AI",Briefcase,[
    ["Marketplace","/marketplace"],["Insurance • compare cover","/insurance"],["Shopping Call • Logistics","/logistics"],["AI • incident review","/ai"],["Statistics • my activity","/stats"]]],
  ["About Kinseso",Info,[
    ["About","/trust/about"],["Privacy","/trust/privacy"],["Demo","/trust/demo"],["Roadmap","/roadmap"],["Presentation","/deck"],["Contact","/trust/contact"],["FAQ","/trust/faq"],["Terms","/trust/terms"],["Cookies","/trust/cookies"],["SecureStream overview","/trust/securestream"],["KSEE overview","/trust/ksee"],["Vault overview","/trust/evidence-vault"]]]
] as const;
export const aliases:Record<string,string>={
 "/logistics":"pickup collection delivery planner courier shop groceries shopping call",
 "/insurance":"motor car home business van claims quotes renewal excess landlord travel fleet",
 "/browser":"google news images videos",
 "/trust/creators":"community feed social posts wall",
 "/trust/creators?view=friends":"messages chat inbox",
 "/trust/app/evidence":"cloud recordings footage vault",
 "/trust/app/live":"camera dashcam driving gps video",
 "/trust/app/settings":"notifications alerts",
 "/trust/app/billing":"pay subscription card invoice stripe",
 "/trust/creators?view=live":"voice video streaming broadcast",
 "/trust/creators?view=design":"media creator tools editor photo video",
 "/crypto":"wallet exchange paper trading bots",
 "/marketplace":"shopping shop basket seller",
 "/trust/app/incidents":"reports claims evidence"
}
export function Directory({compact=false,art}:{compact?:boolean,art?:React.ReactNode}){
 const [q,search]=useState("");
 const {data}=useSession();
 const shown=groups.map(([name,icon,items])=>({name,icon,items:items.filter(([label,path])=>q.toLowerCase().trim().split(/\s+/).every(w=>(name+" "+label+" "+path+" "+(aliases[path]||"")).toLowerCase().includes(w)))})).filter(g=>g.items.length);
 return <section className="kv-dir">
 {!compact&&<div className="kv-intro"><div><small>KINSESO VISION　/　PUBLIC BETA</small>
 <h1>{data?.user?.name?"Welcome, "+data.user.name:"Explore Kinseso"}</h1>
 <p>Use sample content only. Payments, trading and orders are simulated. Insurance tools cannot issue cover.</p><div className="kv-actions">
 <a href="/test-centre">Test every menu <ArrowUpRight size={18}/></a><a href="/trust/app/dashboard">Open TrustCloud <ArrowUpRight size={18}/></a></div></div>{art}</div>}
 <label><Search size={19}/><input type="search" placeholder="Find an app or service" aria-label="Find an app or service" value={q} onChange={e=>search(e.target.value)}/></label>
 <small role="status">{shown.reduce((n,g)=>n+g.items.length,0)} services</small><div className="kv-grid">{shown.map(({name,icon:Icon,items})=><section key={name}><h2><Icon size={20}/>{name}</h2>
 {items.map(([title,path])=><a key={path} href={path}>{title}<ArrowUpRight size={15}/></a>)}</section>)}</div>
 {!shown.length&&<p>No services match. <button onClick={()=>search("")}>Clear search</button></p>}
 </section>
}
export function Launcher(){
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

"use client";
import {useState,useEffect} from "react";
import {useSession} from "next-auth/react";
import {ArrowUpRight,Search,LayoutGrid,Shield,Users,Wallet,Compass,Briefcase,Info} from "lucide-react";
const groups = [
  ["TrustCloud",Shield,[
    ["Dashboard","/trust/app/dashboard"],["Devices","/trust/app/devices"],["SecureStream • record & trip GPS","/trust/app/live"],["Cloud & evidence vault","/trust/app/evidence"],["KSEE • incidents","/trust/app/incidents"],["ArrivalID","/trust/app/arrival-id"],["Gateway","/trust/app/gateway"],["Settings & alerts","/trust/app/settings"]]],
  ["Social & creators",Users,[
    ["Social Hub","/trust/creators"],["Friends & messages","/trust/creators?view=friends"],["Creator design studio","/trust/creators?view=design"],["Calls & broadcasts","/trust/creators?view=live"],["My profile","/profile"],["Saved posts","/trust/creators?view=saved"],["Blog & video guides","/blog"],["Dating","/dating"],["Sample matches","/match"]]],
  ["Money & campaigns",Wallet,[
    ["Crypto terminal","/crypto"],["Payments & billing","/trust/app/billing"],["My earnings","/trust/creators?view=earnings"],["Advertise","/trust/creators?view=advertise"],["Orders","/orders"],["Pricing","/trust/pricing"]]],
  ["Explore",Compass,[
    ["Health","/health"],["Food","/food"],["Beauty","/beauty"],["Salon","/salon"],["Fashion","/fashion"],["Browser • web search","/browser"],["Map","/map"]]],
  ["Business & AI",Briefcase,[
    ["Marketplace","/marketplace"],["Insurance","/insurance"],["Logistics","/logistics"],["AI • incident review","/ai"],["Statistics","/stats"]]],
  ["About Kinseso",Info,[
    ["About","/trust/about"],["Privacy","/trust/privacy"],["Demo","/trust/demo"],["Roadmap","/roadmap"],["Presentation","/deck"],["Contact","/trust/contact"],["FAQ","/trust/faq"],["Terms","/trust/terms"],["Cookies","/trust/cookies"],["SecureStream overview","/trust/securestream"],["KSEE overview","/trust/ksee"],["Vault overview","/trust/evidence-vault"]]]
] as const;
export function Directory({compact=false}:{compact?:boolean}){
 const [q,search]=useState("");
 const {data}=useSession();
 const shown=groups.map(([name,icon,items])=>({name,icon,items:items.filter(([label,path])=>(name+" "+label+" "+path).toLowerCase().includes(q.toLowerCase().trim()))})).filter(g=>g.items.length);
 return <section className="kv-dir">
 {!compact&&<div className="kv-intro"><div><small>KINSESO VISION　/　DEVELOPMENT PREVIEW</small>
 <h1>{data?.user?.name?"Welcome, "+data.user.name:"All services"}</h1>
 <p>Open a workspace or find a tool. Use test data only. Payments and trades are in test mode.</p></div>
 <a href="/trust/app/dashboard">Open TrustCloud <ArrowUpRight size={18}/></a></div>}
 <label><Search size={19}/><input type="search" placeholder="Find an app or service" aria-label="Find an app or service" value={q} onChange={e=>search(e.target.value)}/></label>
 <small role="status">{shown.reduce((n,g)=>n+g.items.length,0)} services</small><div className="kv-grid">{shown.map(({name,icon:Icon,items})=><section key={name}><h2><Icon size={20}/>{name}</h2>
 {items.map(([title,path])=><a key={path} href={path}>{title}<ArrowUpRight size={15}/></a>)}</section>)}</div>
 {!shown.length&&<p>No services match. Try a shorter name.</p>}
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

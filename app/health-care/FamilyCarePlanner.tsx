"use client"
import {useRef,useState} from "react"
import {settings,regions,needs,matches,weeklyHours,type Setting,type Region,type Need} from "./family-care-planner"
import styles from "./FamilyCarePlanner.module.css"
export default function FamilyCarePlanner(){
 const [step,setStep]=useState(0),[setting,choose]=useState<Setting>("Home visits"),[region,setRegion]=useState<Region>(regions[0]),[selected,setNeeds]=useState<Need[]>([])
 const [minutes,setMinutes]=useState(60),[visits,setVisits]=useState(7),[time,setTime]=useState("Morning"),[team,setTeam]=useState("Regular visiting team")
 const [length,setLength]=useState("Short stay"),[start,setStart]=useState("Within a month"),[room,setRoom]=useState("No preference"),[provider,setProvider]=useState("")
 const heading=useRef<HTMLHeadingElement>(null)
 function go(n:number){setStep(n);requestAnimationFrame(()=>heading.current?.focus())}
 function clear(){choose("Home visits");setRegion(regions[0]);setNeeds([]);setMinutes(60);setVisits(7);setTime("Morning");setTeam("Regular visiting team");setLength("Short stay");setStart("Within a month");setRoom("No preference");setProvider("");go(0)}
 const options=matches(setting,region,selected)
 const providerName=options.find(p=>p.id===provider)?.name
 const select=(label:string,value:string,values:readonly string[],change:(v:string)=>void)=><label>{label}<select aria-label={label} value={value} onChange={e=>change(e.target.value)}>{values.map(v=><option key={v}>{v}</option>)}</select></label>
 return <section className={styles.card} aria-label="Family care enquiry planner (fictional preview)">
 <small>CARE MARKETPLACE · FICTIONAL PREVIEW</small>
 <h2>Find the right kind of care</h2>
 <p>Explore a fictional care request, compare example providers and review your preferences. Nothing here is sent or saved, and these providers are not real listings. This is not emergency support, clinical assessment, advice or a booking.</p>
 <ol className={styles.steps}>{["Care type","Preferences","Example providers","Review"].map((label,i)=><li key={label} aria-current={step===i?"step":undefined}>{i+1}. {label}</li>)}</ol>
 <h3 tabIndex={-1} ref={heading}>{["Choose a care setting","Set your delivery preferences","Compare fictional providers","Review your example enquiry"][step]}</h3>
 {step===0&&<fieldset><legend>Care setting</legend>{settings.map(s=><label key={s}><input type="radio" name="family-setting" checked={setting===s} onChange={()=>{choose(s);setProvider("")}}/>{s}</label>)}</fieldset>}
 {step===1&&<>
 {select("Example UK region",region,regions,v=>{setRegion(v as Region);setProvider("")})}
 <fieldset><legend>Optional nonclinical support preferences</legend>{needs.map(n=><label key={n}><input type="checkbox" checked={selected.includes(n)} onChange={e=>{setNeeds(e.target.checked?[...selected,n]:selected.filter(x=>x!==n));setProvider("")}}/>{n}</label>)}</fieldset>
 {setting==="Home visits"?<div className={styles.grid}>
 {select("Minutes per visit",String(minutes),["30","60","90","120"],v=>setMinutes(Number(v)))}
 {select("Visits per week",String(visits),["1","2","3","5","7","14"],v=>setVisits(Number(v)))}
 {select("Preferred visit time",time,["Morning","Afternoon","Evening","Flexible"],setTime)}
 {select("Visiting team preference",team,["Regular visiting team","Flexible visiting team","No preference"],setTeam)}
 <p role="status">Illustrative weekly visiting hours: {weeklyHours(minutes,visits)}</p>
 </div>:<div className={styles.grid}>
 {select("Residential placement duration",length,["Short stay","Long-term placement","Not decided"],setLength)}
 {select("Preferred placement start",start,["Within a month","Within three months","Flexible"],setStart)}
 {select("Room preference",room,["No preference","Private room preference"],setRoom)}
 </div>}
 </>}
 {step===2&&<><p>These examples match only the selected setting, region and all requested support categories. This does not assess suitability, availability or quality.</p>
 <fieldset><legend>Choose one fictional provider, or none</legend><label><input type="radio" name="example-provider" checked={!providerName} onChange={()=>setProvider("")}/>No provider selected</label>
 {options.map(p=><label key={p.id}><input type="radio" name="example-provider" checked={provider===p.id} onChange={()=>setProvider(p.id)}/><span>{p.name}<br/><small>{p.needs.join(" · ")}</small></span></label>)}</fieldset>
 {!options.length&&<p role="status">No fictional matches. Edit preferences or continue without selecting.</p>}</>}
 {step===3&&<><dl><dt>Care setting and region</dt><dd>{setting} · {region}</dd><dt>Support preferences</dt><dd>{selected.join(", ")||"None specified"}</dd><dt>Delivery preferences</dt><dd>{setting==="Home visits"?minutes+" minutes per visit · "+visits+" visits per week · "+weeklyHours(minutes,visits)+" weekly hours · "+time+" · "+team:length+" · "+start+" · "+room}</dd><dt>Provider</dt><dd>{providerName||"None selected"}</dd></dl>
 <p>Future real enquiries would require verified providers, an appropriate needs assessment and separately reviewed permission to share any personal information. This demonstration neither contacts nor books anyone.</p><button type="button" onClick={()=>go(1)}>Edit preferences</button></>}
 <div className={styles.actions}>{step>0&&<button type="button" onClick={()=>go(step-1)}>Back</button>}{step<3&&<button type="button" onClick={()=>go(step+1)}>Continue</button>}<button type="button" onClick={clear}>Cancel and clear</button></div>
 </section>
}

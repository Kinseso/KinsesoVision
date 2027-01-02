"use client"
import {createContext,useContext,useEffect,useState,useRef,type ReactNode} from "react"
import {defaults,sanitize,languages,regions,currencies,storageKey,localized,formatExample,countryDisplay,type Preferences} from "./lib/display-preferences"
import {Globe} from "lucide-react"

const Context=createContext<{prefs:Preferences;save:(prefs:Preferences)=>void;ready:boolean;temporary:boolean}>({prefs:defaults,save:()=>{},ready:false,temporary:false})
export function GlobalDisplayProvider({children}:{children:ReactNode}){
 const [prefs,setPrefs]=useState(defaults),[ready,setReady]=useState(false),[temporary,setTemporary]=useState(false)
 useEffect(()=>{
  function read(){
   try{setPrefs(sanitize(JSON.parse(localStorage.getItem(storageKey)||"null")));setTemporary(false)}
   catch{setPrefs(defaults);setTemporary(true)}
   setReady(true)
  }
  read()
  function sync(e:StorageEvent){if(e.key===storageKey||e.key===null)read()}
  window.addEventListener("storage",sync)
  return ()=>window.removeEventListener("storage",sync)
 },[])
 function save(value:Preferences){
  const next=sanitize(value)
  setPrefs(next)
  try{localStorage.setItem(storageKey,JSON.stringify(next));setTemporary(false)}
  catch{setTemporary(true)}
 }
 return <Context.Provider value={{prefs,save,ready,temporary}}>{children}</Context.Provider>
}
export function useDisplayPreferences(){return useContext(Context)}
export function GlobalDisplayControl(){
 const {prefs,save,ready,temporary}=useDisplayPreferences()
 const detail=useRef<HTMLDetailsElement>(null)
 function close(){if(detail.current){detail.current.open=false;detail.current.querySelector("summary")?.focus()}}
 useEffect(()=>{
  const panel=detail.current
  if(!panel)return
  const header=panel.parentElement
  function toggle(event:Event){
   const opened=event.target
   if(!(opened instanceof HTMLDetailsElement)||!opened.open||opened.parentElement!==header)return
   if(opened===panel)header?.querySelectorAll<HTMLDetailsElement>(":scope > details[open]").forEach(sibling=>{if(sibling!==panel)sibling.open=false})
   else panel!.open=false
  }
  document.addEventListener("toggle",toggle,true)
  return ()=>document.removeEventListener("toggle",toggle,true)
 },[])
 const example=formatExample(prefs)
 return <details ref={detail} className="kv-display relative shrink-0" onKeyDown={event=>{
   if(event.key==="Escape"&&detail.current?.open){event.preventDefault();event.stopPropagation();close()}
 }}>
  <summary className="kv-display-summary cursor-pointer flex items-center gap-1 min-h-11 rounded-lg bg-slate-800 px-3 py-2" title="Display language, country and currency" aria-label={"Display preferences: "+prefs.language.toUpperCase()+" "+prefs.currency}>
   <Globe size={17} aria-hidden="true"/><span>{prefs.language.toUpperCase()} · {prefs.currency}</span>
  </summary>
  <div className="absolute right-0 top-full z-50 mt-2 max-h-[65dvh] overflow-auto bg-slate-900 text-white border border-slate-500 rounded-xl p-4 grid gap-3 w-80 max-w-[calc(100vw-2rem)]">
   <div className="flex justify-between items-center gap-2"><h2 className="font-bold">Display preferences</h2><button type="button" className="rounded border border-white min-h-11 px-3" onClick={close}>Close</button></div>
   <p className="text-sm">Menu labels only are translated. Other pages and safety information may remain in English.</p>
   <label className="grid gap-1">Language / Taal / Språk / Langue / Idioma
    <select className="rounded bg-slate-950 border border-slate-400 min-h-11 p-2" value={prefs.language} disabled={!ready}
      onChange={e=>save(sanitize({...prefs,language:e.target.value}))}>
     {Object.entries(languages).map(([code,name])=><option key={code} value={code} lang={code}>{name}</option>)}
    </select>
   </label>
   <label className="grid gap-1">Display country or region
    <select className="rounded bg-slate-950 border border-slate-400 min-h-11 p-2" value={prefs.region} disabled={!ready}
      onChange={e=>save(sanitize({...prefs,region:e.target.value}))}>
     {regions.map(code=>{const name=countryDisplay(code,prefs.language);return <option key={code} value={code} lang={name.lang}>{name.text}</option>})}
    </select>
   </label>
   <label className="grid gap-1">Display currency
    <select className="rounded bg-slate-950 border border-slate-400 min-h-11 p-2" value={prefs.currency} disabled={!ready}
      onChange={e=>save(sanitize({...prefs,currency:e.target.value}))}>
     {currencies.map(code=><option key={code}>{code}</option>)}
    </select>
   </label>
   <p className="text-sm">This is formatting only, not a price or currency conversion. Payment amounts and currency remain as shown by the actual checkout provider. Country choice does not change your account access, legal residency or service eligibility.</p>
   <output aria-live="polite" className="text-sm text-teal-200">
    Example: <span lang={example.lang}>{example.number} · {example.date}</span>
   </output>
   <p role="status" className="text-xs">{!ready?"Loading preferences…":temporary?"Browser storage is unavailable. Preferences stay on this page.":"Saved in this browser, not in your account."}</p>
   <button type="button" disabled={!ready} className="rounded border border-white min-h-11 p-2 text-left" onClick={()=>save(defaults)}>Reset display preferences</button>
  </div>
 </details>
}
const links=[["Marketplace","/marketplace"],["TrustCloud","/trust/app/dashboard"],["Social Hub","/trust/creators"],["Crypto","/crypto"],["Payments","/payments"]] as const
export function GlobalNavigation(){
 const {prefs}=useDisplayPreferences()
 return <nav aria-label="Main navigation">{links.map(([label,path])=>{const name=localized(prefs.language,label);return <a key={path} href={path} lang={name.lang}>{name.text}</a>})}</nav>
}
export function GlobalBrowserLink(){
 const {prefs}=useDisplayPreferences()
 const name=localized(prefs.language,"Browser")
 return <a href="/browser" className="kv-browser-link"><Globe size={17} aria-hidden="true"/><span lang={name.lang}>{name.text}</span></a>
}

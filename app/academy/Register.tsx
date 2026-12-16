"use client"
import {useEffect,useState} from "react"
import {classes,percent,read,register} from "./attendance"
export default function Register({f}:{f:boolean}){
 const [rows,set]=useState<string[][]>([])
 const [error,warn]=useState(false)
 useEffect(()=>{
  function refresh(){
   try{
    set(classes.flatMap(id=>{
     const e=read(id)
     return e?[[id,e.date,String(percent(e)),percent(e)>=80?"yes":"no"]]:[]
    }))
   }catch{warn(true)}
  }
  refresh()
  window.addEventListener("attendance",refresh)
  window.addEventListener("storage",refresh)
  return ()=>{window.removeEventListener("attendance",refresh);window.removeEventListener("storage",refresh)}
 },[])
 return <details className="space-y-3">
  <summary className="cursor-pointer">{f?"Présences":"Attendance"} · {rows.filter(r=>r[3]==="yes").length} / {classes.length}</summary>
  <p>{f?"80 % de vidéo visionnée au premier plan. Historique partagé dans ce navigateur, sans vérification d’identité.":"Watch 80% of a class with this tab visible. This browser shares one watch record across users. It does not verify identity."}</p>
  {error&&<p role="alert">{f?"Stockage indisponible":"Browser storage unavailable"}</p>}
  {rows.map(([id,date,p,ok])=><p key={id}>{id} · {new Date(date).toLocaleString(f?"fr":"en-GB")} · {p}% {ok==="yes"?(f?"Présent":"Attended"):""}</p>)}
  {!!rows.length&&<div className="flex flex-wrap gap-4">
   <a className="underline" download="Kinseso-attendance.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent("class,last_view_utc,percent,attended\r\n"+rows.map(r=>r.join(",")).join("\r\n"))}>{f?"Exporter":"Download attendance"} · CSV</a>
   <button onClick={()=>{
    if(!confirm(f?"Effacer les présences sur cet appareil ?":"Clear attendance on this browser?"))return
    try{classes.forEach(id=>localStorage.removeItem(register+id));window.dispatchEvent(new Event("clear-watch"));set([])}catch{warn(true)}
   }}>{f?"Effacer":"Clear attendance"}</button>
  </div>}
 </details>
}

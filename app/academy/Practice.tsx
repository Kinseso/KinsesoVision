"use client"
import {useState,useEffect,useRef} from "react"
import {steps,learnerName} from "./challenges"
const action="rounded-xl px-4 py-3 bg-teal-200 text-slate-950 font-semibold disabled:opacity-50"
export function Practice({id,f,pass,done}:{id:number;f:boolean;pass:()=>void;done:boolean}){
 const [next,set]=useState(1),[error,warn]=useState(false)
 const task=steps[id][f?1:0]
 return <section className="p-5 space-y-3 rounded-2xl bg-indigo-950">
  <h3 className="font-bold">{f?"Défi pratique":"Practice challenge"} {done?"✓":""}</h3>
  <p>{task[0]}</p>
  <p>{f?"Choisis les étapes dans l’ordre.":"Choose the steps in order."}</p>
  <ol className="list-decimal pl-6">{task.slice(1,next).map(t=><li key={t}>{t}</li>)}</ol>
  <div className="flex flex-wrap gap-2">{[[2,3,1],[3,1,2],[2,1,3],[3,2,1]][id%4].filter(k=>k>=next).map(k=>
   <button key={k} className={action} onClick={()=>{
    warn(k!==next)
    if(k===next){set(next+1);if(next===3)pass()}
   }}>{task[k]}</button>)}</div>
  <p role="status">{error?(f?"Essaie une autre étape.":"Try a different step."):next===4?(f?"Défi réussi !":"Challenge passed!"):(f?"Étape ":"Step ")+next+" / 3"}</p>
  {next>1&&<button className="underline py-2" onClick={()=>{set(1);warn(false)}}>{f?"Recommencer":"Practise again"}</button>}
 </section>
}

export function Completion({f,pro=false}:{f:boolean;pro?:boolean}){
 const [name,set]=useState(""),[failed,warn]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null)
 const display=learnerName(name)
 useEffect(()=>{
  const c=canvas.current?.getContext("2d")
  if(!c){warn(true);return}
  c.fillStyle="#fbfaf4";c.fillRect(0,0,1800,1272)
  c.strokeStyle="#102a43";c.lineWidth=22;c.strokeRect(32,32,1736,1208)
  c.strokeStyle="#b08841";c.lineWidth=3;c.strokeRect(66,66,1668,1140)
  c.textAlign="center"
  function line(text:string,y:number,size:number,color="#102a43",serif=false){
   if(!c)return
   c.fillStyle=color;c.font="bold "+size+"px "+(serif?"Georgia, serif":"sans-serif");c.fillText(text,900,y,1500)
  }
  line("K I N S E S O    A C A D E M Y",183,44,"#00685c")
  line(f?"Certificat de fin de parcours":"Certificate of Completion",348,104,"#102a43",true)
  line(f?"Décerné à":"Presented to",468,38)
  line(display||(f?"Ton prénom":"Your name"),608,96,"#00685c",true)
  c.fillStyle="#b08841";c.fillRect(360,650,1080,4)
  line(pro?(f?"Analyse professionnelle":"Professional analytics"):f?"Informatique, intelligence artificielle et analyse de données":"Computer Studies, AI and Data Analytics",775,54)
  line(pro?(f?"3 ateliers · SQL, IA et tests A/B":"3 labs · SQL, AI and A/B testing"):f?"12 leçons   •   12 défis pratiques   •   12 quiz réussis":"12 lessons   •   12 practical challenges   •   12 quizzes passed",865,38)
  line((f?"Émis le ":"Issued ")+new Date().toLocaleDateString(f?"fr-FR":"en-GB",{dateStyle:"long"}),1010,38)
  line(f?"Formation autonome non accréditée   •   Identité non vérifiée":"Non-accredited self-study   •   Identity unverified",1110,31,"#334d61")
 },[display,f,pro])
 function download(){
  canvas.current?.toBlob(blob=>{
   if(!blob){warn(true);return}
   const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="Kinseso-Academy.png";a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
 }
 return <section id={pro?"advanced-completion":"completion"} className="bg-slate-900 rounded-3xl p-5 space-y-4 scroll-mt-24">
  <h2 className="text-2xl font-bold">{f?"Certificat de fin de parcours":"Certificate of Completion"}</h2>
  <p>{f?"Formation autonome sans accréditation. Utilise un prénom ou un pseudonyme. Le nom reste sur cet appareil.":"This self-study certificate carries no accreditation or identity verification. Use a first name or nickname. Your name stays on this device."}</p>
  <label className="block">{f?"Nom sur le certificat":"Certificate name"}<input autoComplete="off" maxLength={50} value={name} onChange={e=>set(e.target.value)} className="block mt-2 w-full bg-slate-950 border rounded-xl p-3"/></label>
  <canvas ref={canvas} width="1800" height="1272" className="w-full max-w-2xl" aria-label={(f?"Aperçu du certificat ":"Certificate preview ")+display}/>
  <button className={action} disabled={!display||failed} onClick={download}>{f?"Télécharger le certificat":"Download certificate"} · PNG</button>
  {failed&&<p role="alert">{f?"Téléchargement impossible. Essaie un autre navigateur.":"Unable to create the certificate. Try another browser."}</p>}
 </section>
}

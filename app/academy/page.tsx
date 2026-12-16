"use client"
import {Practice,Completion} from "./Practice"
import {completed} from "./challenges"
import Professional,{names} from "./Professional"
import Register from "./Register"
import {foundation} from "./attendance"
import Film from "./Film"
import {useEffect,useState} from "react"
import {en,fr,correct,classify,lookup,calculate} from "./course"
import {Cpu,BrainCircuit,ChartColumn,FlaskConical,CheckCircle2,GraduationCap} from "lucide-react"
const key="kinses.academy.progress.1"
const box="rounded-3xl border border-slate-700 bg-slate-900 p-5 space-y-4"
const action="rounded-xl bg-teal-200 text-slate-950 font-semibold px-4 py-3"
function Lab({f}:{f:boolean}){
 const [melon,set]=useState(900),[fruit,weigh]=useState(400)
 const prediction=classify(5,melon,fruit)
 return <section className={box}>
  <h3 className="font-bold">{f?"Laboratoire · plus proche voisin":"Lab · nearest neighbour"}</h3>
  <p>{f?"Exemple fixe · raisin de 5 g":"Fixed training example · grape at 5 g"}</p>
  <label className="block">{f?"Melon d’entraînement":"Training melon"} · {melon} g<input type="range" min="200" max="1200" className="block w-full accent-teal-300 h-10" value={melon} onChange={e=>set(+e.target.value)}/></label>
  <label className="block">{f?"Fruit à tester":"Test fruit"} · {fruit} g<input type="range" min="1" max="1200" className="block w-full accent-teal-300 h-10" value={fruit} onChange={e=>weigh(+e.target.value)}/></label>
  <output className="block text-teal-200">{f?"Prédiction":"Prediction"} · {prediction==="tie"?(f?"égalité":"tie"):prediction==="grape"&&f?"raisin":prediction}</output>
  <p>{f?"Écart avec le raisin":"Distance to grape"} · {Math.abs(5-fruit)} g &nbsp; / &nbsp; {f?"Écart avec le melon":"Distance to melon"} · {Math.abs(melon-fruit)} g</p>
 </section>
}
function Project({id,f}:{id:number,f:boolean}){
 const [entries,write]=useState(()=>[[12,60,15,100],[12,10,18,22],[8,2,4]][id-9].map(String))
 const labels=(f?[["Inscriptions A","Visites A","Inscriptions B","Visites B"],["Prévision A","Résultat A","Prévision B","Résultat B"],["Indésirables trouvés","Fausses alertes","Indésirables manqués"]]:[["Sign-ups A","Visits A","Sign-ups B","Visits B"],["Prediction A","Actual A","Prediction B","Actual B"],["Spam found","False alarms","Spam missed"]])[id-9]
 const names=(f?[["Club A","Club B"],["Erreur absolue moyenne"],["Précision","Rappel"]]:[["Club A","Club B"],["Mean absolute error"],["Precision","Recall"]])[id-9]
 const result=calculate(id,entries.map(v=>/^\d{1,5}$/.test(v)?Number(v):NaN))
 return <section className={box}>
  <h3 className="font-bold">{f?"Laboratoire de données":"Data lab"}</h3>
  <div className="grid gap-3 sm:grid-cols-2">{labels.map((label,j)=><label key={j} className="block">{label}
   <input inputMode="numeric" maxLength={5} value={entries[j]} className="mt-1 w-full bg-slate-950 border border-slate-500 p-3 rounded-xl" onChange={e=>write(entries.map((v,k)=>k===j?e.target.value:v))}/>
  </label>)}</div>
  <output className="block text-teal-200">{result?result.map((v,j)=><span key={j} className="block">{names[j]} · {v===null?(f?"Non défini":"Undefined"):v.toLocaleString(f?"fr-FR":"en-GB",{maximumFractionDigits:2})+(id===10?"":"%")}</span>):(f?"Entiers de 0 à 10 000. Les inscriptions ne peuvent dépasser les visites.":"Enter whole numbers from 0 to 10,000. Sign-ups cannot exceed visits.")}</output>
 </section>
}

export default function Academy(){
 const [f,language]=useState(false),[i,select]=useState(0),[choice,pick]=useState(-1)
 const [passed,record]=useState<number[]>([]),[local,save]=useState(false)
 const [query,ask]=useState(""),[match,show]=useState(-2)
 const [tasks,mark]=useState<number[]>([])
 const earned=completed(passed,tasks)
 const unfinished=(n:number)=>!passed.includes(n)||!tasks.includes(n)
 function practice(ids:number[]){
  mark(ids)
  try{if(ids.length)localStorage.setItem(key+".practice",JSON.stringify(ids));else localStorage.removeItem(key+".practice")}catch{save(false)}
 }
 const course=f?fr:en, lesson=course[i]
 const [pro,choose]=useState<number|null>(null)
 function go(id:number){choose(null);select(id);pick(-1)}
 useEffect(()=>{
  try{
   const values=JSON.parse(localStorage.getItem(key)||"[]")
   const ids=en.map((_,j)=>j).filter(j=>Array.isArray(values)&&values.includes(j))
   record(ids)
   const extra=JSON.parse(localStorage.getItem(key+".practice")||"[]")
   const work=en.map((_,j)=>j).filter(j=>Array.isArray(extra)&&extra.includes(j))
   mark(work);save(true);select(Math.max(0,en.findIndex((_,j)=>!ids.includes(j)||!work.includes(j))))
  }catch{save(false)}
 },[])
 function update(ids:number[]){
  record(ids)
  try{if(ids.length)localStorage.setItem(key,JSON.stringify(ids));else localStorage.removeItem(key);save(true)}catch{save(false)}
 }
 return <main lang={f?"fr":"en"} className="max-w-6xl mx-auto px-4 py-10 pb-32 space-y-6">
  <header className="rounded-3xl bg-gradient-to-br from-indigo-900 via-slate-900 to-teal-950 border border-indigo-400/40 p-6 space-y-4">
   <div className="flex items-center justify-between flex-wrap gap-3"><GraduationCap size={44} className="text-teal-200"/>
    <select aria-label="Language / Langue" className="bg-slate-950 p-3 rounded-xl" value={f?"fr":"en"} onChange={e=>{language(e.target.value==="fr");ask("");show(-2)}}><option value="en">English</option><option value="fr">Français</option></select>
   </div>
   <h1 className="text-4xl font-bold">Kinseso Academy</h1>
   <p>{f?"Débutant · 4 parcours · 12 leçons. Réussis les quiz et les défis pour obtenir ton certificat.":"Beginner · 4 paths · 12 lessons. Pass every quiz and practice challenge to unlock your self-study certificate."}</p>
   <div className="flex gap-4 items-center"><progress className="accent-teal-300 w-1/2" max={course.length} value={passed.length} aria-label={f?"Progrès":"Progress"}/><strong>{passed.length} / {course.length} {f?"réussies":"passed"}</strong></div>
   <p className="text-sm">{local?(f?"Progrès partagés dans ce navigateur uniquement.":"Progress is shared on this browser only."):(f?"Progrès temporaires.":"Temporary progress.")} {(passed.length>0||tasks.length>0)&&<button className="underline p-2" onClick={()=>{if(confirm(f?"Effacer les progrès de ce navigateur ?":"Clear this browser’s progress?")){update([]);practice([]);go(0)}}}>{f?"Effacer":"Clear progress"}</button>}</p>
   <p>{f?"Défis réussis":"Challenges passed"} · {tasks.length} / {course.length}</p>
   {earned&&<a href="#completion" className="block text-teal-200 underline">{f?"Mon certificat":"My certificate"} ↓</a>}
   <Register f={f}/>
  </header>
  <section className={box}>
   <h2 className="text-xl font-bold text-amber-200">{f?"Parcours professionnel":"Professional track"}</h2>
   <p>{f?"Trois études de cas vidéo. Réussissez les trois ateliers pour obtenir un certificat distinct.":"Three video case studies. Solve all three labs for a separate self-study certificate."}</p>
   <div className="grid sm:grid-cols-3 gap-3">{names[Number(f)].map((title,n)=><a href="#lesson" key={n} aria-current={pro===n?"step":undefined} onClick={()=>choose(n)} className="rounded-xl p-4 bg-amber-100 text-slate-950 font-semibold">▶ {title}</a>)}</div>
   {pro!==null&&<a href="#lesson" className="block underline" onClick={()=>go(i)}>{f?"Reprendre les bases":"Resume foundations"}</a>}
  </section>
  <section className={box}>
   <h2 className="text-xl font-bold">{f?"Leçons vidéo":"Video lessons"}</h2>
   <div className="flex flex-wrap gap-3">{foundation.map((_,n)=><a key={n} className="bg-indigo-950 text-teal-100 p-3 rounded-xl underline" href="#lesson" onClick={()=>go(n)}>▶ {course[n][0]}</a>)}</div>
  </section>
  <section className={box}>
   <h2 className="text-xl font-bold">{f?"Tuteur local":"Local study tutor"}</h2>
   <p>{f?"Recherche dans les leçons à partir de mots clés. Évite les informations personnelles.":"Find an explanation by matching keywords in these lessons. Leave out personal details."}</p>
   <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();show(lookup(course,query))}}>
    <input className="rounded-xl p-3 bg-slate-950 border border-slate-500 min-w-0 flex-auto" aria-label={f?"Question":"Question"} placeholder={f?"Comment calculer la médiane ?":"What is the median?"} maxLength={150} required value={query} onChange={e=>{ask(e.target.value);show(-2)}}/>
    <button className={action}>{f?"Chercher":"Find lesson"}</button>
   </form>
   <div aria-live="polite">{match===-1?(f?"Aucun résultat. Essaie « boucle » ou « médiane ».":"No match. Try “loop” or “median”."):match>=0&&<><p>{course[match][1]}</p><a className="underline text-teal-200 block py-3" href="#lesson" onClick={()=>go(match)}>{course[match][0]} →</a></>}</div>
  </section>
  <div className="grid md:grid-cols-[17rem_1fr] gap-5">
   <nav aria-label={f?"Parcours":"Learning paths"} className="space-y-3">{[Cpu,BrainCircuit,ChartColumn,FlaskConical].map((Icon,k)=>
    <details className="rounded-2xl bg-slate-900 p-3" key={k} open={Math.floor(i/3)===k}>
     <summary className="cursor-pointer p-2 font-semibold"><Icon className="inline mr-2 text-teal-200"/>{(f?["Informatique","Intelligence artificielle","Analyse de données","Projets pratiques"]:["Computer studies","AI studies","Data analytics","Applied projects"])[k]}</summary>
     {course.slice(k*3,k*3+3).map(([title],n)=>{
      const id=k*3+n
      return <a key={id} href="#lesson" aria-current={pro===null&&id===i?"step":undefined} className={"block rounded-xl p-3 "+(id===i?"bg-indigo-800":"hover:bg-slate-800")} onClick={()=>go(id)}>{id+1}. {title} {!unfinished(id)&&<CheckCircle2 aria-label={f?"Réussi":"Passed"} size={18} className="inline text-teal-200"/>}</a>
     })}
    </details>)}</nav>
   <article id="lesson" tabIndex={-1} className="space-y-5 min-w-0 scroll-mt-24" key={pro===null?i:"pro"+pro}>
    {pro!==null?<Professional i={pro} f={f}/>:<>
    <p className="text-teal-200">{f?"LEÇON":"LESSON"} {i+1} / {course.length}</p><h2 className="text-3xl font-bold">{lesson[0]}</h2>
    <Film id={foundation[i]} f={f}/>
    <p className="text-lg leading-relaxed">{lesson[1]}</p>
    {[f?"Exemple":"Worked example",f?"À toi de jouer":"Try it yourself"].map((label,n)=><section key={n} className={n?"rounded-2xl p-5 bg-teal-950":"rounded-2xl p-5 bg-indigo-950"}><h3 className="font-bold mb-2">{label}</h3>{lesson[2+n]}</section>)}
    {i>=9&&<Project id={i} f={f}/>}
    {i===3&&<Lab f={f}/>}
    {i===8&&<a href="/business-analysis" className="underline text-teal-200 block">{f?"Voir les prévisions en anglais":"Explore the forecast"} →</a>}
    <Practice id={i} f={f} done={tasks.includes(i)} pass={()=>{if(!tasks.includes(i))practice([...tasks,i])}}/>
    <section className={box}>
     <h3 className="font-bold">{lesson[4]}</h3>
     {lesson[5].map((answer,j)=><button key={j} aria-pressed={choice===j} className={"block text-left w-full rounded-xl border p-3 "+(choice===j?"bg-indigo-800 border-indigo-300":"border-slate-600")} onClick={()=>{pick(j);if(j===correct[i]&&!passed.includes(i))update([...passed,i])}}>{answer}</button>)}
     <p role="status">{choice!==-1&&(choice===correct[i]?(f?"Bravo ! ":"Correct! ")+lesson[6]:f?"Relis l’exemple et réessaie.":"Review the example and try again.")}</p>
     {earned?<p>{f?"Bravo, tu as terminé les quatre parcours !":"You completed all four paths!"}</p>:<a href="#lesson" className="inline-block underline py-2" onClick={()=>go(correct.map((_,j)=>(i+1+j)%course.length).find(unfinished)??0)}>{f?"Leçon à terminer":"Next unfinished lesson"} →</a>}
    </section>
    </>}
   </article>
  </div>
  {earned&&<Completion f={f}/>}
 </main>
}

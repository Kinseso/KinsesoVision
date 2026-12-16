import {useEffect,useState} from "react"
import Film from "./Film"
import {advanced} from "./attendance"
import {Completion} from "./Practice"

export const names=[
 ["SQL · Reconcile joined sales","AI · Choose a decision threshold","A/B tests · Quantify uncertainty"],
 ["SQL · Rapprocher les ventes","IA · Choisir un seuil","Tests A/B · Quantifier l’incertitude"]
]
const key="kinseso.academy.professional.1"
export default function Professional({i,f}:{i:number;f:boolean}){
 const [passed,set]=useState<number[]>([]),[answer,write]=useState(""),[feedback,say]=useState("")
 const [value,change]=useState([40,40,100][i]),[local,save]=useState(true)
 useEffect(()=>{try{
  const list=JSON.parse(localStorage.getItem(key)||"[]")
  if(Array.isArray(list))set([0,1,2].filter(n=>list.includes(n)))
 }catch{save(false)}},[])
 const rate=value/1000,delta=rate-.08,margin=1.96*Math.sqrt((rate*(1-rate)+.08*.92)/1000)
 const fmt=(x:number)=>(100*x).toLocaleString(f?"fr":"en",{maximumFractionDigits:2})
 const label=(f?["Valeur de B (£)","Coût par fraude manquée (£)","Conversions B sur 1 000"]:["Order B value (£)","Cost per missed fraud (£)","B conversions per 1,000"])[i]
 const task=(f?[
  "Fixez B à 80 £. Quel chiffre d’affaires perd-on en additionnant les montants distincts au lieu des commandes distinctes ?",
  "Ajustez le coût jusqu’à égalité. Quel est alors le coût total de chaque stratégie ?",
  "Trouvez le premier nombre de conversions de B pour lequel la borne basse dépasse zéro."
 ]:[
  "Set B to £80. How much revenue does SUM(DISTINCT amount) lose compared with counting each order once?",
  "Find the break-even cost per miss. At that setting, how much does each policy cost in total?",
  "Find the first B conversion count where the lower confidence bound rises above zero."
 ])[i]
 const target=[80,25,Array.from({length:101},(_,j)=>j+60).find(n=>n/1000-.08>1.96*Math.sqrt((n/1000*(1-n/1000)+.08*.92)/1000))!][i]
 return <>
  <h2 className="text-3xl font-bold">{names[Number(f)][i]}</h2>
  <Film id={advanced[i]} f={f}/>
  <form className="rounded-2xl p-5 bg-indigo-950 space-y-4" onSubmit={e=>{
   e.preventDefault()
   if(value!==target||Number(answer)!==[80,230,target][i])return say(f?"Vérifiez le curseur et le calcul.":"Check both the slider and your calculation.")
   say(f?"Défi réussi !":"Challenge passed!")
   const ids=Array.from(new Set([...passed,i]))
   set(ids)
   try{localStorage.setItem(key,JSON.stringify(ids))}catch{save(false)}
  }}>
   <h3 className="font-bold">{f?"Atelier professionnel":"Professional lab"} · {passed.length} / 3</h3>
   <label className="block">{label} · {value}<input className="w-full h-10 accent-amber-300" type="range" min={[10,1,60][i]} max={[120,80,160][i]} value={value} onChange={e=>{change(+e.target.value);say("")}}/></label>
   <output className="block text-amber-200">{[
    <span key="sql">{f?"Après jointure":"After join"} · £{240+value} / SUM(DISTINCT amount) · £{value===80?80:80+value} / {f?"Par commande":"By order"} · £{80+value}</span>,
    <span key="ai">{f?"Seuil bas":"Lower threshold"} · 60 × £3 + 2 × £{value} = £{180+2*value}<br/>{f?"Seuil haut":"Higher threshold"} · 10 × £3 + 8 × £{value} = £{30+8*value}</span>,
    <span key="ab">A · 8% / B · {fmt(rate)}%<br/>{f?"Écart et intervalle à 95 % en points":"Difference and approximate 95% interval in percentage points"} · {fmt(delta)} [{fmt(delta-margin)}, {fmt(delta+margin)}]</span>
   ][i]}</output>
   {i===2&&<p>{f?"Simulation uniquement. Fixez la taille de l’échantillon avant le test.":"Simulation only. Fix sample size before the test. Repeatedly checking for a win can inflate false positives."}</p>}
   <label className="block">{task}<input className="block w-full rounded-xl p-3 bg-slate-950" required inputMode="numeric" pattern="[0-9]+" value={answer} onChange={e=>{write(e.target.value);say("")}}/></label>
   <button className="bg-amber-200 text-slate-950 rounded-xl px-4 py-3">{f?"Vérifier":"Check result"}</button>
   <p role="status">{feedback} {!local&&(f?"Progrès temporaires":"Temporary progress")}</p>
  </form>
  {passed.length===3&&<Completion f={f} pro/>}
 </>
}

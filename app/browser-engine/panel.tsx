import {ArrowUpRight,Sparkles} from "lucide-react"
import data from "./index.json"
import {indexOfPages,combine,highlights} from "./rank"
import type {Hit,Mode} from "./sources"
import styles from "../SearchDesk.module.css"

const directory=[
 ["BBC News","https://www.bbc.co.uk/news","UK and international news, business, science and sport."],
 ["BBC Weather","https://www.bbc.co.uk/weather","Check weather forecasts by town, city or postcode."],
 ["Met Office","https://www.metoffice.gov.uk/","UK weather forecasts, rain radar and severe weather warnings."],
 ["NHS","https://www.nhs.uk/","Health information and local NHS services in England."],
 ["National Rail","https://www.nationalrail.co.uk/","Plan train journeys and check UK rail departures."],
 ["Transport for London","https://tfl.gov.uk/","Plan London Underground, bus and rail journeys."],
 ["British Library","https://www.bl.uk/","Explore the national library of the United Kingdom."],
 ["YouTube","https://www.youtube.com/","Search and watch videos."],
 ["Wikipedia","https://en.wikipedia.org/","Read the English-language encyclopedia."],
 ["GOV.UK","https://www.gov.uk/","UK government services and guidance."],
 ["Indeed","https://uk.indeed.com/","UK job search and vacancies."],
 ["Gmail","https://mail.google.com/","Google email sign-in."],
 ["Yahoo Mail","https://mail.yahoo.com/","Yahoo email sign-in."],
 ["Companies House","https://find-and-update.company-information.service.gov.uk/","Search the UK register of companies."],
 ["University of Bradford","https://www.bradford.ac.uk/","University programmes, research and study in Bradford."],
 ["Office for National Statistics","https://www.ons.gov.uk/","UK population, economy and labour market data."]
].map(([title,url,snippet])=>({title,url,snippet,source:"Directory"}))
const lookup=indexOfPages([...directory,...data.pages.map(p=>({...p,source:"Kinseso index"}))])
export const snapshot=data.date
export const pageCount=data.pages.length
export type SearchState={id:number;mode:Mode;term:string;exact:boolean;local:boolean;waiting:boolean;failed:string[];hits:Hit[]}
export function Panel({state,run}:{state:SearchState;run:(mode:Mode)=>void}){
 const {term,local,mode,exact,hits,waiting,failed}=state
 const items=combine(mode==="Web"?lookup(term,exact).slice(0,8):[],hits,mode,term)
 const picks=mode==="Web"&&!waiting?highlights(items,term):[]
 return <section aria-label="Search results" className={styles.output}>
  {!local&&<div role="group" aria-label="Result type" className={styles.filters}>
   {(["Web","Images","Videos","News"] as const).map(type=><button key={type} aria-pressed={mode===type} onClick={()=>run(type)}>{type}</button>)}
  </div>}
  <div role="status" className={styles.message}>
   {waiting?"Checking live sources…":items.length?items.length+" "+(items.length===1?"result":"results"):"No matches in the available sources. Try fewer words or another search option."}
   {mode==="News"&&" · UK government news"}
   {(mode==="Images"||mode==="Videos")&&" · Open the Commons file page for previews and licensing."}
   {!!failed.length&&<> {failed.join(" and ")} unavailable. <button onClick={()=>run(mode)}>Try again</button></>}
  </div>
  {!!picks.length&&<aside className={styles.highlights}>
   <h3><Sparkles size={18} aria-hidden/> KSEE highlights</h3>
   {picks.map(p=><p key={p.id}>“{p.s}” <a href={"#source-"+p.id} aria-label={"Source "+(p.id+1)}>[{p.id+1}]</a></p>)}
   <small>Selected automatically from these sources. Check the original before relying on a quote.</small>
  </aside>}
  <ol className={styles.hits}>{items.map((hit,i)=>
   <li key={hit.url} id={"source-"+i} tabIndex={-1}>
    <small>{i+1} · {new URL(hit.url).hostname.replace(/^www\./,"")} · {hit.source}{hit.date?" · "+hit.date:""}</small>
    <h3><a href={hit.url} target="_blank" rel="noopener noreferrer">{hit.title}<ArrowUpRight size={16} aria-hidden/></a></h3>
    {hit.snippet&&<p>{hit.snippet}</p>}
   </li>)}</ol>
  <p className={styles.credits}>Index updated {snapshot}. Government material under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" rel="noreferrer" target="_blank">Open Government Licence v3.0</a>. Wikipedia and Commons text by linked contributors under <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer" target="_blank">CC BY-SA 4.0</a> where applicable. Excerpts shortened. Media licences vary.</p>
 </section>
}

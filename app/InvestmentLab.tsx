"use client"
import {useState} from "react"
import {paths,scenario,type Path} from "./lib/scenarios"
import {downloadCSV,pounds} from "./lib/planning"
import styles from "./Showcase.module.css"

const gbp=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"})
const money=(p:number)=>gbp.format(p/100)
export default function InvestmentLab(){
 const [amount,edit]=useState("50"),[months,term]=useState(12),[path,choose]=useState<Path>("Falling")
 const pence=pounds(amount)
 const model=pence!==null&&pence>=100&&pence<=10000000?scenario(pence,months,path):null
 const max=model?Math.max(...model.rows.map(r=>Math.max(r.regular,r.once))):1
 const line=(key:"regular"|"once")=>model?.rows.map(r=>[10+480*r.month/months,194-176*r[key]/max].join(",")).join(" ")
 return <article>
  <span className={styles.meta}>Investment simulator · fictional index</span>
  <h2>Monthly contributions or one purchase?</h2>
  <p>Compare the same budget on a made-up price path. No funds change hands. These scenarios are educational, with no prediction of future prices.</p>
  <div className={styles.split}>
   <div>
    <label>Monthly amount (£)<input inputMode="decimal" maxLength={10} value={amount} onChange={e=>edit(e.target.value)}/></label>
    <label>Duration<select value={months} onChange={e=>term(Number(e.target.value))}>
     {[3,6,12,24,36,60].map(n=><option key={n} value={n}>{n} months</option>)}
    </select></label>
    <label>Price path<select value={path} onChange={e=>choose(e.target.value as Path)}>
     {Object.keys(paths).map(k=><option key={k}>{k}</option>)}
    </select></label>
    <p>Each monthly payment buys at the start of the month. The single purchase uses the entire budget at the start. Both pay 0.1% per buy. No sale, tax, spread or interest is modelled.</p>
   </div>
   {model?<figure className={styles.plot}>
    <div className={styles.legend}><span><i className={styles.line}/>Monthly</span><span><i className={styles.line+" "+styles.alt}/>One purchase</span></div>
    <svg viewBox="0 0 500 206" role="img" aria-label={"Simulated holdings from month zero to month "+months+", scale zero to "+money(max)}>
     {[18,62,106,150,194].map(y=><path key={y} d={"M10 "+y+"h480"} stroke="#304c61"/>)}
     <polyline points={line("regular")} fill="none" stroke="#71f5d5" strokeWidth="4"/>
     <polyline points={line("once")} fill="none" stroke="#f6bd75" strokeWidth="4" strokeDasharray="8 5"/>
    </svg>
    <figcaption>Holdings only · today to month {months} · £0 to {money(max)}. Uninvested money is excluded.</figcaption>
   </figure>:<p role="alert">Enter £1 to £100,000 with up to two decimal places.</p>}
  </div>
  {model&&<>
   <dl className={styles.grid} aria-live="polite">
    <div><dt>Total contributed</dt><dd>{money(model.capital)}</dd></div>
    <div><dt>Buy fees per strategy</dt><dd>{money(model.fee)}</dd></div>
    <div><dt>Monthly plan ends at</dt><dd>{money(model.end.regular)}</dd></div>
    <div><dt>One purchase ends at</dt><dd>{money(model.end.once)}</dd></div>
   </dl>
   <p>Change from contributions · monthly {money(model.end.regular-model.capital)} · one purchase {money(model.end.once-model.capital)}. Real crypto assets can lose their entire value.</p>
   <button onClick={()=>downloadCSV("investment-simulation",[["Scenario","Month","Index","Contributions GBP","Monthly holdings GBP","One purchase holdings GBP"],...model.rows.map(r=>[path,r.month,r.index,r.paid/100,r.regular/100,r.once/100])])}>Download scenario CSV</button>
  </>}
 </article>
}

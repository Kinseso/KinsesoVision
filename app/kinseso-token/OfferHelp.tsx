"use client"
import {useState} from "react"
import {offerGuidance} from "../lib/token-status"
import styles from "../Showcase.module.css"

type Concern=keyof typeof offerGuidance
export default function OfferHelp(){
 const [concern,set]=useState<Concern>()
 return <section aria-labelledby="offer-help">
  <h2 id="offer-help">What happened?</h2>
  <p>Choose a situation for next steps. No wallet details are needed. Your selection stays on this page.</p>
  <div className="bar">
   {(Object.keys(offerGuidance) as Concern[]).map(key=>
    <button type="button" key={key} aria-controls="offer-advice" aria-pressed={key===concern}
      className={key===concern?"primary":""} onClick={()=>set(key)}>{key}</button>)}
  </div>
  <div id="offer-advice" role="status" aria-live="polite" aria-atomic="true">
   {concern&&<div className={styles.plate} style={{padding:"1rem",marginTop:"1rem"}}>
    <strong>{concern}</strong><p>{offerGuidance[concern]}</p>
    <button type="button" onClick={()=>set(undefined)}>Clear selection</button>
   </div>}
  </div>
  <a href="/api/v1/token-status">View official status as JSON</a>
 </section>
}

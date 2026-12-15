"use client"
import OfferHelp from "./OfferHelp"
import {useState} from "react"
import {points,tasks} from "../lib/scenarios"
import styles from "../Showcase.module.css"

const questions=[
 ["Nothing of monetary value","A cash deposit"],
 ["An exchange balance","The badge on this page"],
 ["The demo resets","Points transfer to a wallet"]
]
const correct=[0,1,0]

function Emblem({active}:{active:boolean}){
 const light=active?"#fff4bb":"#b3fff5",edge=active?"#c1802b":"#27b2af"
 return <svg viewBox="0 0 420 360" role="img" aria-label={"Kinseso Token concept, interlocking K in "+(active?"gold":"teal")}>
  <defs>
   <linearGradient id="metal" x2="1" y2="1">
    <stop stopColor={edge}/><stop offset=".26" stopColor={light}/><stop offset=".5" stopColor={edge}/>
    <stop offset=".8" stopColor={light}/><stop offset="1" stopColor={edge}/>
   </linearGradient>
   <radialGradient id="surface" cy=".28"><stop stopColor={edge} stopOpacity=".46"/><stop offset="1" stopColor="#071827"/></radialGradient>
  </defs>
  <ellipse cx="210" cy="328" rx="109" ry="10" fill="#081528"/>
  <circle cx="210" cy="178" r="142" fill="#061324" stroke={edge} strokeWidth="8"/>
  <circle cx="210" cy="170" r="142" fill="url(#surface)" stroke="url(#metal)" strokeWidth="9"/>
  <circle cx="210" cy="170" r="127" stroke={light} strokeOpacity=".6" strokeDasharray="1.2 6.78" strokeWidth="7" fill="none"/>
  <circle cx="210" cy="170" r="98" stroke={edge} strokeWidth="1" fill="none"/>
  <path fill="url(#metal)" d="M146 106h27v53l54-53h38l-66 64 68 66h-40l-54-55v55h-27z"/>
  <path fill="none" stroke={light} strokeWidth="10" d="m265 142-29 28 29 29"/>
  <g fill={light} textAnchor="middle" fontSize="13" fontWeight="700" letterSpacing="4"><text x="212" y="65">KINSESO</text><text x="212" y="286">CONCEPT</text></g>
 </svg>
}

export default function Token(){
 const [done,finish]=useState<number[]>([]),[used,redeem]=useState(false),[message,say]=useState("")
 const {balance,earned,spent}=points(done,used)
 function answer(i:number,n:number){
  if(n!==correct[i]){say("Try again. Read the concept rules above.");return}
  finish(old=>old.includes(i)?old:[...old,i])
  say("Correct. Added "+tasks[i].points+" demo points.")
 }
 return <main className="suite">
  <span className={styles.badge}>Concept only · No cash value</span>
  <h1>Kinseso Token</h1>
  <section aria-labelledby="token-status">
   <h2 id="token-status">No public sale or trading</h2>
   <dl className={styles.grid}>
    <div><dt>Official contract</dt><dd>None issued</dd></div>
    <div><dt>Exchange listings</dt><dd>None</dd></div>
    <div><dt>Transfers and withdrawals</dt><dd>Unavailable</dd></div>
   </dl>
   <details>
    <summary className="cursor-pointer py-2">Received an offer to buy Kinseso Token?</summary>
    <p>We have no authorised presale, airdrop or wallet connection. Anyone offering a Kinseso Token contract address or asking for a listing fee to unlock your points is misrepresenting this demo.</p>
    <p>Do not sign a wallet request or share a recovery phrase. If you already sent money, contact your payment provider immediately and keep the transaction reference and messages.</p>
   </details>
  </section>
  <OfferHelp/>
  <div className={styles.split}>
   <figure className={styles.plate}><Emblem active={used}/><figcaption>{used?"Gold edition unlocked":"Teal edition"} · sample loyalty badge</figcaption></figure>
   <div>
    <h2>Try a points-based reward</h2>
    <p>This design explores non-transferable loyalty points. No cryptocurrency has been issued. There is no contract address, sale, listing or investment return.</p>
    <p>Answer the questions to earn sample points. Use 25 to change the badge on this page. Refreshing or leaving resets this demo. Never send funds to claim a token.</p>
    <dl className={styles.grid} aria-live="polite">
     <div><dt>Earned</dt><dd>{earned}</dd></div>
     <div><dt>Used</dt><dd>{spent}</dd></div>
     <div><dt>Demo balance</dt><dd>{balance}</dd></div>
    </dl>
    <div className="bar"><button className="primary" disabled={used||balance<25} onClick={()=>{redeem(true);say("Gold badge unlocked for this demo.")}}>{used?"Gold badge active":"Use 25 points for gold"}</button>
    <button onClick={()=>{finish([]);redeem(false);say("Demo reset.")}}>Reset demo</button></div>
    <output role="status">{message}</output>
   </div>
  </div>
  <div className="cards">{tasks.map((task,i)=><article key={i}>
   <small>{done.includes(i)?"Completed · ":""}{task.points} demo points</small>
   <h2>{task.name}</h2>
   <div className="bar">{questions[i].map((option,n)=><button key={option} disabled={done.includes(i)} onClick={()=>answer(i,n)}>{option}</button>)}</div>
  </article>)}</div>
  <a href="/crypto">Explore paper trading and investment simulations →</a>
 </main>
}

"use client"
import {useReducer,useState} from "react"
import {
 defaultTrainingDraft,formatTrainingUnits,initialTraining,trainingAssets,trainingChains,
 trainingRecipients,trainingTransition,type TrainingAsset,type TrainingDraft
} from "./lib/wallet-exchange-preview"
import styles from "./WalletExchangePreview.module.css"

export default function WalletExchangePreview(){
 const [draft,edit]=useState<TrainingDraft>({...defaultTrainingDraft})
 const [state,dispatch]=useReducer(trainingTransition,undefined,initialTraining)
 const set=(key:keyof TrainingDraft,value:string)=>edit(previous=>({...previous,[key]:value}))
 const q=state.pending
 function reset(){dispatch({type:"reset"});edit({...defaultTrainingDraft})}
 return <details className={styles.preview}>
  <summary>Kinseso Wallet &amp; Exchange readiness · practice only</summary>
  <p><strong>Fictional balances only. No real funds, tokens, transfer, signing or exchange.</strong> This exercise is separate from the read-only Ethereum wallet and paper trading below; refreshing or leaving clears it.</p>
  <h2>Wallet rehearsal</h2>
  <dl className={styles.rows} aria-label="Fictional training balances">
   {Object.entries(state.balances).map(([asset,units])=><div key={asset}>
    <dt>{trainingAssets[asset as TrainingAsset].label}</dt><dd>{formatTrainingUnits(units)} {asset}</dd>
   </div>)}
  </dl>
  <form onSubmit={e=>{e.preventDefault();dispatch({type:"review",draft})}}>
   <fieldset disabled={!!q} className={styles.fields}>
    <legend>Prepare a fictional send</legend>
    <label>Training network<select value={draft.chain} onChange={e=>set("chain",e.target.value)}>
     {Object.entries(trainingChains).map(([key,value])=><option key={key} value={key}>{value.label}</option>)}
    </select></label>
    <label>Fictional asset<select value={draft.asset} onChange={e=>set("asset",e.target.value)}>
     {Object.entries(trainingAssets).map(([key,value])=><option key={key} value={key}>{key} · {value.label} · {trainingChains[value.chain].label}</option>)}
    </select></label>
    <label>Example recipient (not a real address)<select value={draft.recipient} onChange={e=>set("recipient",e.target.value)}>
     {Object.entries(trainingRecipients).map(([key,value])=><option key={key} value={key}>{value.label}</option>)}
    </select></label>
    <label>Fictional amount<input inputMode="decimal" maxLength={10} autoComplete="off" value={draft.amount} onChange={e=>set("amount",e.target.value)}/></label>
    <button type="submit" disabled={!!q}>Review practice send</button>
   </fieldset>
  </form>
  {q&&<section className={styles.quote} aria-label="Fictional transaction review">
   <h3>Review before practising confirmation</h3>
   <p>No live transaction will be created. Real network fees and precision are not represented.</p>
   <dl className={styles.rows}>
    <div><dt>Training network</dt><dd>{trainingChains[q.chain].label}</dd></div>
    <div><dt>Recipient</dt><dd>{trainingRecipients[q.recipient].label}</dd></div>
    <div><dt>Amount</dt><dd>{formatTrainingUnits(q.units)} {q.asset}</dd></div>
    <div><dt>Example fee</dt><dd>{formatTrainingUnits(q.fee)} {q.feeAsset} (fictional)</dd></div>
    <div><dt>Fictional remainder</dt><dd>{formatTrainingUnits(q.remaining[q.asset])} {q.asset}{q.feeAsset!==q.asset?" · "+formatTrainingUnits(q.remaining[q.feeAsset])+" "+q.feeAsset:" (amount and fee deducted)"}</dd></div>
   </dl>
   <div className={styles.actions}><button type="button" onClick={()=>dispatch({type:"confirm"})}>Confirm practice only</button>
    <button type="button" onClick={()=>dispatch({type:"cancel"})}>Cancel review</button></div>
  </section>}
  <p role="status" aria-live="polite">{state.notice}</p>
  {state.last&&<p><strong>Last practice result:</strong> {formatTrainingUnits(state.last.units)} {state.last.asset} to {trainingRecipients[state.last.recipient].label}, fee {formatTrainingUnits(state.last.fee)} {state.last.feeAsset}. Local training state only; not a transaction receipt.</p>}
  <button type="button" onClick={reset}>Reset fictional balances</button>
  <details className={styles.lesson}>
   <summary>Receive safely · learning only</summary>
   <p>In a real self-custodial wallet, only you control your keys. Verify the destination address, network, asset, any required destination memo and fee in your trusted wallet before personally approving any actual transaction. A mismatch can result in lost assets. Never put a private key or recovery phrase into a website, app server or chat. This preview generates no address or QR code and accepts no secrets.</p>
  </details>
  <h2>Exchange readiness</h2>
  <dl className={styles.rows} aria-label="Exchange readiness gates">
   <div><dt>Paper trading</dt><dd>Available below · separate fictional portfolio</dd></div>
   <div><dt>Real exchange / custody</dt><dd>Not available</dd></div>
   <div><dt>Actual deposits / withdrawals</dt><dd>Not available</dd></div>
   <div><dt>Regulatory, operational and security readiness</dt><dd>Not established; independent verification required</dd></div>
  </dl>
  <p>Live services require jurisdiction-specific legal review and any applicable FCA registration or authorisation in the UK, anti-money-laundering and customer identity controls, safeguards for customer assets, independently audited security and secure operating infrastructure. <a href="https://www.fca.org.uk/firms/cryptoassets/who-needs-register">FCA scope guidance</a>. Completing practice does not enable or authorise any service. No real deposits, withdrawals, sales or listings.</p>
 </details>
}

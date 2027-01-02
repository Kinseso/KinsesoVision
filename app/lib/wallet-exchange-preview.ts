// Pure training exercise. Symbols, chains, recipients, balances and fees are fictional.
// No wallet provider, actual address, storage, network or signing functionality.
export const trainingChains={
 "ethereum-style":{label:"Network A · Ethereum-style demo",feeAsset:"D-ETH",fee:50},
 "bitcoin-style":{label:"Network B · Bitcoin-style demo",feeAsset:"D-BTC",fee:1}
} as const
export const trainingAssets={
 "D-ETH":{chain:"ethereum-style",label:"Demo ether"},
 "D-USD":{chain:"ethereum-style",label:"Demo dollar token (not redeemable)"},
 "D-BTC":{chain:"bitcoin-style",label:"Demo bitcoin"}
} as const
export const trainingRecipients={
 "DEMO-A":{chain:"ethereum-style",label:"Fictional recipient A · Network A"},
 "DEMO-B":{chain:"bitcoin-style",label:"Fictional recipient B · Network B"}
} as const
export type TrainingChain=keyof typeof trainingChains
export type TrainingAsset=keyof typeof trainingAssets
export type TrainingRecipient=keyof typeof trainingRecipients
export type TrainingBalances=Record<TrainingAsset,number>
export type TrainingDraft={chain:string;asset:string;recipient:string;amount:string}
export type TrainingQuote={
 chain:TrainingChain;asset:TrainingAsset;recipient:TrainingRecipient;
 units:number;feeAsset:TrainingAsset;fee:number;remaining:TrainingBalances
}
export type TrainingState={balances:TrainingBalances;pending:TrainingQuote|null;last:TrainingQuote|null;notice:string}
export type TrainingAction={type:"review";draft:TrainingDraft}|{type:"confirm"}|{type:"cancel"}|{type:"reset"}
const MAX_UNITS=100000000
const has=<T extends object>(o:T,k:string):k is Extract<keyof T,string>=>Object.hasOwn(o,k)
export const defaultTrainingDraft:TrainingDraft={chain:"ethereum-style",asset:"D-ETH",recipient:"DEMO-A",amount:"0.1000"}
export function initialTraining():TrainingState{
 return {balances:{"D-ETH":25000,"D-USD":1255000,"D-BTC":500},pending:null,last:null,notice:"Review the fictional amount and fee before confirming."}
}
// Four decimal places for training only; real chains use different precision.
// Integers eliminate floating-point fee/amount rounding and cap inputs.
export function parseTrainingAmount(raw:string):number|null{
 if(typeof raw!=="string"||!/^\d{1,5}(?:\.\d{1,4})?$/.test(raw))return null
 const [whole,dec=""]=raw.split(".")
 const units=Number(whole)*10000+Number(dec.padEnd(4,"0"))
 return Number.isSafeInteger(units)&&units>0&&units<=MAX_UNITS?units:null
}
export function formatTrainingUnits(units:number){
 if(!Number.isSafeInteger(units)||units<0||units>MAX_UNITS)throw Error("Invalid fictional balance")
 return Math.floor(units/10000)+"."+String(units%10000).padStart(4,"0")
}
type Result={ok:true;quote:TrainingQuote}|{ok:false;error:string}
export function trainingQuote(draft:TrainingDraft,balances:TrainingBalances):Result{
 const {chain,asset,recipient,amount}=draft
 if(typeof chain!=="string"||!has(trainingChains,chain))return {ok:false,error:"Choose a supported training network."}
 if(typeof asset!=="string"||!has(trainingAssets,asset)||trainingAssets[asset].chain!==chain)return {ok:false,error:"The fictional asset does not match the selected network."}
 if(typeof recipient!=="string"||!has(trainingRecipients,recipient)||trainingRecipients[recipient].chain!==chain)return {ok:false,error:"Choose a fictional recipient on the same network. Never paste a real address."}
 const units=parseTrainingAmount(amount)
 if(units===null)return {ok:false,error:"Enter a positive fictional amount with up to four decimal places, no more than 10000."}
 if(Object.keys(trainingAssets).some(key=>{const v=balances[key as TrainingAsset];return !Number.isSafeInteger(v)||v<0||v>MAX_UNITS}))
  return {ok:false,error:"Invalid training balance. Reset the exercise."}
 const {feeAsset,fee}=trainingChains[chain]
 if(!Number.isSafeInteger(fee)||fee<=0||!has(trainingAssets,feeAsset)||trainingAssets[feeAsset].chain!==chain)
  return {ok:false,error:"Invalid fictional fee configuration. No transfer can be reviewed."}
 if(balances[asset]<units)return {ok:false,error:"Not enough fictional "+asset+" for this amount."}
 const remaining={...balances}
 remaining[asset]-=units
 if(remaining[feeAsset]<fee)return {ok:false,error:"Not enough fictional "+feeAsset+" to cover the example network fee."}
 remaining[feeAsset]-=fee
 return {ok:true,quote:{chain,asset,recipient,units,feeAsset,fee,remaining}}
}
export function trainingTransition(state:TrainingState,action:TrainingAction):TrainingState{
 if(action.type==="reset")return initialTraining()
 if(action.type==="cancel")return state.pending?{...state,pending:null,notice:"Review cancelled. Fictional balances unchanged."}:state
 if(action.type==="review"){
  if(state.pending)return state
  const result=trainingQuote(action.draft,state.balances)
  return result.ok?{...state,pending:result.quote,notice:"Fictional quote ready. Check network, recipient, amount and separate fee before confirming."}:
   {...state,notice:result.error}
 }
 if(action.type!=="confirm"||!state.pending)return state
 const q=state.pending
 // Revalidate the exact reviewed fields; apply at most one explicit confirmation.
 const result=trainingQuote({chain:q.chain,asset:q.asset,recipient:q.recipient,amount:formatTrainingUnits(q.units)},state.balances)
 if(!result.ok||result.quote.fee!==q.fee||result.quote.feeAsset!==q.feeAsset)
  return {...state,pending:null,notice:"Fictional quote no longer matches. Review again."}
 return {balances:result.quote.remaining,pending:null,last:result.quote,notice:"Practice confirmed. Only the fictional balance changed. No transaction, receipt or fees on any network."}
}

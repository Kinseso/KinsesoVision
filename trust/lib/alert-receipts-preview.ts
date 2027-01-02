// Fictional preview only: not connected to push, incidents or emergency services.
export type PreviewDelivery="not-requested"|"queued"|"provider-accepted"|"failed"|"cancelled"|"unknown"
export type ReceiptPreview={delivery:PreviewDelivery;queued:boolean;viewed:boolean;ownerAcknowledged:boolean}
export type ReceiptAction="queue"|"provider-accept"|"fail"|"cancel"|"unknown"|"view"|"acknowledge"|"reset"
export const initialReceipt:ReceiptPreview={delivery:"not-requested",queued:false,viewed:false,ownerAcknowledged:false}
export function receiptTransition(state:ReceiptPreview,action:ReceiptAction):ReceiptPreview{
 if(action==="reset")return {...initialReceipt}
 if(action==="view")return state.viewed?state:{...state,viewed:true}
 if(action==="queue"&&state.delivery==="not-requested")return {...state,delivery:"queued",queued:true}
 if(action==="cancel"&&(state.delivery==="not-requested"||state.delivery==="queued"))return {...state,delivery:"cancelled"}
 if(state.delivery==="queued"){
  if(action==="provider-accept")return {...state,delivery:"provider-accepted"}
  if(action==="fail")return {...state,delivery:"failed"}
  if(action==="unknown")return {...state,delivery:"unknown"}
 }
 if(action==="acknowledge"&&state.delivery==="provider-accepted"&&!state.ownerAcknowledged)
  return {...state,ownerAcknowledged:true}
 return state
}
export function receiptRows(state:ReceiptPreview){
 const delivery:Record<PreviewDelivery,string>={
  "not-requested":"Not requested",
  queued:"Waiting for provider result",
  "provider-accepted":"Accepted by provider only — not proof of device delivery",
  failed:"Request failed — receipt not confirmed",
  cancelled:"Cancelled before provider acceptance; nothing confirmed",
  unknown:"Provider outcome unknown — receipt not confirmed"
 }
 return [
  {label:"Detected",result:"Fictional warning only — cause unknown"},
  {label:"Request queued",result:state.queued?"Queued in the preview":"Not queued"},
  {label:"Provider status",result:delivery[state.delivery]},
  {label:"Viewed",result:state.viewed?"Preview marked viewed":"Not marked viewed"},
  {label:"Owner receipt",result:state.ownerAcknowledged?"Owner explicitly confirmed receipt in this preview":"No acknowledgement"}
 ]
}

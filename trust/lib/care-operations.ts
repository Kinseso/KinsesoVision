// Fixed rehearsal only: there are no resident, worker, employer, clinical or free-text fields.
export const shifts=["day","evening","night"] as const
export const statuses=["not-reviewed","ready","follow-up"] as const
export const tasks=[
 {id:"supplies",label:"Sample supply inventory"},
 {id:"equipment",label:"Sample equipment availability"},
 {id:"environment",label:"Sample communal-area housekeeping"},
 {id:"maintenance",label:"Sample maintenance request"},
 {id:"training",label:"Sample staff training reminder"},
 {id:"rota",label:"Sample rota-cover query"}
] as const

export const careModes=["residential","home-visit"] as const
export type CareMode=typeof careModes[number]
export const homeTasks=[
 {id:"visit-window",label:"Sample visit-window scheduling"},
 {id:"access",label:"Sample access arrangement"},
 {id:"consent",label:"Sample consent boundary"},
 {id:"late-missed",label:"Sample late or missed-visit flag"},
 {id:"coordinator",label:"Sample coordinator handover"},
 {id:"actions",label:"Sample unresolved action review"}
] as const
export function modeTasks(mode:CareMode){return mode==="home-visit"?homeTasks:tasks}
export const careRecordId=(mode:CareMode)=>mode==="home-visit"?"home-visit-board":"board"
export function careModeQuery(params:URLSearchParams,method:string):CareMode|null{
 const allowed=method==="DELETE"?["mode","revision"]:["mode"]
 if([...params.keys()].some(k=>!allowed.includes(k)||params.getAll(k).length!==1))return null
 const mode=params.get("mode")
 return mode===null?"residential":careModes.includes(mode as CareMode)?mode as CareMode:null
}

export const retentionMs=30*24*60*60*1000
export type Shift=typeof shifts[number]
export type Status=typeof statuses[number]
export type Board={accepted:true;shift:Shift;checks:Status[]}
export type SavedBoard=Board&{revision:number;savedAt:number;expiresAt:number}
export type SaveRequest=Board&{baseRev:number|null}
export function blank():Board{return {accepted:true,shift:"day",checks:tasks.map(()=> "not-reviewed")}}
function record(value:unknown):Record<string,unknown>|null {
 return typeof value==="object"&&!!value&&!Array.isArray(value)?value as Record<string,unknown>:null
}
function exact(value:Record<string,unknown>,keys:string[]){
 return Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))
}
function rev(value:unknown):value is number{return Number.isSafeInteger(value)&&typeof value==="number"&&value>=0}
function validBoard(v:Record<string,unknown>):Board|null{
 if(v.accepted!==true||!shifts.includes(v.shift as Shift)||!Array.isArray(v.checks)||v.checks.length!==tasks.length||
 !v.checks.every(s=>statuses.includes(s)))return null
 return {accepted:true,shift:v.shift as Shift,checks:[...v.checks] as Status[]}
}
export function parseCareRequest(value:unknown):SaveRequest|null{
 const v=record(value)
 if(!v||!exact(v,["accepted","shift","checks","baseRev"])||!(v.baseRev===null||rev(v.baseRev)))return null
 const b=validBoard(v)
 return b?{...b,baseRev:v.baseRev}:null
}
export function careView(value:unknown):SavedBoard|null{
 const v=record(value)
 if(!v||!rev(v.rev)||!rev(v.savedAt))return null
 const b=validBoard(v)
 return b?{...b,revision:v.rev,savedAt:v.savedAt,expiresAt:v.savedAt+retentionMs}:null
}
export function summarize(checks:Status[]){
 return {
  ready:checks.filter(s=>s==="ready").length,
  followUp:checks.filter(s=>s==="follow-up").length,
  notReviewed:checks.filter(s=>s==="not-reviewed").length
 }
}

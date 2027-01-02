import {z} from "zod"
const DAY=86400000, MIN=60000, MAX_SHIFT=36*60
const DATE=/^20\d\d-\d\d-\d\d$/
const LOCAL=/^20\d\d-\d\d-\d\dT\d\d:\d\d$/
export function dateKey(s:string){const ms=Date.parse(s+"T00:00:00Z");return DATE.test(s)&&Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s}
const localMinute=(s:string)=>{
 if(!LOCAL.test(s))return null
 const ms=Date.parse(s+":00Z")
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,16)===s?ms:null
}
export function validZone(zone:string){
 if(!/^[A-Za-z][\w+.-]*(?:\/[A-Za-z0-9_+.-]+)*$/.test(zone)||zone.length>80)return false
 try{new Intl.DateTimeFormat("en-GB",{timeZone:zone});return true}catch{return false}
}
function offsetNumber(s:string){
 if(!/^[+-]\d\d:\d\d$/.test(s)||s==="-00:00")return null
 const h=Number(s.slice(1,3)),m=Number(s.slice(4))
 return h<=14&&m<60&&(h<14||m===0)?(s.startsWith("-")?-1:1)*(h*60+m):null
}
function formatOffset(n:number){return (n<0?"-":"+")+String(Math.floor(Math.abs(n)/60)).padStart(2,"0")+":"+String(Math.abs(n)%60).padStart(2,"0")}
function wallFormatter(zone:string){return new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"})}
function localAt(f:Intl.DateTimeFormat,ms:number){
 const map=Object.fromEntries(f.formatToParts(ms).map(p=>[p.type,p.value]))
 return map.year+"-"+map.month+"-"+map.day+"T"+map.hour+":"+map.minute
}
type Point={local:string;offset:string}
export function instant(point:Point,zone:string){
 const wall=localMinute(point.local),offset=offsetNumber(point.offset)
 if(wall===null||offset===null||!validZone(zone))return null
 const ms=wall-offset*MIN
 try{return localAt(wallFormatter(zone),ms)===point.local?ms:null}catch{return null}
}
// Every modern quarter-hour UTC offset; server verifies round-trip even if user
// enters a different valid minute offset. A gap yields none; an overlap yields both.
export function offsetChoices(local:string,zone:string){
 const wall=localMinute(local)
 if(wall===null||!validZone(zone))return []
 const formatter=wallFormatter(zone),out:string[]=[]
 for(let n=-14*60;n<=14*60;n+=15)if(localAt(formatter,wall-n*MIN)===local)out.push(formatOffset(n))
 return out
}
const minute=z.number().int().min(0).max(MAX_SHIFT)
const point=z.object({local:z.string().regex(LOCAL),offset:z.string().regex(/^[+-]\d\d:\d\d$/)}).strict()
const interval=z.object({start:point,end:point,paidBreak:minute,unpaidBreak:minute}).strict()
export const shiftSchema=z.object({
 zone:z.string().refine(validZone),scheduled:interval.nullable(),actual:interval.nullable(),approved:minute.nullable()
}).strict().superRefine((v,ctx)=>{
 if(!v.scheduled&&!v.actual)ctx.addIssue({code:"custom",message:"Enter a scheduled or actual shift."})
 if(v.approved!==null&&!v.actual)ctx.addIssue({code:"custom",message:"Approved minutes require an actual shift."})
 for(const key of ["scheduled","actual"] as const){
  const value=v[key]
  if(value&&!calculate(value,v.zone))ctx.addIssue({code:"custom",path:[key],message:"Check start/end dates, offsets, timezone and break minutes."})
 }
})
export type ShiftData=z.infer<typeof shiftSchema>
export type Interval=z.infer<typeof interval>
export type ShiftVersion={revision:number;changed:string;data:ShiftData}
export type ShiftRecord={id:string;revision:number;changed:string;data:ShiftData;history:ShiftVersion[]}
export function calculate(value:Interval,zone:string){
 const start=instant(value.start,zone),end=instant(value.end,zone)
 if(start===null||end===null)return null
 const elapsed=(end-start)/MIN
 if(!Number.isInteger(elapsed)||elapsed<=0||elapsed>MAX_SHIFT||!Number.isInteger(value.paidBreak)||!Number.isInteger(value.unpaidBreak)||value.paidBreak<0||value.unpaidBreak<0||value.paidBreak+value.unpaidBreak>elapsed)return null
 return {start,end,elapsed,net:elapsed-value.unpaidBreak,paidBreak:value.paidBreak,unpaidBreak:value.unpaidBreak}
}
export function conflict(a:ShiftData,b:ShiftData){
 // Compare rota with rota and worked shift with worked shift: never sum overlapping
 // intervals in the same layer. Back-to-back intervals are allowed.
 for(const key of ["scheduled","actual"] as const){
  const first=a[key]&&calculate(a[key],a.zone),second=b[key]&&calculate(b[key],b.zone)
  if(first&&second&&first.start<second.end&&second.start<first.end)return key
 }
 return null
}
export const periodSchema=z.object({from:z.string().refine(dateKey),to:z.string().refine(dateKey)}).strict().refine(x=>x.from<=x.to&&(Date.parse(x.to)-Date.parse(x.from))/DAY<=365)
export type Period=z.infer<typeof periodSchema>
const inside=(v:Interval|null,p:Period)=>!!v&&v.start.local.slice(0,10)>=p.from&&v.start.local.slice(0,10)<=p.to
export const inPeriod=(row:ShiftRecord,p:Period)=>inside(row.data.scheduled,p)||inside(row.data.actual,p)
export function totals(rows:ShiftRecord[],p:Period){
 let scheduled=0,actual=0,approved=0,actualWithApproval=0,approvedCount=0,extra=0,unrecorded=0
 for(const {data:d} of rows){
  if(d.scheduled&&inside(d.scheduled,p)){
   scheduled+=calculate(d.scheduled,d.zone)!.net
   if(!d.actual)unrecorded++
  }
  if(d.actual&&inside(d.actual,p)){
   const n=calculate(d.actual,d.zone)!.net
   actual+=n
   if(!d.scheduled)extra++
   if(d.approved!==null){approved+=d.approved;actualWithApproval+=n;approvedCount++}
  }
 }
 return {scheduled,actual,approved,actualWithApproval,approvedCount,extra,unrecorded,rotaDifference:actual-scheduled,approvalDifference:approvedCount?actualWithApproval-approved:null}
}
export function duration(n:number){
 const value=Math.abs(n)
 return (n<0?"−":"")+Math.floor(value/60)+" h "+String(value%60).padStart(2,"0")+" min"
}
export const commands=z.discriminatedUnion("action",[
 z.object({action:z.literal("create"),id:z.string().uuid().toLowerCase(),data:shiftSchema}).strict(),
 z.object({action:z.literal("edit"),id:z.string().uuid().toLowerCase(),revision:z.number().int().min(1).max(21),data:shiftSchema}).strict(),
 z.object({action:z.literal("delete"),id:z.string().uuid().toLowerCase(),revision:z.number().int().min(1).max(21)}).strict()
])
export type Command=z.infer<typeof commands>
export const MAX_RECORDS=500,MAX_REVISIONS=21
type LedgerChange={status:404|409;message:string}|{status:200;kind:"delete";id:string}|{status:200;kind:"create"|"edit"|"unchanged";row:ShiftRecord}
export function changeLedger(rows:ShiftRecord[],cmd:Command,changed:string):LedgerChange{
 const current=rows.find(x=>x.id===cmd.id)
 if(cmd.action==="delete"){
  if(!current)return {status:404 as const,message:"Entry not found."}
  if(current.revision!==cmd.revision)return {status:409 as const,message:"Entry changed. Refresh before deleting."}
  return {status:200 as const,kind:"delete" as const,id:cmd.id}
 }
 if(cmd.action==="create"&&current){
  if(JSON.stringify(shiftSchema.parse(current.data))===JSON.stringify(shiftSchema.parse(cmd.data)))return {status:200 as const,kind:"unchanged" as const,row:current}
  return {status:409 as const,message:"Entry ID is already in use. Refresh."}
 }
 if(cmd.action==="edit"){
  if(!current)return {status:404 as const,message:"Entry not found."}
  if(current.revision!==cmd.revision)return {status:409 as const,message:"Entry changed. Refresh before editing."}
  if(JSON.stringify(shiftSchema.parse(current.data))===JSON.stringify(shiftSchema.parse(cmd.data)))return {status:200 as const,kind:"unchanged" as const,row:current}
  if(current.revision>=MAX_REVISIONS)return {status:409 as const,message:"Revision limit reached. Export the history before deleting or keeping this entry."}
 }
 if(!current&&rows.length>=MAX_RECORDS)return {status:409 as const,message:"Ledger limit reached. Export older entries and delete those you no longer need."}
 const overlaps=rows.filter(x=>x.id!==cmd.id).map(x=>conflict(cmd.data,x.data)).find(Boolean)
 if(overlaps)return {status:409 as const,message:"A "+overlaps+" shift overlaps another entry. Review the existing entry to avoid double counting."}
 const row:ShiftRecord={id:cmd.id,revision:current?current.revision+1:1,changed,data:cmd.data,history:current?[...current.history,{revision:current.revision,changed:current.changed,data:current.data}]:[]}
 return {status:200 as const,kind:current?"edit" as const:"create" as const,row}
}
export function csvCell(v:string|number|null){
 if(typeof v==="number"&&Number.isSafeInteger(v))return String(v)
 const raw=String(v??"")
 const safe=/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(raw)?"'"+raw:raw
 return '"'+safe.replace(/"/g,'""')+'"'
}
const pointText=(p:Point)=>p.local+p.offset
export function ledgerCSV(rows:ShiftRecord[]){
 const title=["Entry ID","Revision","Status","Changed UTC","Time zone","Scheduled start","Scheduled end","Scheduled paid break min","Scheduled unpaid break min","Scheduled net min","Actual start","Actual end","Actual paid break min","Actual unpaid break min","Actual net min","Self-entered approved min"]
 const items=[title]
 for(const row of rows){
  for(const v of [...row.history,{revision:row.revision,changed:row.changed,data:row.data}]){
   const d=v.data
   const details=(shift:Interval|null)=>shift?[pointText(shift.start),pointText(shift.end),String(shift.paidBreak),String(shift.unpaidBreak),String(calculate(shift,d.zone)!.net)]:["","","","",""]
   items.push([row.id,String(v.revision),v.revision===row.revision?"Current":"Earlier revision",v.changed,d.zone,...details(d.scheduled),...details(d.actual),String(d.approved??"")])
  }
 }
 return items.map(line=>line.map(csvCell).join(",")).join("\r\n")+"\r\n"
}

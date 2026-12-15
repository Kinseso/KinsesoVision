import {z} from "zod"
export const groups={
 "Everyday support":["Companionship","Welfare checks","Shopping and errands","Meals and drinks","Light housework","Laundry","Transport and appointments","Social activities","Pet care"],
 "Personal care":["Washing and bathing","Dressing and grooming","Toileting and continence","Eating and drinking assistance","Getting up and going to bed","Walking and mobility","Transfers and hoisting","Two carers together","Medication reminders"],
 "Family and recovery":["Respite for a family carer","Hospital discharge support","Recovery after surgery","Falls prevention support","Reablement and independence","Day centre support","Holiday cover","Emergency backup planning"],
 "Specialist support":["Dementia and memory care","Learning disability support","Autism support","Physical disability support","Sensory or communication support","Mental health support","Stroke recovery","Parkinson’s support","Complex care","Palliative and end-of-life care","Registered nursing","Wound or catheter care","Medication administration","Physiotherapy","Occupational therapy"]
}
export const people=["Myself","Dad","Mum","Partner","Another adult relative","Another adult I support"] as const
export const types=["Home visits","Live-in care","Daytime care","Overnight · sleeping support","Overnight · awake support","24-hour shift cover","Residential respite","Nursing home stay","Day centre"] as const
export const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
export const times=["Morning","Midday","Afternoon","Evening","Bedtime"]
export const needs=Object.values(groups).flat()
export const day=86400000
export function datePlus(start:string,n:number){
 const ms=Date.parse(start+"T00:00:00Z")
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==start)return ""
 return new Date(ms+n*day).toISOString().slice(0,10)
}
export function today(){
 const d=new Date()
 return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
const setOf=(values:string[])=>z.array(z.string().refine(v=>values.includes(v))).min(1).max(values.length).refine(a=>new Set(a).size===a.length)
const date=z.string().regex(/^20\d\d-\d\d-\d\d$/).refine(v=>datePlus(v,0)===v)
export const schedule=z.object({
 type:z.enum(types),start:date,end:date,days:setOf(days),needs:setOf(needs),
 visits:z.object({slots:setOf(times),minutes:z.number().int().refine(v=>[15,30,45,60,90,120,180,240].includes(v))}).strict().nullable()
}).strict().refine(v=>(v.type===types[0])===!!v.visits)
.refine(v=>v.end>=v.start&&v.end<=datePlus(v.start,365)&&summary(v).count>0)
export type Schedule=z.infer<typeof schedule>
export function summary(v:{start:string;end:string;days:string[];visits:{slots:string[];minutes:number}|null}){
 const start=Date.parse(v.start),span=(Date.parse(v.end)-start)/day+1
 let count=0
 for(let n=0;n<Math.min(366,span);n++){
  if(v.days.includes(days[(new Date(start+n*day).getUTCDay()+6)%7]))count++
 }
 const visits=count*(v.visits?.slots.length||0)
 return {span,count,visits,hours:visits*(v.visits?.minutes||0)/60}
}
export function describe(v:Schedule){
 const s=summary(v)
 return [v.type,v.start+" to "+v.end+" inclusive",v.days.join(", "),"Scheduled days · "+s.count+" of "+s.span,
  ...(v.visits?[v.visits.slots.join(", ")+" · "+v.visits.minutes+" min per visit",s.visits+" visits · "+s.hours+" hours"]:[]),...v.needs]
}
export function totalPence(v:Schedule,rate:number,basis:string,fees:number){
 if(!Number.isSafeInteger(rate)||rate<=0||!Number.isSafeInteger(fees)||fees<0)return null
 const {count,hours,visits}=summary(v)
 const factor=basis==="Whole period"?1:basis==="Day or night"?count:basis==="Visit"?visits:basis==="Hour"?hours:0
 const total=Math.round(rate*factor)+fees
 return factor&&Number.isSafeInteger(total)&&total>0?total:null
}

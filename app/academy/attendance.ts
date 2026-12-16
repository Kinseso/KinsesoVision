export const foundation=["computer","algorithm","phishing","machine","fairness","verification","cleaning","median","forecast","conversion","errors","precision"] as const
export const advanced=["joins","threshold","experiment"] as const
export const classes=[...foundation,...advanced]
export type ClassId=typeof classes[number]
export type Entry={ticks:number[],total:number,date:string}
export const register="kinseso.academy.video.1."
export function read(id:ClassId):Entry|null{
 const data=JSON.parse(localStorage.getItem(register+id)||"null")
 if(!data||!Array.isArray(data.ticks)||!Number.isInteger(data.total)||data.total<1||data.total>36000||!/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(data.date))return null
 const ticks=Array.from(new Set<number>(data.ticks.filter((t:number)=>Number.isInteger(t)&&t>=0&&t<data.total)))
 return {...data,ticks}
}
export function percent(entry:Entry|null){
 return entry?Math.floor(100*entry.ticks.length/entry.total):0
}
// Count distinct tenths of a second only during plausible, continuous playback.
export function addTime(ticks:Set<number>,start:number,end:number,elapsed:number,rate:number){
 if(start<0||end<=start||elapsed>2||elapsed<0||end-start>elapsed*rate+.12)return
 for(let i=Math.floor(start*10);i<Math.floor(end*10);i++)ticks.add(i)
}

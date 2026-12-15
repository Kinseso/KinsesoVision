export const questions=[
 ["Your perspective","Fleet manager","Driver","Claims handler","Technology reviewer","Other visitor"],
 ["How do you handle incident clips today?","Camera memory card","Cloud service","Manual backup","Other method","No current process"],
 ["What happened in the test?","Recovered after reload and saw the altered copy rejected","Checked without reloading","Unable to save","Unable to recover or verify","Didn't try"],
 ["Would you try this in your work?","Yes","Maybe","No","Not applicable"]
]

export const marker="[TrustCloud pilot v1]"
export type Entry={thread:string,at:number,answers:string[]}
export function summarise(rows:Entry[],now:number,days:number){
 const counts=questions.map(([label,...options])=>({label,options:options.map(answer=>({answer,count:0}))}))
 const latest=new Map<string,{at:number,values:number[]}>()
 let valid=0,invalid=0
 for(const {thread,at,answers} of rows){
  if(!Number.isSafeInteger(at)||at<now-days*86400000||at>now)continue
  const values=counts.map(({label,options},i)=>options.findIndex(o=>answers[i]===label+" "+o.answer))
  if(values.includes(-1)){invalid++;continue}
  valid++
  if((latest.get(thread)?.at??-1)<=at)latest.set(thread,{at,values})
 }
 for(const {values} of latest.values())values.forEach((v,i)=>counts[i].options[v].count++)
 const outcomes=counts[2].options
 const actions:string[]=[]
 if(outcomes[3].count)actions.push("Investigate failed recovery first. Reopen the queue after reload and compare the exported bytes with the original.")
 if(outcomes[2].count)actions.push("Reproduce save failures with limited browser storage. Check that the retry instructions work.")
 if(outcomes[1].count||outcomes[4].count)actions.push("Observe an unassisted session. Check whether the reload step is clear.")
 if(!latest.size)actions.push("Invite fleet operators to test the sample. Record how many received the invitation before estimating response rates.")
 else actions.push("Review comments privately in Support. Compare recovery time with the operator’s current method before assessing demand.")
 return {asOf:new Date(now).toISOString(),days,valid,invalid,conversations:latest.size,repeats:valid-latest.size,counts,actions}
}
export type Summary=ReturnType<typeof summarise>
export function reportCSV(data:Summary){
 const rows=[
  ["As of UTC","Window in days","Measure","Answer","Count"],
  ...Object.entries({valid:data.valid,invalid:data.invalid,conversations:data.conversations,repeats:data.repeats}).map(([key,value])=>[data.asOf,data.days,key,"",value]),
  ...data.counts.flatMap(q=>q.options.map(o=>[data.asOf,data.days,q.label,o.answer,o.count]))
 ]
 return rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n")
}

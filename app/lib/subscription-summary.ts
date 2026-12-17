export const monthlyPence = {essential:499,professional:999,premium:2499} as const

type Group={plan:string,status:string,current:boolean,total:number}
export function subscriptionSummary(groups:Group[]){
 const result={active:0,trialing:0,pastDue:0,canceled:0,monthlyPence:0}
 for(const {plan,status,current,total} of groups){
  if(!Object.hasOwn(monthlyPence,plan))continue
  if(status==="past_due")result.pastDue+=total
  if(status==="canceled")result.canceled+=total
  if(!current)continue
  if(status==="trialing")result.trialing+=total
  if(status==="active"){
   result.active+=total
   result.monthlyPence+=monthlyPence[plan as keyof typeof monthlyPence]*total
  }
 }
 return result
}

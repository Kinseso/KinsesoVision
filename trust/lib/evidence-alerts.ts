export type Deadline={
  id:string;created:number;total:number;missing:number;due:number;next:number|null
}
export type Attention={
  checked:number;deadlines?:Deadline[]
  notifications:{id:string;created:number}[]
}
export const warningPeriod=72*3600000

// Never expose account, scene or device details on the lock screen.
// Compare consecutive successful polls. Existing problems stay visible in
// the dashboard without causing a notification storm on reload.
export function alertChange(last:Attention,current:Attention){
  if(current.checked<=last.checked)return null
  const known=new Set(last.notifications.map(n=>n.id))
  const incoming=current.notifications.filter(n=>n.created>=last.checked&&
    n.created<=current.checked&&!known.has(n.id))
  if(incoming.length)return {reason:"incident",id:incoming.length===1?incoming[0].id:null} as const
  const previous=new Map(last.deadlines?.map(c=>[c.id,c]))
  const changes=current.deadlines?.filter(c=>{
    const old=previous.get(c.id)
    if(!old)return c.missing>0||c.created>=last.checked||!!(c.next&&c.next>last.checked+warningPeriod)
    return c.missing>old.missing||c.due>old.due
  })
  if(changes?.length)return {reason:"evidence",id:changes.length===1?changes[0].id:null} as const
  return null
}

export const reminderInterval=7*24*60*60*1000
export function reminderDue(value:string|null,now:number){
 if(value===null)return true
 return /^\d{1,16}$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)<=now
}
export function activeTick(seconds:number,idleMs:number,eligible:boolean){
 return eligible&&idleMs>=0&&idleMs<=30000?Math.min(45,seconds+1):seconds
}

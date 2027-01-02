// The deterministic execution contract is intentionally separate from any future model.
import {sensitive} from "../../app/support/answers.ts"
export type AssistantStatus="pending"|"completed"|"cancelled"|"expired"
export type AssistantTask={id:string,title:string,status:AssistantStatus,expires:number,created:number,incidentId?:string}
export type AssistantSnapshot={checked:number,usage:number,workspaceBytes:number,cameras:number,review:number,verified:number,tasks:AssistantTask[]}
export function validTitle(title:string){
 return title.length>0&&title.length<=120&&title===title.trim()&&!/[\x00-\x1f\x7f]/.test(title)&&!sensitive(title)
}
export function taskView(row:{id:string,title:string,status:string,expires:number,created:number,incidentId?:string},now:number):AssistantTask{
 const status:AssistantStatus=row.status==="pending"?(row.expires<=now?"expired":"pending"):
  row.status==="completed"?"completed":"cancelled"
 return {id:row.id,title:row.title,status,expires:row.expires,created:row.created,
  ...(status==="completed"?{incidentId:row.incidentId}:{})}
}
export type Intent={tool:"check"}|{tool:"incident",title:string}
export function assistantIntent(input:string):Intent|null{
 const q=input.trim()
 if(/^(?:please )?(?:check (?:my )?trustcloud(?: status)?|review (?:my )?trustcloud|show (?:my )?(?:assistant )?tasks)[.!?]?$/i.test(q))return {tool:"check"}
 const match=/^(?:please )?(?:create|prepare|draft) (?:an? )?incident\s*:\s*(.*)$/i.exec(q)
 if(!match)return null
 const title=match[1].trim()
 return validTitle(title)?{tool:"incident",title}:null
}

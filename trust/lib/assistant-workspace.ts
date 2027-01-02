// Private, manually entered workspace items: never implicit model memory.
import {sensitive} from "../../app/support/answers.ts"
export type WorkspaceItem={id:string;kind:"note"|"reminder";title:string;due?:number;status:"open"|"done";created:number}
export function validWorkspaceTitle(s:string){return s.trim()===s&&s.length>=1&&s.length<=120&&!/[\x00-\x1f\x7f]/.test(s)&&!sensitive(s)}
export function dueIsValid(due:number,now:number){return Number.isSafeInteger(due)&&due>now&&due<=now+366*86400000}
export function workspaceView(r:WorkspaceItem):WorkspaceItem{
 return {id:r.id,kind:r.kind,title:r.title,status:r.status,created:r.created,...(r.kind==="reminder"?{due:r.due}:{})}
}

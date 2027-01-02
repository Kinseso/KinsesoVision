import {handleCallback} from "@vercel/queue"
import {parseReminderTick} from "@/trust/reminders"
import {siteSecret} from "@/trust/signing"
import {activeMember} from "@/trust/dispatch"
import {preview} from "@/trust/storage"
export const runtime="nodejs"
export const maxDuration=60
// Private Vercel queue consumer. It deliberately has no public HTTP entry point.
const consume=handleCallback(async message=>{
 if(process.env.KSEE_REMINDER_DELIVERY_ENABLED!=="true"||process.env.VERCEL!=="1"||process.env.VERCEL_ENV!=="production"||process.env.VERCEL_GIT_COMMIT_REF!=="main")return
 const secret=siteSecret(),tick=secret&&parseReminderTick(secret,message)
 if(!tick||!await activeMember(tick.owner))return
 const response=await preview(new Request("https://www.kinsesogroups.co.uk/api/v1/assistant/workspace"),undefined,{reminder:{kind:"tick",tick}})
 if(!response.ok)throw Error("Reminder checkpoint unavailable")
},{retry:(_,meta)=>meta.deliveryCount>=5?{acknowledge:true}:{afterSeconds:30}})
export async function POST(req:Request){return consume(req)}

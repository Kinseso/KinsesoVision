import {sendNotification} from "web-push"
import {send} from "@vercel/queue"
import {activeMember} from "./dispatch"
import {pair} from "./signing"
import type {ReminderPublish,ReminderPush} from "./reminders"
export async function enqueueReminder(work:ReminderPublish){
 await send("ksee-reminder",work.token,{delaySeconds:work.delay,retentionSeconds:604800,idempotencyKey:work.key})
}
// Transport acceptance is not proof of an OS notification or human reading.
export async function pushReminder(secret:string,work:ReminderPush){
 if(!await activeMember(work.tick.owner))return {accepted:false,expired:false}
 try{
  await sendNotification(work.subscription,JSON.stringify({type:"ksee-reminder"}),{
   TTL:300,timeout:5000,urgency:"normal",vapidDetails:{subject:"https://www.kinsesogroups.co.uk/support",...pair(secret,"ksee-reminder-alerts")}
  })
  return {accepted:true,expired:false}
 }catch(error){
  const code=Number((error as {statusCode?:unknown})?.statusCode)
  console.warn("KSEE reminder push not confirmed",Number.isInteger(code)?code:"transport")
  return {accepted:false,expired:code===404||code===410}
 }
}

import {sendNotification} from "web-push"
import {send} from "@vercel/queue"
import {member} from "@/app/lib/roles"
import {reference} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {pair} from "./signing"
import type {Delivery} from "./background"

export async function activeMember(owner:string){
 const ref=reference(owner)
 if(!ref)return false
 const state=await member(ref)
 if(state?.mode==="closed"||state?.mode==="suspended")return false
 return !!(await prisma.user.findUnique({where:{id:owner},select:{password:true}}))?.password
}
export async function notify(secret:string,d:Delivery){
 if(!await activeMember(d.owner))return
 try{
  await sendNotification(d.subscription,JSON.stringify({type:d.type}),{
   TTL:d.type==="call"?45:d.type==="security-test"?60:300,timeout:5000,urgency:"high",
   vapidDetails:{subject:"https://www.kinsesogroups.co.uk/support",...pair(secret,"browser-alerts")}
  })
 }catch(err:any){
  const code=Number(err?.statusCode)
  // Never log subscriptions, payloads or provider responses.
  console.warn("Push delivery failed",Number.isInteger(code)?code:"transport")
  if(code===410||code===404){
   const {prune}=await import("./storage")
   await prune(d)
  }
 }
}
export async function enqueue(token:string,idempotencyKey:string){
 await send("camera-check",token,{delaySeconds:65,retentionSeconds:300,idempotencyKey})
}

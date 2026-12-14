import {getServerSession} from "next-auth"
import {authOptions,activate,enrolled,invitationFor,reference} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {prisma} from "@/lib/prisma"
import bcrypt from "bcrypt"
const reply=(message:string,status:number,key?:string)=>Response.json({message,key},{status,headers:{"Cache-Control":"private, no-store"}})
export async function POST(req:Request){
 const origin=new URL(req.url).origin
 if(req.headers.get("origin")!==origin||origin!==process.env.ACCOUNT_ORIGIN||!req.headers.get("content-type")?.startsWith("application/json"))return reply("Open setup on the main website.",403)
 try{
  const session=await getServerSession(authOptions)
  const id=(session?.user as {id?:string})?.id
  const item=id?await invitationFor(id):null
  if(!id||!item||reference(id)!==item.ref)return reply("Sign in with the invited account.",403)
  if(await enrolled(item))return reply("Already enrolled. Use Staff sign-in.",409)
  const input=await req.json()
  if(!input||typeof input.password!=="string"||!input.password||Buffer.byteLength(input.password)>72)return reply("Check your password.",400)
  const row=await prisma.user.findUnique({where:{id},select:{email:true,password:true}})
  if(!row?.password||!row.email)return reply("Account unavailable.",403)
  if(!await allowAttempt("login",row.email,req.headers))return reply("Try again in 15 minutes.",429)
  if(!await bcrypt.compare(input.password,row.password))return reply("Check your password.",403)
  if(input.action==="start"){
   if(await enrolled(item))return reply("Already enrolled.",409)
   return reply("Enter this private key in your authenticator.",200,item.key)
  }
  if(input.action!=="confirm"||typeof input.otp!=="string"||!await activate(item,input.otp))return reply("Wait for a fresh code and try again.",400)
  return reply("Staff access activated. Sign in again with the next code.",200)
 }catch{return reply("Setup unavailable. Please retry shortly.",503)}
}

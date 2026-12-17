import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {accountName,nameHint} from "@/app/lib/accountName"
import {allowAttempt} from "@/app/lib/accountLimits"
import {prisma} from "@/lib/prisma"

const reply=(message:string,status:number)=>Response.json({message},{status,headers:{"Cache-Control":"private, no-store"}})

export async function POST(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin ||
     request.headers.get("content-type")?.split(";")[0].trim()!=="application/json")return reply("Request rejected.",403)
  const user=(await getServerSession(authOptions))?.user as {id?:string}|undefined
  if(!user?.id)return reply("Sign in again to change your name.",401)
  const body=await request.json().catch(()=>null)
  // A stale tab must never rename the account that signed in after it.
  if(body?.owner!==user.id)return reply("Account changed. Refresh the page and try again.",409)
  const name=accountName(body.name)
  if(!name)return reply(nameHint,400)
  try {
    if(!await allowAttempt("accountName",user.id,request.headers,true))return reply("Please wait 15 minutes before editing your name again.",429)
    const saved=await prisma.user.updateMany({where:{id:user.id,password:{not:null}},data:{name}})
    return saved.count===1?reply("Name saved.",200):reply("Sign in again to change your name.",401)
  }catch{
    return reply("Unable to confirm the change. Refresh to check your name.",503)
  }
}

import {accountName} from "@/app/lib/accountName"
import {allowAttempt} from "@/app/lib/accountLimits"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcrypt"
import {z} from "zod"
export async function POST(r:Request){
 if(process.env.RESEND_API_KEY || process.env.MAIL_FROM)return Response.json({error:"Verify email first"},{status:403})
 if(r.headers.get("origin")!==new URL(r.url).origin)return new Response(null,{status:403})
 const parsed=z.object({email:z.string().trim().email().max(254),name:z.string().transform(accountName).pipe(z.string().min(1)),password:z.string().min(12).refine(x=>Buffer.byteLength(x)<=72)}).safeParse(await r.json().catch(()=>null))
 if(!parsed.success)return Response.json({error:"Check name, email and password (12–72 bytes)."}, {status:400})
 const {name,email,password}=parsed.data
 try {if(!await allowAttempt("signup",email,r.headers,true))return Response.json({error:"Please retry later."},{status:429,headers:{"Retry-After":"900"}})
 await prisma.user.create({data:{name,email:email.toLowerCase(),password:await bcrypt.hash(password,12)}})}
 catch(e){if((e as {code?:string})?.code!=="P2002")return Response.json({error:"Registration temporarily unavailable."},{status:503});return Response.json({error:"Registration unavailable. Try signing in."},{status:409})}
 return Response.json({ok:true})
}

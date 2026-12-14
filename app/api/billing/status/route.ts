import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {billingAccess} from "@/app/lib/billing-access"
import {NextResponse} from "next/server"
export const dynamic="force-dynamic"
export async function GET(){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string}|undefined
 if(!user?.id)return NextResponse.json({error:"Sign in required"},{status:401})
 try{return NextResponse.json(await billingAccess(user.id),{headers:{"Cache-Control":"private, no-store"}})}
 catch{return NextResponse.json({error:"Billing unavailable"},{status:503})}
}

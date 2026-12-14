import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {NextResponse} from "next/server"
export const dynamic="force-dynamic"
const prices:Record<string,string>={essential:"price_1UmXIfJQmRqVm2CuQOaTNboP",professional:"price_1UmXIhJQmRqVm2CuiAbbVRKX",premium:"price_1UmXIjJQmRqVm2CuwlA9hAvL"}
export async function POST(req:Request){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string,email?:string}|undefined
 if(!user?.id)return NextResponse.json({error:"Sign in required"},{status:401})
 const key=process.env.STRIPE_TEST_SECRET_KEY
 if(process.env.KINSESO_BILLING_SANDBOX!=="true"||!key?.startsWith("sk_test_"))return NextResponse.json({error:"Sandbox disabled"},{status:503})
 if(req.headers.get("origin")!==new URL(req.url).origin)return NextResponse.json({error:"Invalid origin"},{status:403})
 const form=await req.formData()
 const plan=String(form.get("plan")||"")
 if(!Object.hasOwn(prices,plan))return NextResponse.json({error:"Invalid plan"},{status:400})
 // Preview only: authenticated checkout is disabled until durable customer mapping and trial reservation are implemented.
 return NextResponse.json({error:"Checkout pending account mapping and duplicate-trial protection"},{status:503})
}

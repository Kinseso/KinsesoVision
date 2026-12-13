import {NextResponse} from "next/server"
import type {NextRequest} from "next/server"
export function middleware(req:NextRequest){
 const host=new URL(process.env.DATABASE_URL||"postgresql://invalid").hostname
 const local=["127.0.0.1","localhost"].includes(host)&&!process.env.VERCEL
 const test=(process.env.TRUST_PREVIEW_SECRET?.length??0)>=32&&process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="trustcloud-development"&&/^ep-old-wind-[a-z0-9]+(-pooler)?\.eu-west-2\.aws\.neon\.tech$/.test(host)
 if(!local&&!test)return new NextResponse("Development package. Use the designated preview database and branch.",{status:503})
 const path=req.nextUrl.pathname
 if(path.startsWith("/api/")&&!/^\/api\/(auth|v1)\//.test(path))return NextResponse.json({error:"Legacy API paused in preview pending access review"},{status:403})
 return NextResponse.next()
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]}

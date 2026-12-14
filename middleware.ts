import {NextResponse} from "next/server"
import type {NextRequest} from "next/server"

export function middleware(req:NextRequest){
 const path=req.nextUrl.pathname
 const env=process.env.VERCEL_ENV
 if(env==="production"&&req.headers.get("x-forwarded-proto")==="http"){
  const secure=new URL("https://www.kinsesogroups.co.uk")
  secure.pathname=path
  secure.search=req.nextUrl.search
  return NextResponse.redirect(secure,308)
 }
 let host=""
 try{host=new URL(process.env.DATABASE_URL||"").hostname}catch{}
 const local=["127.0.0.1","localhost"].includes(host)&&!process.env.VERCEL
 const previewDB=/^ep-old-wind-[a-z0-9]+(-pooler)?\.eu-west-2\.aws\.neon\.tech$/.test(host)
 const test=env==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="trustcloud-development"&&previewDB&&(process.env.TRUST_PREVIEW_SECRET?.length??0)>=32
 const production=env==="production"&&process.env.VERCEL_GIT_COMMIT_REF==="main"&&
   !!host&&!previewDB&&!["127.0.0.1","localhost"].includes(host)&&!!process.env.NEXTAUTH_SECRET
 if(!local&&!test&&!production)return new NextResponse("Service configuration unavailable.",{status:503})
 if(path.startsWith("/api/")&&!/^\/api\/(auth|v1)\//.test(path)&&!["/api/billing/status","/api/billing/checkout","/api/billing/webhook"].includes(path))return NextResponse.json({error:"Legacy endpoint unavailable"},{status:403})
 const response=NextResponse.next()
 if(production)response.headers.set("Strict-Transport-Security","max-age=31536000")
 response.headers.set("Permissions-Policy","camera=(self), microphone=(self), geolocation=(self)")
 response.headers.set("X-Frame-Options","SAMEORIGIN")
 response.headers.set("X-Content-Type-Options","nosniff")
 response.headers.set("Referrer-Policy","same-origin")
 response.headers.set("Content-Security-Policy","frame-ancestors 'self'; object-src 'none'; base-uri 'self'"+(production?"; upgrade-insecure-requests":""))
 if(path.startsWith("/api/")||["/login","/register","/access"].includes(path))response.headers.set("Cache-Control","private, no-store")
 return response
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]}

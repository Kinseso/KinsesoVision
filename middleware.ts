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
 const api=path.startsWith("/api/")
 const privileged=/^\/(login\/staff|staff-setup|admin|trust\/app\/settings)(\/|$)/.test(path)
 const sensitive=api||privileged||/^\/(dashboard|devices|dating|match|social|chat|cloud|creator|community|feed|vault|finance|crypto|terminal|pricing|analytics|academy|business-analysis|recording-check|health|insurance|arrival-partners|report|stats|ai|settings|matchmaking|login|register|access|admin|account|profile|orders|payments|support|studio|trust\/(app|creators))(\/|$)/.test(path)
 const webhook=path==="/api/billing/webhook"||path==="/api/v1/webhooks/billing"
 const site=req.headers.get("sec-fetch-site")
 const unsafe=!["GET","HEAD","OPTIONS"].includes(req.method)
 // Browser-origin signals supplement endpoint authentication, origin and CSRF checks.
 const foreignWrite=api&&unsafe&&!webhook&&(site==="cross-site"||site==="same-site"||req.headers.get("origin")==="null")
 const retired=api&&!/^\/api\/(auth|v1)\//.test(path)&&!["/api/billing/status","/api/billing/checkout","/api/billing/webhook"].includes(path)
 let response:Response
 if(!local&&!test&&!production)response=new NextResponse("Service configuration unavailable.",{status:503})
 else if(retired||foreignWrite)response=NextResponse.json({error:retired?"Legacy endpoint unavailable":"Request origin denied"},{status:403})
 else response=NextResponse.next()

 const headers=response.headers
 if(production)headers.set("Strict-Transport-Security","max-age=31536000")
 headers.set("Permissions-Policy","camera=(self), microphone=(self), geolocation=(self), usb=(), serial=(), hid=()")
 headers.set("X-Frame-Options",privileged?"DENY":"SAMEORIGIN")
 headers.set("X-Content-Type-Options","nosniff")
 headers.set("Referrer-Policy",privileged||/^\/(access|login|register)(\/|$)/.test(path)?"no-referrer":"same-origin")
 headers.set("X-DNS-Prefetch-Control","off")
 const account=privileged||/^\/(login|register|access)(\/|$)/.test(path)
 headers.set("Content-Security-Policy","frame-ancestors "+(privileged?"'none'":"'self'")+"; object-src 'none'; base-uri 'self'"+(account?"; form-action 'self'":"")+(production?"; upgrade-insecure-requests":""))
 if(sensitive||response.status>=400){
  headers.set("Cache-Control","private, no-store")
  headers.set("X-Robots-Tag","noindex, nofollow, noarchive")
  headers.set("Cross-Origin-Resource-Policy","same-origin")
 }
 return response
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]}

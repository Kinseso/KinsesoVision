import {NextResponse} from "next/server"
import type {NextRequest} from "next/server"

function contentPolicy(account:boolean, production:boolean, recordings:boolean) {
 const rules = account
  ? ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-src 'none'"]
  : ["frame-ancestors 'self'", "object-src 'none'", "base-uri 'self'"]
 if(account && process.env.NODE_ENV !== "development"){
  // The Next.js development runtime needs eval. Never allow it in built pages.
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
  rules.push("default-src 'self'", "script-src 'nonce-"+nonce+"' 'strict-dynamic' 'self'",
   "script-src-attr 'none'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
   "connect-src 'self'", "worker-src 'none'")
 }
 if(recordings) rules.push("media-src 'self' blob:")
 if(production) rules.push("upgrade-insecure-requests")
 return rules.join("; ")
}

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
 const recordings=path==="/recording-check" || path==="/trust/app/incidents"
 const account=recordings || /^\/(login|register|access|staff-setup|admin|health\/care-operations|health\/staff-shifts|trust\/app\/settings)(\/|$)/.test(path)
 const sensitive=api||account||/^\/(dashboard|devices|dating|match|social|chat|cloud|creator|community|feed|vault|finance|crypto|terminal|pricing|analytics|academy|business-analysis|recording-check|health|insurance|arrival-partners|report|stats|ai|settings|matchmaking|account|profile|orders|payments|support|studio|trust\/(app|creators))(\/|$)/.test(path)
 const webhook=path==="/api/billing/webhook"||path==="/api/v1/webhooks/billing"
 const site=req.headers.get("sec-fetch-site")
 const unsafe=!["GET","HEAD","OPTIONS"].includes(req.method)
 // Browser-origin signals supplement endpoint authentication, origin and CSRF checks.
 const foreignWrite=api&&unsafe&&!webhook&&(site==="cross-site"||site==="same-site"||req.headers.get("origin")==="null")
 const retired=api&&!/^\/api\/(auth|v1)\//.test(path)&&!["/api/billing/status","/api/billing/checkout","/api/billing/webhook"].includes(path)
 const policy=contentPolicy(account,production,recordings)
 let response:Response
 if(!local&&!test&&!production)response=new NextResponse("Service configuration unavailable.",{status:503})
 else if(retired||foreignWrite)response=NextResponse.json({error:retired?"Legacy endpoint unavailable":"Request origin denied"},{status:403})
 else if(account){
  // Next extracts the nonce from the request CSP when rendering a dynamic page.
  const forwarded=new Headers(req.headers)
  forwarded.set("Content-Security-Policy",policy)
  response=NextResponse.next({request:{headers:forwarded}})
 }else response=NextResponse.next()

 const headers=response.headers
 if(production)headers.set("Strict-Transport-Security","max-age=31536000")
 const devices=account?"camera=(), microphone=(), geolocation=(), display-capture=()":"camera=(self), microphone=(self), geolocation=(self)"
 headers.set("Permissions-Policy",devices+", usb=(), serial=(), hid=()")
 headers.set("X-Frame-Options",account?"DENY":"SAMEORIGIN")
 headers.set("X-Content-Type-Options","nosniff")
 headers.set("Referrer-Policy",account?"no-referrer":"same-origin")
 headers.set("X-DNS-Prefetch-Control","off")
 headers.set("Content-Security-Policy",policy)
 if(sensitive||response.status>=400){
  headers.set("Cache-Control","private, no-store")
  headers.set("X-Robots-Tag","noindex, nofollow, noarchive")
  headers.set("Cross-Origin-Resource-Policy","same-origin")
 }
 return response
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]}

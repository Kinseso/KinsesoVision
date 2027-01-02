// Disposable preview-build proof only. Never merge this script into a production release.
import {createHash} from "node:crypto"
const branch="release-tools/ksee-queue-preview-probe-20270102", team="team_v2QTNgq3ys8zx9Lu3t46Dusg", project="prj_F8tp6Op08r2MXsFltxHWL2fG73fq"
const env=process.env
function validScope(e){
 return e.VERCEL==="1"&&e.VERCEL_ENV==="preview"&&(!e.VERCEL_TARGET_ENV||e.VERCEL_TARGET_ENV==="preview")&&e.VERCEL_GIT_COMMIT_REF===branch&&e.VERCEL_GIT_PROVIDER==="github"&&e.VERCEL_GIT_REPO_OWNER?.toLowerCase()==="kinseso"&&e.VERCEL_GIT_REPO_SLUG?.toLowerCase()==="kinsesovision"&&e.VERCEL_PROJECT_ID===project&&/^dpl_[A-Za-z0-9]+$/.test(e.VERCEL_DEPLOYMENT_ID||"")
}
if(!validScope(env)){console.log("KSEE_PREVIEW_PROBE_SKIPPED scope unavailable or not exact preview branch");process.exit(0)}
let claims
try{
 const parts=env.VERCEL_OIDC_TOKEN?.split(".")
 if(parts?.length!==3)throw Error("missing token")
 claims=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"))
}catch{console.log("KSEE_PREVIEW_PROBE_SKIPPED preview OIDC unavailable");process.exit(0)}
if(claims.environment!=="preview"||claims.project_id!==project||claims.owner_id!==team||claims.deployment_id!==env.VERCEL_DEPLOYMENT_ID||!Number.isFinite(Number(claims.exp))||Number(claims.exp)<=Date.now()/1000||!(claims.iss==="https://oidc.vercel.com"||claims.iss==="https://oidc.vercel.com/kingsley-iziegbe-agbeso-s-projects")){
 console.log("KSEE_PREVIEW_PROBE_SKIPPED OIDC scope did not match exact preview deployment");process.exit(0)
}
const deploymentId=env.VERCEL_DEPLOYMENT_ID
const nonce=createHash("sha256").update("kinseso-preview-packaging-probe-v1:"+deploymentId).digest("hex")
try{
 // The official queue API validates OIDC signature and project/environment/deployment scope.
 // One request, one idempotency key, no retries, no DB access, no personal information.
 const response=await fetch("https://iad1.vercel-queue.com/api/v3/topic/ksee-reminder",{
  method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
  headers:{"Authorization":"Bearer "+env.VERCEL_OIDC_TOKEN,"Content-Type":"application/json","Vqs-Deployment-Id":deploymentId,"Vqs-Retention-Seconds":"600","Vqs-Delay-Seconds":"120","Vqs-Idempotency-Key":nonce},
  body:JSON.stringify({kind:"ksee-packaging-probe",nonce,deploymentId})
 })
 if(response.status===201)console.log("KSEE_PREVIEW_PROBE_PUBLISH_ACCEPTED "+nonce+" status="+response.status)
 else console.log("KSEE_PREVIEW_PROBE_NOT_CONFIRMED status="+response.status)
 await response.body?.cancel().catch(()=>{})
}catch{console.log("KSEE_PREVIEW_PROBE_NOT_CONFIRMED transport")}

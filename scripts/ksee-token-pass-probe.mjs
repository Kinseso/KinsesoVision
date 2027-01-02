// Disposable synthetic preview build only. Never merge this script into production.
import {interpret,modelName,modelEndpoint} from "../trust/lib/model-planner.ts"
const branch="release-tools/ksee-token-pass-preview-20270102",project="prj_F8tp6Op08r2MXsFltxHWL2fG73fq"
const env=process.env
const exact=env.VERCEL==="1"&&env.VERCEL_ENV==="preview"&&(!env.VERCEL_TARGET_ENV||env.VERCEL_TARGET_ENV==="preview")&&env.VERCEL_GIT_COMMIT_REF===branch&&env.VERCEL_GIT_PROVIDER==="github"&&env.VERCEL_GIT_REPO_OWNER?.toLowerCase()==="kinseso"&&env.VERCEL_GIT_REPO_SLUG?.toLowerCase()==="kinsesovision"&&env.VERCEL_PROJECT_ID===project&&/^dpl_[A-Za-z0-9]+$/.test(env.VERCEL_DEPLOYMENT_ID||"")
if(!exact||!env.KSEE_TOKEN_PASS_API_KEY){console.log("KSEE_TOKEN_PASS_PROBE_SKIPPED exact isolated preview/key unavailable");process.exit(0)}
let called=0,reserved=0,status=0,meta,usage
const result=await interpret("Could you show how my cloud storage is doing?",{enabled:true,key:env.KSEE_TOKEN_PASS_API_KEY},async()=>++reserved===1,async(url,options)=>{
 if(++called!==1||url!==modelEndpoint)throw Error("Unexpected transport")
 // Exactly one synthetic call; no user session, account, evidence, file or DB. Never use a generic key/OIDC.
 const body=JSON.parse(options.body)
 if(body.model!==modelName||body.providerOptions?.gateway?.only?.join(",")!=="token-pass"||body.providerOptions?.gateway?.zeroDataRetention!==true||body.max_tokens!==180)throw Error("Unsafe probe configuration")
 const response=await fetch(url,options)
 status=response.status
 if(response.ok){
  const raw=await response.clone().text()
  if(raw.length<=64000){
   const parsed=JSON.parse(raw)
   meta=parsed?.choices?.[0]?.message?.provider_metadata?.gateway
   usage=parsed?.usage
  }
 }
 return response
})
if(called===1&&reserved===1&&status===200&&result.source==="model"&&result.command==="Check my TrustCloud"&&meta?.routing?.finalProvider==="token-pass"&&meta?.routing?.originalModelId===modelName&&meta?.routing?.canonicalSlug===modelName){
 // Log strictly bounded nonpersonal billing/routing metadata; never full response, prompt, key or account identifiers.
 const decimal=x=>typeof x==="string"&&/^\d+(\.\d+)?$/.test(x)&&x.length<40?x:"unreported"
 const count=x=>Number.isSafeInteger(x)&&x>=0?x:"unreported"
 const generation=typeof meta.generationId==="string"&&/^gen_[A-Za-z0-9]+$/.test(meta.generationId)&&meta.generationId.length<100?meta.generationId:"unreported"
 console.log("KSEE_TOKEN_PASS_PROBE_ACCEPTED",JSON.stringify({provider:"token-pass",model:modelName,status,promptTokens:count(usage?.prompt_tokens),completionTokens:count(usage?.completion_tokens),cost:decimal(meta.cost),gatewayCost:decimal(meta.gatewayCost),generationId:generation}))
}else console.log("KSEE_TOKEN_PASS_PROBE_NOT_CONFIRMED",JSON.stringify({status,called,reserved,source:result.source}))

import {handleCallback} from "@vercel/queue"
import {createHash} from "node:crypto"
export const runtime="nodejs"
export const maxDuration=60
// Disposable preview only. No database, identity or push imports or calls.
const consume=handleCallback(async message=>{
 const env=process.env,d=env.VERCEL_DEPLOYMENT_ID,p=message as {kind?:unknown;nonce?:unknown;deploymentId?:unknown}
 if(env.VERCEL!=="1"||env.VERCEL_ENV!=="preview"||env.VERCEL_GIT_COMMIT_REF!=="release-tools/ksee-queue-preview-probe-20270102"||env.VERCEL_PROJECT_ID!=="prj_F8tp6Op08r2MXsFltxHWL2fG73fq"||!d||p?.kind!=="ksee-packaging-probe"||p.deploymentId!==d)return
 const expected=createHash("sha256").update("kinseso-preview-packaging-probe-v1:"+d).digest("hex")
 if(p.nonce===expected)console.log("KSEE_PREVIEW_PRIVATE_QUEUE_RECEIPT "+expected)
},{retry:()=>({acknowledge:true})})
export async function POST(req:Request){return consume(req)}

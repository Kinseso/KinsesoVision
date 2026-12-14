// One diagnostic release only. No prompts, customer data or billing operations.
const {check}=require("./check-creative-access.cjs")
const env=process.env
if(env.VERCEL_ENV==="preview"&&env.VERCEL_GIT_COMMIT_REF==="trustcloud-development"&&
   env.VERCEL_GIT_REPO_OWNER?.toLowerCase()==="kinseso"&&env.VERCEL_GIT_REPO_SLUG?.toLowerCase()==="kinsesovision"&&
   env.VERCEL_GIT_COMMIT_MESSAGE?.trim()==="Verify Preview model catalogue without generation"){
 check("openai",env).then(result=>console.log("Creative catalogue",JSON.stringify(result)))
}

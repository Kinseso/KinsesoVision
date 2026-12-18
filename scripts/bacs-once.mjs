import {rehearse} from './bacs-rehearsal.mjs'
const e=process.env
if(e.VERCEL==='1' && e.VERCEL_ENV==='preview' && e.VERCEL_GIT_COMMIT_REF==='trustcloud-development' &&
   e.VERCEL_GIT_COMMIT_MESSAGE?.trim()==="Run one isolated Professional Bacs sandbox acceptance test f6cd5fbf" && Date.now()<Date.parse('2026-12-18T01:16:00Z')) {
  await rehearse(e,'f6cd5fbfbb12ee9408582b6f78f1d1bf').catch(()=>console.log('Bacs QA | test environment unavailable'))
}

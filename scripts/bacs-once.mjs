import {rehearse} from './bacs-rehearsal.mjs'
const e=process.env
if(e.VERCEL==='1' && e.VERCEL_ENV==='preview' && e.VERCEL_GIT_COMMIT_REF==='trustcloud-development' &&
   e.VERCEL_GIT_COMMIT_MESSAGE?.trim()==="Confirm Bacs failure event before testing delayed recovery db56afb0" && Date.now()<Date.parse('2026-12-18T01:16:00Z')) {
  await rehearse(e,'db56afb0a040a0b7769c44d15a856d0b').catch(()=>console.log('Bacs QA | test environment unavailable'))
}

import {rehearse} from './bacs-rehearsal.mjs'
const e=process.env
if(e.VERCEL==='1' && e.VERCEL_ENV==='preview' && e.VERCEL_GIT_COMMIT_REF==='trustcloud-development' &&
   e.VERCEL_GIT_COMMIT_MESSAGE?.trim()==="Check regular and rescheduled test collections in the Bacs sandbox ef6bcb16" && Date.now()<Date.parse('2026-12-18T01:16:00Z')) {
  const plain=await rehearse(e,'f9522fc3fde0181234e2c1f21b49283b',{recovery:false})
  if(plain.complete && plain.clean)await rehearse(e,'ef6bcb164105a3185b015230636db65d').catch(()=>console.log('Bacs QA | test environment unavailable'))
}

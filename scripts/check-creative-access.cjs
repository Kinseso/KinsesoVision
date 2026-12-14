// Operator-only metadata checks. Never send a prompt, upload media or change settings.
const targets = {
 openai: {
  key:"OPENAI_API_KEY", url:"https://api.openai.com/v1/models",
  headers:key=>({Authorization:"Bearer "+key}),
  ids:body=>body.data.map(row=>row.id),
  models:["omni-moderation-latest","gpt-4.1-mini","gpt-4.1-nano","gpt-image-2","gpt-image-2.6-flare","gpt-image-2.6-sunburst","gpt-image-2.5-flare","tts-1","gpt-4o-mini-tts","whisper-1"]
 },
 google: {
  key:"GEMINI_API_KEY", url:"https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
  headers:key=>({"x-goog-api-key":key}),
  ids:body=>body.models.map(row=>row.name.replace(/^models\//,"")),
  models:["gemini-2.5-flash","veo-3.0-generate-001"]
 },
 elevenlabs: {
  key:"ELEVENLABS_API_KEY", url:"https://api.elevenlabs.io/v1/models",
  headers:key=>({"xi-api-key":key}),
  ids:body=>body.map(row=>row.model_id), models:["eleven_multilingual_v2"]
 },
 runway: {
  key:"RUNWAY_API_SECRET", url:"https://api.dev.runwayml.com/v1/organization",
  headers:key=>({Authorization:"Bearer "+key,"X-Runway-Version":"2024-11-06"})
 }
}
async function check(provider, env, send=fetch){
 if(!Object.hasOwn(targets,provider))return {ok:false,status:"unknown provider"}
 const target=targets[provider],key=env[target.key]?.trim()
 if(!key)return {ok:false,status:"missing credential"}
 try{
  const res=await send(target.url,{method:"GET",headers:target.headers(key),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)})
  if(!res.ok){await res.body?.cancel();return {ok:false,status:"metadata unavailable",http:res.status}}
  const body=await res.json()
  if(!target.ids){
   if(typeof body?.tier!=="object"||!body.tier)throw Error()
   return {ok:true,status:"organization readable, model access unknown"}
  }
  const ids=new Set(target.ids(body))
  const listed=target.models.filter(model=>ids.has(model))
  return {ok:listed.length>0,status:"catalogue only",listed}
 }catch{return {ok:false,status:"metadata check failed"}}
}
module.exports={check}
if(require.main===module){
 check(process.argv[2],process.env).then(result=>{
  console.log(JSON.stringify(result))
  if(!result.ok)process.exitCode=1
 })
}

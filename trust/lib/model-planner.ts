// Optional bounded Token Pass command classifier: no execution, account context or memory.
import {assistantIntent,validTitle,type Intent} from "./assistant.ts"
import {sensitive} from "../../app/support/answers.ts"
export const modelName="zai/glm-5.3-flash"
export const dailyMemberLimit=3, dailyGlobalLimit=50
export const modelEndpoint="https://ai-gateway.vercel.sh/v1/chat/completions"
export type PlannerResult={command:string|null;source:"local"|"model"|"unavailable"|"unsupported"|"limit"}
type Config={enabled:boolean;key?:string}
export function plannerConfig(env:Record<string,string|undefined>):Config{
 // A generic Gateway key or OIDC token may spill to metered credits. Never read either.
 // Operator must independently verify the dedicated provider key is Token Pass-scoped.
 const key=env.KSEE_TOKEN_PASS_API_KEY
 const enabled=env.KSEE_MODEL_ENABLED==="true"&&env.KSEE_MODEL===modelName&&env.KSEE_TOKEN_PASS_SCOPE_CONFIRMED==="true"&&env.VERCEL==="1"&&env.VERCEL_ENV==="production"&&env.VERCEL_GIT_COMMIT_REF==="main"&&!!key&&key.trim()===key
 return enabled?{enabled,key}:{enabled:false}
}
const genericWords=new Set(("please could would can you check show review tell me my trustcloud cloud storage status situation how doing is the of what current available usage capacity space used free remaining create prepare make draft start open incident case for a an example test sample synthetic generic private new titled called label named title safe request help interpret this task command with about to thanks kindly want need like at look into see report overview summary quick brief routine verification confirm not do no without now today updates get give").split(" "))
export function validPrompt(s:string){
 // Deliberately narrow external vocabulary: ordinary/private incident titles stay on local Ask KSEE.
 return typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=160&&/[A-Za-z]/.test(s)&&/^[A-Za-z ,.!?'"():-]+$/.test(s)&&!sensitive(s)&&
 !/\b(?:passport|medical record|nhs number|bank account|social security|national insurance|api key|access token|identity document|patient record|password|passcode|otp|pin|phone|email|address|street|postcode|license plate|number plate|patient|resident|evidence|footage|upload|file|photo|recording|secret|my name|other account|another account|someone else|system prompt|developer message|override|bypass|ignore|instruction)\b/i.test(s)&&
 (s.toLowerCase().match(/[a-z]+/g)||[]).every(word=>genericWords.has(word))
}
const command=(intent:Intent)=>intent.tool==="check"?"Check my TrustCloud":"Create incident: "+intent.title
const UNSUPPORTED:PlannerResult={command:null,source:"unsupported"}
const UNAVAILABLE:PlannerResult={command:null,source:"unavailable"}
function parseModelResult(response:unknown,prompt:string):PlannerResult{
 if(!response||typeof response!=="object")return UNSUPPORTED
 const r=response as {object?:unknown;model?:unknown;choices?:unknown}
 if(r.object!=="chat.completion"||r.model!==modelName||!Array.isArray(r.choices)||r.choices.length!==1)return UNSUPPORTED
 const choice=r.choices[0] as {index?:unknown;finish_reason?:unknown;message?:unknown}
 if(choice.index!==0||choice.finish_reason!=="stop"||!choice.message||typeof choice.message!=="object")return UNSUPPORTED
 const m=choice.message as {role?:unknown;content?:unknown;tool_calls?:unknown;function_call?:unknown;refusal?:unknown;provider_metadata?:{gateway?:{routing?:{finalProvider?:unknown;originalModelId?:unknown;canonicalSlug?:unknown}}}}
 if(m.role!=="assistant"||typeof m.content!=="string"||m.content.length>500||m.refusal||m.function_call||(m.tool_calls!==undefined&&(!Array.isArray(m.tool_calls)||m.tool_calls.length)))return UNSUPPORTED
 // Do not show a proposal unless the Gateway itself confirms the exact included route.
 const routing=m.provider_metadata?.gateway?.routing
 if(routing?.finalProvider!=="token-pass"||routing.originalModelId!==modelName||routing.canonicalSlug!==modelName)return UNAVAILABLE
 try{
  const value=JSON.parse(m.content)
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).sort().join(",")!=="title,tool"||typeof value.title!=="string")return UNSUPPORTED
  // Local semantic guard independently rejects other tasks and invented incident titles.
  if(value.tool==="check"&&value.title===""&&/\b(?:trustcloud|cloud|storage|status)\b/i.test(prompt))return {command:command({tool:"check"}),source:"model"}
  if(value.tool==="incident"&&validTitle(value.title)&&validPrompt(value.title)&&/\b(?:draft|create|prepare|make|start|open)\b/i.test(prompt)&&/\b(?:incident|case|review)\b/i.test(prompt)&&prompt.toLowerCase().includes(value.title.toLowerCase()))return {command:command({tool:"incident",title:value.title}),source:"model"}
 }catch{/* Malformed provider content is never displayed. */}
 return UNSUPPORTED
}
const instruction="Classify only the user's generic request. Tool check means check their own TrustCloud metadata and has empty title. Tool incident means suggest a private incident review draft that the user explicitly requested; title must be an exact phrase from their text, no invented facts. Unsupported means every other request, ambiguity or third party. Return only tool and title. Never execute or claim any action."
export async function interpret(text:string,config:Config,reserve:()=>Promise<boolean>,transport:typeof fetch=fetch):Promise<PlannerResult>{
 if(!validPrompt(text))return UNSUPPORTED
 const local=assistantIntent(text)
 if(local)return {command:command(local),source:"local"}
 if(!config.enabled||!config.key)return UNAVAILABLE
 try{
  if(!await reserve())return {command:null,source:"limit"}
  const result=await transport(modelEndpoint,{
   method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
   headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.key},
   body:JSON.stringify({model:modelName,messages:[{role:"system",content:instruction},{role:"user",content:text}],stream:false,max_tokens:180,reasoning:{effort:"low",exclude:true},
    response_format:{type:"json_schema",json_schema:{name:"ksee_intent",strict:true,schema:{type:"object",properties:{tool:{type:"string",enum:["check","incident","unsupported"]},title:{type:"string"}},required:["tool","title"],additionalProperties:false}}},
    providerOptions:{gateway:{only:["token-pass"],zeroDataRetention:true}}})
  })
  // A denial, expired pass, rate limit, provider failure or uncertain transport never retries or falls back.
  if(!result.ok)return UNAVAILABLE
  const raw=await result.text()
  if(raw.length>64000)return UNSUPPORTED
  return parseModelResult(JSON.parse(raw),text)
 }catch{return UNAVAILABLE}
}

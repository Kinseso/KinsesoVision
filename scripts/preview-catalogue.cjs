// Single development acceptance run. No HTTP handler or user-controlled input.
const {check}=require("./check-creative-access.cjs")
const {openAI,generate}=require("../app/lib/creative/provider.ts")
const models={textModel:"gpt-4.1-mini",voiceModel:"tts-1",imageModel:"gpt-image-2",transcriptionModel:"whisper-1",videoModel:"disabled"}
const steps=[
 ["script",2,models.textModel,"Write a 10 word script for a blue ceramic cup."],
 ["assistant",2,models.textModel,"Suggest a single camera angle for a blue ceramic cup."],
 ["voice",1,models.voiceModel,"A blue cup in the morning sun."],
 ["transcribe",1,models.transcriptionModel,"Transcribe this synthetic sample."],
 ["image",10,models.imageModel,"A blue ceramic cup on a plain white table. No text."],
 ["edit",15,models.imageModel,"Change the cup to orange and enhance the lighting."]
]
const reservation=steps.reduce((sum,s)=>sum+s[1],0)
function wave(bytes){
 if(!bytes.length||bytes.length%2||bytes.length>480000)throw Error()
 const n=Math.floor(bytes.length/6)*2
 const b=Buffer.alloc(44+2*n)
 b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8)
 b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
 b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32)
 b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(n*2,40)
 for(let i=0;i<n;i++)b.writeInt16LE(bytes.readInt16LE(2*Math.floor(i*1.5)),44+2*i)
 return "data:audio/wav;base64,"+b.toString("base64")
}
async function suite(env,send,claim,record){
 const available=await check("openai",env,send)
 if(!available.listed?.includes("omni-moderation-latest")||reservation>100||!await claim(reservation))return
 await record("catalogue",available.listed)
 let image,audio
 for(const [kind,cap,model,prompt] of steps){
  if(!available.listed.includes(model)||kind==="edit"&&!image||kind==="transcribe"&&!audio)continue
  let paid=false,stop=false
  const result={cap,ok:false}
  const provider=openAI(env.OPENAI_API_KEY,async(url,init)=>{
   if(url!=="https://api.openai.com/v1/moderations"){
    if(paid||init.method!=="POST")throw Error()
    paid=true
    if(kind==="voice")init.body=JSON.stringify({...JSON.parse(init.body),response_format:"pcm"})
   }
   const response=await send(url,init)
   if(!response.ok){result.http=response.status;stop=[401,429].includes(response.status)||response.status>=500}
   if(response.ok&&!url.endsWith("moderations")&&["assistant","script","image","edit"].includes(kind)){
    const u=(await response.clone().json()).usage
    if(!Number.isSafeInteger(u?.input_tokens)||!Number.isSafeInteger(u?.output_tokens)){stop=true;throw Error()}
    result.input=u.input_tokens;result.output=u.output_tokens
    result.maxMicroUSD=Math.ceil(["image","edit"].includes(kind)?8*u.input_tokens+30*u.output_tokens:0.4*u.input_tokens+1.6*u.output_tokens)
    if(result.maxMicroUSD>cap*10000)stop=true
   }
   return response
  },models)
  try{
   const {bytes}=await generate(provider,{kind,prompt,rights:true,consent:true,requestId:crypto.randomUUID(),
     ...(kind==="edit"?{image}:kind==="transcribe"?{audio}:{})})
   result.bytes=bytes.length
   if(kind==="voice"){
    audio=wave(bytes);result.maxMicroUSD=15*prompt.length
   }else if(kind==="transcribe"){
    result.maxMicroUSD=6000
    if(!/cup/i.test(bytes.toString()))throw Error()
   }else if(kind==="image"||kind==="edit"){
    const sharp=require("sharp"),decoded=sharp(bytes,{limitInputPixels:1024*1024})
    const meta=await decoded.metadata()
    if(meta.width!==1024||meta.height!==1024||meta.format!=="png")throw Error()
    const small="data:image/png;base64,"+(await decoded.resize(256,256).png().toBuffer()).toString("base64")
    if(kind==="image")image=small
    else if(small===image)throw Error()
   }else if(!/cup/i.test(bytes.toString()))throw Error()
   result.ok=true
  }catch{if(paid&&!result.http&&!result.bytes)stop=true}
  await record(kind,result)
  if(stop)return
 }
}
async function run(env){
 if(env.VERCEL_ENV!=="preview"||env.VERCEL_GIT_COMMIT_REF!=="trustcloud-development"||
   env.VERCEL_GIT_REPO_OWNER?.toLowerCase()!=="kinseso"||env.VERCEL_GIT_REPO_SLUG?.toLowerCase()!=="kinsesovision"||
   env.VERCEL_GIT_COMMIT_MESSAGE?.trim()!=="Run reserved Creative Pilot development acceptance"||env.CREATIVE_SPEND_APPROVED)return
 const db=new (require("@prisma/client").PrismaClient)()
 try{
  await suite(env,fetch,async cents=>await db.$executeRaw`UPDATE "CreativeAcceptance" SET started=now(),reservation_us_cents=${cents}::int
   WHERE campaign='dec14-creative-qa' AND started IS NULL AND expires>now() AND reservation_us_cents=0
   AND NOT EXISTS (SELECT 1 FROM "BusinessConfig")`===1,async(k,v)=>{
   await db.$executeRaw`UPDATE "CreativeAcceptance" SET results=results||${JSON.stringify({[k]:v})}::jsonb WHERE campaign='dec14-creative-qa'`
  })
 }finally{await db.$disconnect()}
}
module.exports={suite,wave}
if(require.main===module)run(process.env).catch(()=>console.log("Pilot QA stopped safely"))

import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {activeMember} from "@/trust/dispatch"
import {createHash} from "node:crypto"
import {z} from "zod"
import {plannerConfig,interpret,validPrompt,dailyMemberLimit,dailyGlobalLimit} from "@/trust/lib/model-planner"
export const dynamic="force-dynamic"
export const runtime="nodejs"
const respond=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
async function memberId(){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean}|undefined
 return user?.id&&!user.staffVerified&&!user.adminVerified&&await activeMember(user.id)?user.id:null
}
async function reserve(owner:string){
 // Serialize the tiny quota ledger in its own transaction. Never keep a DB lock during model IO.
 const day=new Date().toISOString().slice(0,10)
 const subject=createHash("sha256").update(owner).digest("hex")
 return prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233992)`
  await tx.kseePlannerQuota.deleteMany({where:{day:{lt:day}}})
  const [global,mine]=await Promise.all([
   tx.kseePlannerQuota.findUnique({where:{day_subject:{day,subject:"global"}}}),
   tx.kseePlannerQuota.findUnique({where:{day_subject:{day,subject}}})
  ])
  if((global?.count||0)>=dailyGlobalLimit||(mine?.count||0)>=dailyMemberLimit)return false
  for(const key of ["global",subject])await tx.kseePlannerQuota.upsert({
   where:{day_subject:{day,subject:key}},create:{day,subject:key,count:1},update:{count:{increment:1}}
  })
  return true
 })
}
export async function GET(){
 try{
  if(!await memberId())return respond({message:"Personal member required"},401)
  return respond({data:{enabled:plannerConfig(process.env).enabled}})
 }catch{return respond({message:"Planner unavailable"},503)}
}
export async function POST(req:Request){
 try{
  if(req.headers.get("origin")!==new URL(req.url).origin)return respond({message:"Invalid origin"},403)
  const owner=await memberId()
  if(!owner)return respond({message:"Personal member required"},401)
  if(Number(req.headers.get("content-length")||0)>2048)return respond({message:"Request too large"},400)
  const raw=await req.text()
  if(raw.length>2048)return respond({message:"Request too large"},400)
  const input=z.object({text:z.string().refine(validPrompt),consent:z.literal(true)}).strict().safeParse(JSON.parse(raw))
  if(!input.success)return respond({message:"A short non-sensitive request and explicit consent are required"},400)
  return respond({data:await interpret(input.data.text,plannerConfig(process.env),()=>reserve(owner))})
 }catch(error){return respond({message:"Planner unavailable; use the local commands"},error instanceof SyntaxError?400:503)}
}

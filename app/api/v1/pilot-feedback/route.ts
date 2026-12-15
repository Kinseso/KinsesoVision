import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {allowAttempt} from "@/app/lib/accountLimits"
import {prisma} from "@/lib/prisma"
import {marker,summarise,type Entry} from "@/app/lib/pilot-feedback"

export const dynamic="force-dynamic"
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}})
export async function GET(req:Request){
 const user=(await getServerSession(authOptions))?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean}|undefined
 if(!user?.id||user.staffVerified!==true||user.adminVerified!==true)return reply({error:"Administrator required"},403)
 const window=new URL(req.url).searchParams.get("days")
 if(window!=="7"&&window!=="30")return reply({error:"Choose 7 or 30 days."},400)
 const days=Number(window),now=Date.now(),since=now-days*86400000
 try{
  if(!await allowAttempt("pilot",user.id,req.headers))return reply({error:"Please retry later."},429)
  // Only return ordinal thread numbers and fixed question lines to the server.
  const rows=await prisma.$queryRaw<Entry[]>`
   SELECT dense_rank() OVER (ORDER BY s.id)::text AS thread,
          (m->>'time')::float8 AS "at",
          (string_to_array(m->>'text',chr(10)))[2:5] AS answers
   FROM "SupportDesk" s CROSS JOIN LATERAL jsonb_array_elements(s.messages) m
   WHERE s.updated >= ${new Date(since)} AND m->>'staff'='false'
     AND split_part(m->>'text',chr(10),1)=${marker}
     AND m->>'time' ~ '^[0-9]{13}$' AND (m->>'time') >= ${String(since)}
   LIMIT 5001`
  if(rows.length>5000)return reply({error:"Report too large. Request a smaller period."},422)
  return reply(summarise(rows,now,days))
 }catch{return reply({error:"Review data unavailable. Try again later."},503)}
}

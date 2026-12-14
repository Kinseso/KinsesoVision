import {onConnectionFailure} from "@/app/lib/accountLimits"
import {prisma} from "@/lib/prisma"
export const dynamic="force-dynamic"
export async function GET(){
 try{
  await onConnectionFailure(()=>prisma.$queryRaw`SELECT id,email,name,password FROM "User" LIMIT 0`)
  return Response.json({status:"available",mode:"beta"})
 }catch{
  return Response.json({status:"unavailable"},{status:503})
 }
}

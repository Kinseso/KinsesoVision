import {billing,receipt} from "@/app/payments/receipts"
import {prisma} from "@/lib/prisma"
export async function POST(req:Request){
 if(!billing(process.env).receiptsConfigured)return new Response(null,{status:503})
 if(Number(req.headers.get("content-length"))>512000)return new Response(null,{status:413})
 let payment
 try{
  payment=receipt(await req.text(),req.headers.get("stripe-signature")||"",process.env.STRIPE_RECEIPT_SECRET!,process.env.STRIPE_PAYMENT_LINK_ID!)
 }catch{return new Response(null,{status:400})}
 if(payment){
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "CheckoutReceipts"(id text PRIMARY KEY, amount bigint NOT NULL, currency text NOT NULL, created timestamptz DEFAULT now())`
  await prisma.$executeRaw`INSERT INTO "CheckoutReceipts"(id,amount,currency) VALUES(${payment.id},${payment.amount},${payment.currency}) ON CONFLICT(id) DO NOTHING`
 }
 return new Response(null,{status:200})
}

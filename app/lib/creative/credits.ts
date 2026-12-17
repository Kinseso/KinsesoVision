import {createHmac,timingSafeEqual} from "node:crypto"
import {z} from "zod"
import type {Kind} from "./policy"
export const categories=["image","text","voice","video"] as const
export type Category=typeof categories[number]
export function category(kind:Kind):Category{
 if(kind==="edit"||kind==="cutout"||kind==="image")return "image"
 return kind==="voice"||kind==="video"?kind:"text"
}
export const grant=z.object({
 category:z.enum(categories),credits:z.number().int().min(1).max(500),pence:z.number().int().min(50).max(100000),
 order:z.string().uuid()
}).strict()
export type Order=z.infer<typeof grant>
export function sign(key:string,owner:string,customer:string,order:Order){
 return createHmac("sha256",key).update(JSON.stringify(["studio-test-v1",owner,customer,grant.parse(order)])).digest("hex")
}
const session=z.object({
 id:z.string().regex(/^cs_test_[a-zA-Z0-9]+$/),livemode:z.literal(false),mode:z.literal("payment"),status:z.literal("complete"),
 payment_status:z.literal("paid"),currency:z.literal("gbp"),customer:z.string(),amount_total:z.number().int(),
 metadata:z.object({studio:z.string().max(400),signature:z.string().regex(/^[0-9a-f]{64}$/)}),
 payment_intent:z.object({status:z.literal("succeeded"),amount_received:z.number().int(),currency:z.literal("gbp"),
 latest_charge:z.object({paid:z.literal(true),amount_refunded:z.literal(0),disputed:z.literal(false)})})
})
export function verifyOrder(input:unknown,owner:string,customer:string,key:string){
 const s=session.parse(input)
 const order=grant.parse(JSON.parse(s.metadata.studio))
 if(!key||s.customer!==customer||order.pence!==s.amount_total||order.pence!==s.payment_intent.amount_received||
  !timingSafeEqual(Buffer.from(sign(key,owner,customer,order)),Buffer.from(s.metadata.signature)))throw Error("Order mismatch")
 return order
}

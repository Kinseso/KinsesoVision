import {prisma} from "@/lib/prisma"
import {defaults,validate,tierKeys,type Settings} from "./business-settings"
import {stripeConfig,stripeRequest} from "./stripe-billing"
import {livePriceChangesAllowed} from "../payments/config"
import type {Tier} from "./entitlements"
import {createHash} from "node:crypto"
type Prices=Record<Tier,string>
export type Version={revision:number,settings:Settings,prices:Prices}
export async function current(){
 const live=process.env.VERCEL_ENV==="production"
 const [row]=await prisma.$queryRaw<Version[]>`SELECT revision,settings,prices FROM "BusinessConfig" ORDER BY revision DESC LIMIT 1`
 if(row)return {...row,settings:validate(row.settings,live)}
 return {revision:0,settings:defaults(live),prices:null}
}
export async function syncPrices(before:Awaited<ReturnType<typeof current>>,settings:Settings){
 const changed=tierKeys.filter(k=>settings.plans[k].pence!==before.settings.plans[k].pence||settings.plans[k].period!==before.settings.plans[k].period)
 if(!changed.length)return before.prices??{}
 const cfg=stripeConfig()
 if(cfg.isLive&&!livePriceChangesAllowed())throw Error("Live price changes are disabled")
 const prices={...cfg.prices,...before.prices}
 for(const key of changed){
  const old=await stripeRequest("prices/"+prices[key])
  if(old.livemode!==cfg.isLive||!/^prod_\w+$/.test(old.product)||old.currency!=="gbp")throw Error("Price unavailable")
  const {pence,period}=settings.plans[key]
  const token=createHash("sha256").update(JSON.stringify([before.revision,key,old.product,pence,period])).digest("hex")
  const next=await stripeRequest("prices",new URLSearchParams({product:old.product,currency:"gbp",unit_amount:String(pence),
    "recurring[interval]":period,"metadata[kinseso_plan]":key}),"kinseso-price-"+token)
  if(!next.active||next.livemode!==cfg.isLive||next.currency!=="gbp"||next.unit_amount!==pence||next.recurring?.interval!==period||next.product!==old.product||!/^price_\w+$/.test(next.id))throw Error("Price mismatch")
  prices[key]=next.id
 }
 return prices
}

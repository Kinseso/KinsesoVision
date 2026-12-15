import {createHmac,timingSafeEqual} from "node:crypto"
import {hosted,liveCheckoutAllowed} from "./config"
export function billing(e:Record<string,string|undefined>){
 const {checkout,portal}=hosted(e)
 const configured=!!checkout&&/^plink_[A-Za-z0-9]+$/.test(e.STRIPE_PAYMENT_LINK_ID||"")&&/^whsec_\S{20,}$/.test(e.STRIPE_RECEIPT_SECRET||"")
 return {checkout:configured&&liveCheckoutAllowed()?checkout:null,portal,receiptsConfigured:configured}
}
export function receipt(raw:string,signature:string,secret:string,link:string,now=Date.now()){
 const parts=signature.split(",").map(x=>x.trim())
 if(!secret||parts.filter(x=>x.startsWith("t=")).length!==1)throw Error("Invalid signature header")
 const t=parts.find(x=>x.startsWith("t="))?.slice(2)
 if(!t||!/^\d{10}$/.test(t)||Math.abs(now/1000-Number(t))>300)throw Error("Invalid timestamp")
 const expected=createHmac("sha256",secret).update(t+"."+raw).digest()
 if(!parts.some(p=>/^v1=[a-f0-9]{64}$/.test(p)&&timingSafeEqual(expected,Buffer.from(p.slice(3),"hex"))))throw Error("Invalid signature")
 const event=JSON.parse(raw),s=event.data?.object
 if(!["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event.type)||event.livemode!==true||s?.livemode!==true||s.object!=="checkout.session"||s.payment_status!=="paid"||s.payment_link!==link)return null
 if(!/^cs_live_[a-zA-Z0-9]+$/.test(s.id)||!Number.isSafeInteger(s.amount_total)||s.amount_total<=0||!/^[a-z]{3}$/.test(s.currency))throw Error("Invalid receipt")
 return {id:s.id as string,amount:s.amount_total as number,currency:s.currency as string}
}

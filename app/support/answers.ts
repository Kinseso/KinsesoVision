export type Answer={text:string,url?:string,handoff?:boolean,choices?:string[],label?:string}
const topics:[RegExp,string,string][]=[
 [/welcome name|greeting|(change|edit|add) (my )?(account )?name/,"On the home page, choose the pencil beside your name or Add your name. Enter a name or nickname and choose Save name. Your sign-in email stays the same.","/"],
 [/forgot|reset (my )?password|recover (my )?account/,"Enter your registered email on Reset password. Check your inbox and spam folder. Only registered accounts receive a link. Never share the link.","/access"],
 [/sign ?up|registration|create (an? |my )?account|register(?!.*device)/,"Fill in your name and email, enter a password of at least 12 characters twice, then choose Register. Open the latest email and confirm within 15 minutes.","/register"],
 [/memory card|sd card|card reader|usb drive|folder backup|without wi-?fi|import .*video/,"Open the Vault and select Back up recordings. Choose sample videos from your card or phone. For automatic backup in desktop Chrome or Edge, choose a folder and keep the card connected and the page awake. Wait for verification.","/trust/app/evidence#import"],
 [/storage|space left|how (much|many).*mb|clip limit/,"The pilot allows up to 96 MB per account and 4 MB per live clip or 16 MB per imported video. Everyone shares 256 MB. Pending clips count towards your limit. Check the dashboard before recording.","/trust/app/dashboard"],
 [/how long.*(clip|record|save|keep)|retention|expire.*clip/,"Standard clips are accessible for seven days. Saving a verified clip extends access to at least 30 days from saving. Keep a separate copy of important footage.","/trust/app/evidence"],
 [/revis.*(price|quote)|new shopping quote|review substitutions/,"In My requests, open your shopping quote and choose Ask for a revised price. Select a reason and return it to the shopper before approval. Approve only the new total.","/logistics"],
 [/express|missed handover|parcel return/,"For paid Express orders, open Orders and select Track and manage delivery. Before collection you can cancel. After a missed handover, choose another attempt or a return. Refund reviews are simulated.","/orders"],
 [/track.*(shop|courier|delivery|pickup|number)|delivery progress|shp quote/,"In Shopping Call, choose Track delivery. Enter a KIN tracking number or an SHP quote reference. Choose Check status to download the history, or expand Request history in My requests. Give the handover code only at delivery. This is a test service.","/logistics"],
 [/track.*order|order status|find.*order/,"Search Orders by MKT quote reference, KIN tracking number, item or seller. For confirmed Express test orders choose Track and manage delivery. For Shopping Call, use My requests under Logistics.","/orders"],
 [/change.*(car|vehicle)|replace.*(car|vehicle)/,"Open Insurance, select car, van or fleet and choose Change vehicle. Compare a revised quote there. Your existing cover stays unchanged.","/insurance"],
 [/withdraw|cash out/,"Cash withdrawals are unavailable. Earnings and payouts use test balances only.","/trust/creators?view=earnings"],
 [/payment|billing|stripe|subscription|pay by card/,"Check Payments for card availability. Shopping Call and marketplace orders use test payments. Never enter card information into chat.","/payments"],
 [/video call|broadcast|voice call|streaming/,"Open Calls with an accepted friend. Allow the microphone for voice calls and the camera for video.","/trust/creators?view=live"],
 [/saved post|bookmark/,"Find your bookmarked posts in Saved posts in Social Hub.","/trust/creators?view=saved"],
 [/design studio|create (a |an )?(video|image)/,"Use the creator design studio to work with sample media. Review the result before publishing.","/trust/creators?view=design"],
 [/password|sign in|log ?in|account access/,"Open Login. Use Forgot password if available. If you’re locked out, choose Talk to a person. Never share a password or code.","/login"],
 [/shopping call|courier|pickup|pick up|delivery|logistics/,"Open Shopping Call and choose Shopping or Pickup. Use sample details and invite a registered tester. My requests shows progress and lets you request a revised shopping quote before approval. Deliveries are simulated.","/logistics"],
 [/order|basket|checkout|purchase/,"Open Orders to view your trial order. You can cancel a submitted order before checkout starts.","/orders"],
 [/insurance|vehicle|quote|policy|\bcover\b/,"Select a cover type and enter existing quotes. For a car, van or fleet, Change vehicle lets you compare replacement costs. Kinseso cannot issue or amend cover.","/insurance"],
 [/camera|record|dashcam|gps|device/,"Register a device, then open SecureStream while stationary. Record a sample scene and check that the clip is verified in the vault.","/blog/recording-check"],
 [/report|incident|motion/,"Open Reports to find a case by title, ID or status. Review the original clip before recording a decision.","/report"],
 [/vault|evidence|upload|cloud/,"Open Evidence Vault and check the upload status. Only verified clips are confirmed in the cloud.","/trust/app/evidence"],
 [/crypto|wallet|bitcoin|trading|bots?/,"The terminal supports practice orders and simulated strategies. It does not execute real trades. Never share a recovery phrase.","/crypto"],
 [/earn|monetis|monetiz|tip|payout|withdraw/,"Enable test monetisation in Earnings. Eligible reads or premium unlocks can fund simulated rewards after sharing. No cash withdrawals are available.","/trust/creators?view=earnings"],
 [/advert|campaign|sponsor/,"Open Advertise to preview a brand message and set a test budget. Check eligible reads under My campaigns.","/trust/creators?view=advertise"],
 [/payment|billing|price|subscription|card/,"Billing and checkout are in test mode. Use sample details only. If you see a real charge, request a person.","/payments"],
 [/dating|match/,"Try example profiles or create a private 18+ test room in My profile. Messaging opens after a mutual like.","/dating"],
 [/video call|broadcast|voice call|streaming/,"Open Calls with an accepted friend. Both testers need to allow the relevant microphone or camera permissions.","/trust/creators?view=live"],
 [/friend|chat|messag/,"Open Friends and messages. Accept a request before starting a private chat.","/trust/creators?view=friends"],
 [/post|social|creator|community/,"Sign in, create your Social Hub profile, then publish original sample content. Use the post controls to share to your wall.","/trust/creators"],
 [/shop|market|fashion|salon|beauty|food/,"Choose a category, set a maximum price and compare up to three options. Sign in to try the basket.","/marketplace"],
 [/privacy|cookies/,"Review the beta privacy information, including browser storage and account settings.","/trust/privacy"],
 [/home care|live.in care|care agency|care quote|respite/,"Open Health to choose dates and support, then compare quotes. Agency files must be sent privately by you. No emergency service or booking.","/health"],
 [/health|journal|wellbeing/,"The wellbeing journal is temporary. Use sample entries, then print or clear them before leaving.","/health"],
 [/guide|blog|article/,"Open the blog to search topics and view video guides with transcripts.","/blog"],
 [/route|map|directions/,"Enter two public landmarks and select a travel mode. Open directions sends both places to Google Maps.","/map"],
 [/profile|bio/,"Open My profile to edit your Social Hub name and bio. Dating profiles are separate.","/profile"],
 [/alert|notification|setting/,"Open Settings and alerts to review your account preferences.","/trust/app/settings"],
 [/status|statistic|analytics/,"Open My activity to refresh your personal totals.","/stats"],
 [/browser|web search/,"Search without signing in. Select Web for results here, or Private for the downloaded index only. After searching, choose Images, Videos or News. External search engines are optional.","/browser"],
 [/arrival|gateway/,"ArrivalID helps organise a checklist. Gateway referrals are simulations.","/trust/app/arrival-id"],
 [/^hi$|^hello|^hey|help$|what can you do/,"Ask about an order, your account, insurance, recording or any Kinseso menu. Choose Talk to a person whenever you need staff.","/test-centre"]
]
type Menu=readonly (readonly [string,string])[]
const next:Record<string,string[]>={
 "/logistics":["Track delivery","Revise shopping quote","Late delivery"],
 "/orders":["Order status","Shopping Call","Missing order"],
 "/trust/app/dashboard":["Recording","How long are clips kept?"],
 "/trust/app/evidence":["Storage limits","Recording"],
 "/blog/recording-check":["Storage limits","How long are clips kept?"],
 "/insurance":["Change vehicle","Insurance quotes"],
 "/payments":["Orders","Withdrawals","Payment issue"],
 "/crypto":["Wallet","Withdrawals"],
 "/register":["Sign in","Reset password"],
 "/login":["Reset password","Create account"],
 "/access":["Sign in","Create account"],
 "/trust/creators":["Friends","Saved posts","Earnings"]
}
export function suggestions(url?:string){
 return url&&next[url]||["Shopping Call","Payments","Recording"]
}
export function answer(input:string,previous?:Answer,menu:Menu=[]):Answer{
 const q=input.trim().toLowerCase().replace(/[?!.,]+$/,"")
 if(/\b(human|person|agent|advis[oe]r|representative|staff|manager|operator|supervisor|someone|customer (service|care|support)|speak to|talk to|live support|live chat|real people|support team|call me|contact support|speak with|escalate)\b/.test(q))
  return {text:"I can pass a message to the support team. Review the text and send your request below.",handoff:true}
 if(/^(no|nope|that did not help|still not working|i need more help)$/.test(q)&&previous)return {text:"You can ask the team to review this. Check your draft before sending.",handoff:true}
 if(/refund|charged|disput|fraud|scam|abuse|harass|unsafe|underage|threat|hacked|stolen|unauthori[sz]ed|lost access|locked out|complain|breach|delete (my |the )?(account|data)|failed|broken|not work|doesn.t work|didn.t help|still stuck|not helpful|missing order|missing delivery|late delivery|courier didn.t|wrong item|damaged item|payment issue|double charge|need to speak|suspended|blocked account|not received|can.t (log|sign)|cannot (log|sign)/.test(q))
  return {text:"This needs a person to review it. Send a brief description without private details. This inbox is not an emergency service.",handoff:true}
 if(/^(thanks|thank you|that helped|yes that helped)$/.test(q))return {text:"You’re welcome. Ask another question whenever you’re ready."}
 if(previous?.url){
  const area=previous.url
  if(area==="/logistics"&&/^(how (can|do) i )?(track (it|this)|where is it|what next)$/.test(q))return answer("track delivery")
  if(area==="/logistics"&&/(change|revise|review).*(price|quote|total)/.test(q))return answer("revise shopping quote")
  if(area==="/orders"&&/track it|where is it/.test(q))return answer("order status")
  if(area==="/insurance"&&/change it|replace it/.test(q))return answer("change vehicle")
  if(["/trust/app/dashboard","/trust/app/evidence","/blog/recording-check"].includes(area)&&/^how long/.test(q))return answer("how long are clips kept")
  if(/^(where|where do i go|open it|show me|where is that)$/.test(q))return {text:"Use the link below to open that service.",url:area}
 }
 const name=q.replace(/^(please )?(open|find|show me|take me to|go to) (the )?/,"")
 const exact=menu.find(([label])=>label.toLowerCase()===name)
 if(exact&&name!==q)return {text:"Here’s the page you requested.",label:exact[0],url:exact[1]}
 const hit=topics.find(([pattern])=>pattern.test(q))
 if(!hit&&exact)return {text:"Here’s the service in All apps.",url:exact[1],label:exact[0]}
 return hit?{text:hit[1],url:hit[2]}:{text:"I don’t have a reliable answer for that. You can send the question to a person below.",handoff:true}
}
export const sensitive=(s:string)=>/(?:\d[ -]*){12,}|(?:[a-f0-9-]{36}\.[a-f0-9]{16})|\b(?:otp|pin|verification code|handover code)\s+[a-f0-9]{4,8}\b|(?:handover code|password|passcode|pin|otp|recovery phrase|seed phrase|verification code)\s*(?:is|:|=)\s*\S+|\b(?:sk_live_|sk_test_)|\b[\w.+-]+@[\w.-]+\.\w+/i.test(s)

export function supportDraft(question:string,topic?:Answer,menu:Menu=[]){
 const label=menu.find(([,url])=>url===topic?.url)?.[0]
   ||(topic?.url==="/blog/recording-check"?"Recording":topic?.url==="/access"?"Password reset":topic?.url==="/login"?"Sign in":topic?.url==="/register"?"Registration":"")
 const prefix=label?label+" — ":""
 return prefix.length+question.length<=800?prefix+question:question
}

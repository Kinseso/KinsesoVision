export type Answer={text:string,url?:string,handoff?:boolean}
const topics:[RegExp,string,string][]=[
 [/password|sign in|log ?in|register|account access/,"Open Login. Use Forgot password if available. If you’re locked out, choose Talk to a person. Never share a password or code.","/login"],
 [/shopping call|courier|pickup|pick up|delivery|logistics/,"Open Shopping Call and choose Shopping or Pickup. Use sample details and invite a registered tester. My requests shows progress and lets you request a revised shopping quote before approval. Deliveries are simulated.","/logistics"],
 [/order|basket|checkout|purchase/,"Open Orders to view your trial order. You can cancel a submitted order before checkout starts.","/orders"],
 [/insurance|vehicle|quote|policy|cover/,"Select a cover type and enter existing quotes. For a car, van or fleet, Change vehicle lets you compare replacement costs. Kinseso cannot issue or amend cover.","/insurance"],
 [/camera|record|dashcam|gps|device/,"Register a device, then open SecureStream while stationary. Record a sample scene and check that the clip is verified in the vault.","/blog/recording-check"],
 [/report|incident|motion/,"Open Reports to find a case by title, ID or status. Review the original clip before recording a decision.","/report"],
 [/vault|evidence|upload|cloud/,"Open Evidence Vault and check the upload status. Only verified clips are confirmed in the cloud.","/trust/app/evidence"],
 [/crypto|wallet|bitcoin|trading|bots?/,"The terminal supports practice orders and simulated strategies. It does not execute real trades. Never share a recovery phrase.","/crypto"],
 [/earn|monetis|monetiz|tip|payout|withdraw/,"Enable test monetisation in Earnings. Eligible reads or premium unlocks can fund simulated rewards after sharing. No cash withdrawals are available.","/trust/creators?view=earnings"],
 [/advert|campaign|sponsor/,"Open Advertise to preview a brand message and set a test budget. Check eligible reads under My campaigns.","/trust/creators?view=advertise"],
 [/payment|billing|price|subscription|card/,"Billing and checkout are in test mode. Use sample details only. If you see a real charge, request a person.","/trust/app/billing"],
 [/dating|match/,"Try example profiles or create a private 18+ test room in My profile. Messaging opens after a mutual like.","/dating"],
 [/video call|broadcast|voice call|streaming/,"Open Calls with an accepted friend. Both testers need to allow the relevant microphone or camera permissions.","/trust/creators?view=live"],
 [/friend|chat|messag/,"Open Friends and messages. Accept a request before starting a private chat.","/trust/creators?view=friends"],
 [/post|social|creat|community/,"Sign in, create your Social Hub profile, then publish original sample content. Use the post controls to share to your wall.","/trust/creators"],
 [/shop|market|fashion|salon|beauty|food/,"Choose a category, set a maximum price and compare up to three options. Sign in to try the basket.","/marketplace"],
 [/privacy|cookies/,"Review the beta privacy information, including browser storage and account settings.","/trust/privacy"],
 [/health|journal|wellbeing/,"The wellbeing journal is temporary. Use sample entries, then print or clear them before leaving.","/health"],
 [/guide|blog|article/,"Open the blog to search topics and view video guides with transcripts.","/blog"],
 [/route|map|directions/,"Enter two public landmarks and select a travel mode. Open directions sends both places to Google Maps.","/map"],
 [/profile|bio/,"Open My profile to edit your Social Hub name and bio. Dating profiles are separate.","/profile"],
 [/alert|notification|setting/,"Open Settings and alerts to review your account preferences.","/trust/app/settings"],
 [/status|statistic|analytics/,"Open My activity to refresh your personal totals.","/stats"],
 [/browser|web search/,"Enter a search term to search Kinseso first. Choose a search mode to open Google in a new tab.","/browser"],
 [/arrival|gateway/,"ArrivalID helps organise a checklist. Gateway referrals are simulations.","/trust/app/arrival-id"],
 [/^hi$|^hello|^hey|help$|what can you do/,"Ask about an order, your account, insurance, recording or any Kinseso menu. Choose Talk to a person whenever you need staff.","/test-centre"]
]
export function answer(input:string):Answer{
 const q=input.trim().toLowerCase().replace(/[?!.,]+$/,"")
 if(/\b(human|person|agent|advis[oe]r|representative|staff|manager|operator|supervisor|someone|customer (service|care|support)|speak to|talk to|live support|live chat|real people|support team|call me|contact support|speak with|escalate)\b/.test(q))
  return {text:"I can pass a message to the support team. Review the text and send your request below.",handoff:true}
 if(/refund|charged|disput|fraud|scam|abuse|harass|unsafe|underage|threat|hacked|stolen|unauthori[sz]ed|lost access|locked out|complain|breach|delete (my |the )?(account|data)|failed|broken|not work|doesn.t work|didn.t help|still stuck|not helpful|missing order|missing delivery|late delivery|courier didn.t|wrong item|damaged item|payment issue|double charge|need to speak|suspended|blocked account|not received|can.t (log|sign)|cannot (log|sign)/.test(q))
  return {text:"This needs a person to review it. Send a brief description without private details. This inbox is not an emergency service.",handoff:true}
 const hit=topics.find(([pattern])=>pattern.test(q))
 return hit?{text:hit[1],url:hit[2]}:{text:"I don’t have a reliable answer for that. You can send the question to a person below.",handoff:true}
}
export const sensitive=(s:string)=>/(?:\d[ -]*){12,}|(?:[a-f0-9-]{36}\.[a-f0-9]{16})|(?:handover code|password|passcode|pin|otp|recovery phrase|seed phrase|verification code)\s*(?:is|:|=)\s*\S+|\b(?:sk_live_|sk_test_)|\b[\w.+-]+@[\w.-]+\.\w+/i.test(s)

const origin="https://www.kinsesogroups.co.uk"
const pages={
  "/trust/connect":["Connect a phone or camera | Kinseso TrustCloud","Set up a phone camera or webcam, import an original from a card and learn which Wi-Fi cameras can supply video to Kinseso TrustCloud."],
  "/trust":["TrustCloud camera backup | Kinseso Vision","Explore the TrustCloud pilot for dashcams and other cameras. See how verified clips can be recovered after a device is lost."],
  "/trust/securestream":["SecureStream recording and camera setup | TrustCloud","Learn about recording with a browser camera, importing clips from a memory card and checking that a backup has finished."],
  "/trust/evidence-vault":["Evidence Vault and recording recovery | TrustCloud","Learn how to replay a verified clip, keep a separate copy and check file integrity with the TrustCloud pilot."],
  "/trust/ksee":["KSEE motion review | TrustCloud","See how the pilot highlights changes in brightness for manual review and why a motion flag alone cannot identify an accident."],
  "/trust/demo":["Dashcam recovery demo | TrustCloud","Watch a simulated break-in, replay a saved clip and follow a sample recording through a case review."],
  "/trust/faq":["Frequently asked questions | Kinseso Vision","Find answers about TrustCloud, recording storage and using the Kinseso pilot."],
  "/trust/pricing":["Free pilot limits | TrustCloud","Check the free pilot’s device, upload and storage limits and see how long verified recordings remain available."],
  "/trust/about":["About Kinseso Groups | Services and founder","Explore Kinseso’s software pilot, learning and business tools, creator community and recording services. Meet the founder and find support."],
  "/trust/privacy":["Pilot privacy notice | Kinseso","Learn what the Kinseso pilot stores, who can see your information and how to request access, corrections or deletion."],
  "/founder":["Kingsley Agbeso | Kinseso founder and TrustCloud pilot","Meet Kinseso founder Kingsley Agbeso, try a browser recording recovery test and review the TrustCloud prototype."],
  "/": [
    "Kinseso Vision | TrustCloud and creator tools",
    "Explore Kinseso services, from Creative Pilot and Social Hub to route planning, business analytics and cloud recording tools."
  ],
  "/map": [
    "Multi-stop route planner | Kinseso Vision",
    "Plan stops, reorder places and download an itinerary. Start from a landmark or preview your approximate location."
  ],
  "/blog": [
    "Product guides | Kinseso Vision",
    "Read practical guides to recording, checking clips, comparing cover and placing a test order."
  ],
  "/fashion": [
    "Fashion design studio | Kinseso Vision",
    "Explore outfit ideas, design a look and export your fashion concept. Orders are simulations."
  ],
  "/releases": [
    "Product updates | Kinseso Vision",
    "Read release notes for TrustCloud, Social Hub, Creative Pilot and other Kinseso services."
  ]
} as const
export function isPublicPage(path:string):path is keyof typeof pages{
 return Object.hasOwn(pages,path)
}
export function publicPage(path:keyof typeof pages){
 const [title,description]=pages[path]
 return metadata(path,title,description)
}
export function articlePage(article:{slug:string; title:string; body:readonly string[]}){
 return metadata("/blog/"+article.slug,article.title,article.body[0])
}
function metadata(path:string,title:string,description:string){
 const url=origin+path
 return {title,description,alternates:{canonical:url},openGraph:{title,description,url,siteName:"Kinseso Vision",type:"website"}}
}
export const publicURLs=Object.keys(pages).map(path=>origin+path)

const origin="https://www.kinsesogroups.co.uk"
const pages={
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
export function publicPage(path:keyof typeof pages){
 const [title,description]=pages[path]
 const url=origin+path
 return {title,description,alternates:{canonical:url},openGraph:{title,description,url,siteName:"Kinseso Vision",type:"website"}}
}
export const publicURLs=Object.keys(pages).map(path=>origin+path)

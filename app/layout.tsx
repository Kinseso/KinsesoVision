import Support from "./support/Support"
import {SectionArt} from "./VisionMotion"
import SocialAlerts from "./SocialAlerts"
import "./globals.css"
import AccountMenu,{SessionBoundary} from "./AccountMenu"
import {Launcher} from "./Directory"
export const metadata={title:"Kinseso Vision",description:"TrustCloud, creators and connected services"};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><SessionBoundary>
 <header className="kv-top"><a className="kv-logo" href="/">Kinseso <span>Vision</span></a>
 <Launcher/><nav><a href="/marketplace">Marketplace</a><a href="/trust/app/dashboard">TrustCloud</a><a href="/trust/creators">Social Hub</a><a href="/crypto">Crypto</a><a href="/payments">Payments</a></nav>
 <SocialAlerts/><AccountMenu/></header>
 <aside className="bg-slate-900 text-center py-2 px-3 text-sm text-teal-200">Beta · Use sample content only. Test orders and trades. No insurance cover. Check Payments for card availability.</aside>
 <SectionArt/>
 {children}
 <Support/>
 </SessionBoundary></body></html>
}

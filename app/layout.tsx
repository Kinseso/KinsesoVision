import Support from "./support/Support"
import {SectionArt} from "./VisionMotion"
import SocialAlerts from "./SocialAlerts"
import "./globals.css"
import AccountMenu,{SessionBoundary} from "./AccountMenu"
import {Globe} from "lucide-react"
import {Launcher,ServiceNotice} from "./Directory"
export const metadata={title:"Kinseso Vision",description:"TrustCloud, creators and connected services"};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><SessionBoundary>
 <a className="kv-skip" href="#kv-content">Skip to page content</a>
 <header className="kv-top"><a className="kv-logo" href="/">Kinseso <span>Vision</span></a>
 <Launcher/>
 <a href="/browser" className="kv-browser-link"><Globe size={17} aria-hidden/>Browser</a>
 <nav aria-label="Main navigation"><a href="/marketplace">Marketplace</a><a href="/trust/app/dashboard">TrustCloud</a><a href="/trust/creators">Social Hub</a><a href="/crypto">Crypto</a><a href="/payments">Payments</a></nav>
 <SocialAlerts/><AccountMenu/></header>
 <ServiceNotice/>
 <div id="kv-content" tabIndex={-1}/>
 <SectionArt/>
 {children}
 <Support/>
 </SessionBoundary></body></html>
}

import "./globals.css"
import AccountMenu,{SessionBoundary} from "./AccountMenu"
import {Launcher} from "./Directory"
export const metadata={title:"Kinseso Vision",description:"TrustCloud, creators and connected services"};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><SessionBoundary>
 <header className="kv-top"><a className="kv-logo" href="/">Kinseso <span>Vision</span></a>
 <Launcher/><nav><a href="/marketplace">Marketplace</a><a href="/trust/app/dashboard">TrustCloud</a><a href="/trust/creators">Social Hub</a><a href="/crypto">Crypto</a><a href="/trust/app/billing">Payments</a></nav>
 <AccountMenu/></header>
 {children}
 </SessionBoundary></body></html>
}

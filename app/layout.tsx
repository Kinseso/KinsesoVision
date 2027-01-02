import Support from "./support/Support"
import {SectionArt} from "./VisionMotion"
import SocialAlerts from "./SocialAlerts"
import "./globals.css"
import AccountMenu,{SessionBoundary} from "./AccountMenu"
import {GlobalDisplayProvider,GlobalDisplayControl,GlobalNavigation,GlobalBrowserLink} from "./GlobalDisplay"
import {Launcher,ServiceNotice} from "./Directory"
export const metadata={title:"Kinseso Vision",description:"TrustCloud, creators and connected services"};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><SessionBoundary><GlobalDisplayProvider>
 <a className="kv-skip" href="#kv-content">Skip to page content</a>
 <header className="kv-top"><a className="kv-logo" href="/">Kinseso <span>Vision</span></a>
 <Launcher/>
 <GlobalBrowserLink/>
 <GlobalNavigation/>
 <SocialAlerts/><AccountMenu/><GlobalDisplayControl/></header>
 <ServiceNotice/>
 <div id="kv-content" tabIndex={-1}/>
 <SectionArt/>
 {children}
 <Support/>
 </GlobalDisplayProvider></SessionBoundary></body></html>
}

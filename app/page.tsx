import {DemoLink} from "../trust/app/CameraStories"
import {publicPage} from "@/app/lib/public-pages"
export const metadata=publicPage("/")
import Welcome from "./Welcome"
import {HomeArt} from "./VisionMotion"
import {Directory} from "./Directory"
import FounderWelcome from "./FounderWelcome"
import Film from "./academy/Film"
export default function Home(){return <Directory welcome={<Welcome/>} art={<HomeArt/>} intro={<>
 <section id="welcome" aria-labelledby="tour-heading" className="kv-welcome">
  <div>
   <small>PRODUCT TOUR · 48 SECONDS</small>
   <h2 id="tour-heading">Welcome to Kinseso</h2>
   <p>A camera goes offline. Which clips can you still play? Watch a simulated incident in TrustCloud, then try a lesson, a sales forecast or a creative project.</p>
   <a className="kv-try" href="/trust/demo">Try the recovery demo <span aria-hidden>→</span></a>
   <nav aria-label="Explore the tour"><a href="/browser">Browser</a><a href="/academy">Kinseso Academy</a><a href="/business-analysis">Business Analysis</a><a href="/studio/local">Creative Pilot</a><a href="/trust/creators">Social Hub</a></nav>
  </div>
  <Film id="welcome"/>
  <nav className="kv-about" aria-label="Company and pilot"><a href="/trust/about">About Kinseso</a><a href="/trust/privacy">Privacy notice</a><a href="/trust/contact">Contact</a><a href="#founder-welcome">Watch the founder’s welcome</a><a href="/founder">Meet the founder</a><a href="/founder#pilot">Try and review TrustCloud</a><a href="/trust/about#press">In the media</a></nav>
 </section>
 <FounderWelcome/>
 <DemoLink/>
 </>}/> }

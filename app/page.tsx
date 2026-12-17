import {DemoLink} from "../trust/app/CameraStories"
import {publicPage} from "@/app/lib/public-pages"
export const metadata=publicPage("/")
import Welcome from "./Welcome"
import {HomeArt} from "./VisionMotion"
import {Directory} from "./Directory"
import Film from "./academy/Film"
export default function Home(){return <Directory welcome={<Welcome/>} art={<HomeArt/>} intro={<>
 <DemoLink/>
 <section className="rounded-3xl p-5 mb-6 bg-slate-900 border border-slate-700 grid md:grid-cols-2 gap-6 items-center">
  <div className="space-y-3">
   <small>WATCH · 56 SECONDS</small>
   <h2 className="text-3xl font-bold">Welcome to Kinseso</h2>
   <p>Take a short tour of learning, business tools, creative projects, Social Hub and TrustCloud.</p>
   <div className="flex flex-wrap gap-4 text-teal-200 underline"><a href="/academy">Kinseso Academy</a><a href="/business-analysis">Business Analysis</a><a href="/trust/about">About Kinseso</a><a href="/trust/privacy">Privacy notice</a><a href="/trust/contact">Contact</a><a href="/founder">Meet the founder</a><a href="/founder#pilot">Try and review TrustCloud</a><a href="/trust/about#press">In the media</a></div>
  </div>
  <Film id="welcome"/>
 </section></>}/> }

import {DemoLink} from "../../trust/app/CameraStories"
import {publicPage} from "../lib/public-pages"
import Pilot from "./Pilot"
import Review from "./Review"

export const metadata=publicPage("/founder")

const founderUrl = metadata.alternates.canonical
const founderId = founderUrl + "#person"
const founderName = "Kingsley Agbeso"
const founderFullName = "Kingsley Iziegbe Agbeso"
const founderLinkedIn = "https://uk.linkedin.com/in/kingsleyagbeso"
const founderBio = "Kingsley Agbeso is the founder of Kinseso, developing TrustCloud to explore digital evidence preservation. He holds an MSc in Applied Artificial Intelligence and Data Analytics from the University of Bradford."

const founderProfile = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  "@id": founderUrl + "#profile",
  url: founderUrl,
  mainEntity: {
    "@type": "Person",
    "@id": founderId,
    name: founderName,
    alternateName: founderFullName,
    url: founderUrl,
    description: founderBio,
    jobTitle: "Founder",
    affiliation: {
      "@type": "Organization",
      "@id": "https://www.kinsesogroups.co.uk/#organization",
      name: "Kinseso",
      url: "https://www.kinsesogroups.co.uk/",
      founder: {"@id": founderId},
    },
    alumniOf: {
      "@type": "CollegeOrUniversity",
      name: "University of Bradford",
      url: "https://www.bradford.ac.uk/",
    },
    sameAs: [founderLinkedIn],
  },
}
export default function Founder(){
 return <main className="mx-auto max-w-5xl px-4 py-10 md:py-16 space-y-10 text-slate-100 leading-relaxed">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(founderProfile).replace(/</g, "\\u003c")}}/>
  <header className="grid gap-8 md:grid-cols-[1fr_15rem] items-center">
   <div className="space-y-5">
    <a className="text-teal-200 underline" href="/">Kinseso</a>
    <p className="uppercase tracking-widest text-sm">Founder · Bradford, UK</p>
    <h1 className="font-bold text-4xl sm:text-6xl">{founderName}</h1>
    <p className="text-slate-300">Full name: {founderFullName}</p>
    <p>{founderBio}</p>
    <p className="text-xl">When Kingsley’s dashcam was stolen, the footage he needed went with it. He founded Kinseso to explore how to keep a recording safe beyond the camera.</p>
    <p>His work draws on his studies in applied artificial intelligence and data analytics at the University of Bradford. At Kinseso, he also focuses on digital skills for young people through <a href="/academy" className="underline">Kinseso Academy</a>.</p>
    <nav aria-label="Founder information" className="flex flex-wrap gap-4 text-teal-200 underline">
     <a href={founderLinkedIn} rel="me">LinkedIn profile</a><a href="/trust/about#founder">Full biography</a><a href="/founder-archive">Awards and training</a><a href="/trust/about#press">Press coverage</a>
    </nav>
   </div>
   <figure className="max-w-60"><img className="rounded-3xl w-full aspect-[3/4] object-cover object-right" src="/learn/computer.webp" alt="Kingsley Agbeso in a dark suit"/><figcaption className="mt-2 text-sm">AI-assisted portrait</figcaption></figure>
  </header>
  <section className="space-y-4 border-t border-slate-700 pt-8">
   <p className="text-teal-200 font-semibold">OPEN FOR REVIEW · SMALL UK FLEETS</p>
   <h2 className="text-3xl font-bold">What survives when a dashcam goes missing?</h2>
   <p>A fleet manager needs to know which clips arrived before the camera stopped. See a simulated incident and the software replay, then try a separate browser test with the same scene. No camera, account or payment needed.</p>
   <DemoLink incident/>
   <div className="flex gap-4 flex-wrap"><a className="rounded-xl bg-teal-200 text-slate-950 font-semibold px-4 py-3" href="#pilot">Try the recovery test</a><a href="#review" className="py-3 underline">Give feedback</a></div>
  </section>
  <Pilot/>
  <Review/>
  <section className="space-y-3">
   <h2 className="font-bold text-2xl">What we need to test next</h2>
   <p>Compare recovery time with an operator’s usual process, interrupt a real upload on a supported device, then reconcile every expected segment against the remote copy. These field results are still outstanding.</p>
   <a className="underline text-teal-200" href="/releases">Read product updates</a>
  </section>
 </main>
}

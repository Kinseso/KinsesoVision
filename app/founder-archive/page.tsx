import PhotoPack from "./PhotoPack"
import catalogue from "./summary.json"
export const metadata={title:"Founder archive | Kinseso",robots:{index:false,follow:true}}
export default function Archive(){
 return <main className="mx-auto max-w-5xl px-4 py-10 pb-32 space-y-8">
  <header className="bg-gradient-to-br from-teal-950 to-indigo-950 rounded-3xl p-6 space-y-4">
   <a className="text-teal-200 underline" href="/trust/about#founder">← About the founder</a>
   <h1 className="text-4xl font-bold">Founder archive</h1>
   <h2 className="text-2xl">{catalogue.holder}</h2>
   <p>These training and award details come from records supplied by the founder. This page gives a summary. Contact the issuing institution for independent verification.</p>
   <a className="block text-teal-200 underline" href="/trust/about#press">Read media coverage of Kingsley Agbeso →</a>
   <a className="inline-block text-teal-200 underline" href="#photographs">Browse the photo index ↓</a>
  </header>
  <section className="space-y-4">
   <h2 className="text-2xl font-bold">Education and training</h2>
   <p>The University of Bradford awarded Kingsley an MSc in Applied Artificial Intelligence and Data Analytics on 2 December 2025. His academic transcript remains private.</p>
   <div className="grid md:grid-cols-2 gap-4">{catalogue.certificates.map(c=>
    <article key={c.title} className="min-w-0 bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-700">
     <p className="text-sm text-teal-200">{c.date}</p>
     <h3 className="text-xl font-bold">{c.title}</h3>
     <p>{c.issuer}</p><p className="text-slate-300">{c.description}</p>
    </article>
   )}</div>
  </section>
  <section id="photographs" className="space-y-4 scroll-mt-24">
   <h2 className="text-2xl font-bold">Award photo index</h2>
   <p>{catalogue.photoStatus} Multiple views of the same award have separate references.</p>
   <PhotoPack/>
   <ol>{catalogue.photoIndex.map(row=><li key={row.reference} className="flex gap-4 border-t border-slate-700 py-4">
    <span className="text-teal-200 font-mono">{row.reference}</span>
    <div><strong>{row.recognition}</strong><p>{row.description} · {row.date}</p></div>
   </li>)}</ol>
   <a className="block text-teal-200 underline" href="/trust/about#recognition">Read about the awards and fellowships →</a>
  </section>
 </main>
}

import {articlePage} from "@/app/lib/public-pages"
import {articles} from "@/app/articles"
import MediaGuide from "@/app/MediaGuide"
import {notFound} from "next/navigation"
type Props={params:Promise<{slug:string}>}
export function generateStaticParams(){return articles.map(({slug})=>({slug}))}
export async function generateMetadata({params}:Props){
 const {slug}=await params
 const a=articles.find(x=>x.slug===slug)
 if(!a)notFound()
 return articlePage(a)
}
export default async function Story({params}:Props){
 const {slug}=await params
 const a=articles.find(x=>x.slug===slug)
 if(!a)notFound()
 return <main className="suite"><a href="/blog">← All articles</a><article className="story"><small>{a.topic} · Kinseso Vision · 14 December 2026</small><h1>{a.title}</h1>
 {a.body.map(p=><p key={p}>{p}</p>)}{"guide" in a&&<MediaGuide name={a.guide}/>}<a href={a.url}>{a.action}</a></article>
 <h2>More to read</h2>{articles.filter(x=>x!==a).map(x=><p key={x.slug}><a href={"/blog/"+x.slug}>{x.title}</a></p>)}</main>
}

import {articlePage,publicURLs} from "./lib/public-pages"
import {articles} from "./articles"
export default function sitemap(){
 const guides=articles.map(article=>articlePage(article).alternates.canonical)
 return [...publicURLs,...guides].map(url=>({url}))
}

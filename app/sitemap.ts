import {publicURLs} from "./lib/public-pages"
export default function sitemap(){
 return publicURLs.map(url=>({url}))
}

import {notFound,redirect} from "next/navigation"
import Site from "@/trust/app/site"
import "@/trust/style.css"
import {isPublicPage,publicPage} from "@/app/lib/public-pages"
export async function generateMetadata({params}:{params:Promise<{path?:string[]}>}){
 const path=(await params).path?.join("/")
 if(path==="app/dashboard")return {
  title:"Dashboard | Kinseso Vision",
  manifest:"/trust/alerts/manifest.webmanifest",icons:{apple:"/trust/alerts/mark-180.png"},
  appleWebApp:{capable:true,title:"TrustCloud",statusBarStyle:"default"}
 }
 const address=path?"/trust/"+path:"/trust"
 return isPublicPage(address)?publicPage(address):{}
}
export default async function Trust({params}:{params:Promise<{path?:string[]}>}){
 const path=(await params).path?.join("/")||""
 if(["admin","app/admin"].includes(path))redirect("/admin")
 // Unknown public slugs previously served a "Page unavailable" placeholder with HTTP 200.
 const other=["arrival-id","gateway","terms","cookies","contact","register","creators","app"]
 if(path&&!path.startsWith("app/")&&!other.includes(path)&&!isPublicPage("/trust/"+path))notFound()
 return <div className="trust"><Site path={path}/></div>
}

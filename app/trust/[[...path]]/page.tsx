import {redirect} from "next/navigation"
import Site from "@/trust/app/site"
import "@/trust/style.css"
import {publicPage} from "@/app/lib/public-pages"
export async function generateMetadata({params}:{params:Promise<{path?:string[]}>}){
 const path=(await params).path?.join("/")
 if(path==="app/dashboard")return {
  manifest:"/trust/alerts/manifest.webmanifest",icons:{apple:"/trust/alerts/mark-180.png"},
  appleWebApp:{capable:true,title:"TrustCloud",statusBarStyle:"default"}
 }
 if(path==="about")return publicPage("/trust/about")
 if(path==="privacy")return publicPage("/trust/privacy")
 return {}
}
export default async function Trust({params}:{params:Promise<{path?:string[]}>}){
 if(["admin","app/admin"].includes((await params).path?.join("/")||""))redirect("/admin")
 return <div className="trust"><Site path={(await params).path?.join("/")||""}/></div>
}

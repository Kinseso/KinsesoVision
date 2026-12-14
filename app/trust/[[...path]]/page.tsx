import {redirect} from "next/navigation"
import Site from "@/trust/app/site"
import "@/trust/style.css"
export default async function Trust({params}:{params:Promise<{path?:string[]}>}){
 if(["admin","app/admin"].includes((await params).path?.join("/")||""))redirect("/admin")
 return <div className="trust"><Site path={(await params).path?.join("/")||""}/></div>
}

import Site from "@/trust/app/site"
import "@/trust/style.css"
export default async function Trust({params}:{params:Promise<{path?:string[]}>}){
 return <div className="trust"><Site path={(await params).path?.join("/")||""}/></div>
}

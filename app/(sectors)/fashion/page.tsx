import {publicPage} from "@/app/lib/public-pages"
export const metadata=publicPage("/fashion")
import Market from "@/app/Market"
export default function Page(){return <Market initial="Fashion"/>}

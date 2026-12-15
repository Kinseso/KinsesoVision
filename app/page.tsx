import {publicPage} from "@/app/lib/public-pages"
export const metadata=publicPage("/")
import {HomeArt} from "./VisionMotion"
import {Directory} from "./Directory"
export default function Home(){return <Directory art={<HomeArt/>}/>}

import {publicPage} from "@/app/lib/public-pages"
export const metadata=publicPage("/map")
import Tool from "@/app/Planner"
export default function Page(){return <Tool kind="map"/>}

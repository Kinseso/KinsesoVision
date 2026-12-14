import Editor from "./Editor"
import {localStudioEnabled} from "../../lib/release"
export const dynamic="force-dynamic"
export default function LocalPage(){
 if(!localStudioEnabled())return <main className="p-8"><h1>Local editor temporarily unavailable</h1><a className="underline" href="/trust/creators?view=design">Open the Social Hub designer</a></main>
 return <Editor/>
}

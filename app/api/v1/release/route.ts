import {buildRef,version,localStudioEnabled} from "../../../lib/release"
export const dynamic="force-dynamic"
export function GET(){
 return Response.json({version,revision:buildRef(),localStudio:localStudioEnabled()},{headers:{"Cache-Control":"no-store"}})
}

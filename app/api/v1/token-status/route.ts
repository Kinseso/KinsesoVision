import {tokenStatus} from "../../../lib/token-status"
export const dynamic="force-dynamic"
export function GET(){
 return Response.json(tokenStatus,{headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})
}

// Retired in middleware. Do not retrieve legacy incidents without ownership records.
export function GET(){
 return Response.json({error:"Legacy endpoint unavailable"},{status:403,headers:{"Cache-Control":"no-store"}})
}

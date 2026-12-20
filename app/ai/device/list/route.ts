export function GET(request:Request){
 // The old navigation also linked to this retired API as a web page.
 const html=request.headers.get("accept")?.split(",").some(value=>{
  const [type,...params]=value.toLowerCase().trim().split(";")
  return type.trim()==="text/html"&&!params.some(p=>/^q=0(?:\.0*)?$/.test(p.trim()))
 })
 if(html)return new Response(null,{status:308,headers:{Location:"/trust/app/devices",Vary:"Accept"}})
 return Response.json({error:"Use the authenticated devices endpoint at /api/v1/devices"},{status:410,headers:{Vary:"Accept"}})
}

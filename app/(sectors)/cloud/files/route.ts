// Old public navigation link. Discard legacy query parameters.
export function GET(){
 return new Response(null,{status:308,headers:{Location:"/trust/app/evidence"}})
}

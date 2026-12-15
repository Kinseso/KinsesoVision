// Production has no agency registry. Keep the planner local and reject submissions.
export function GET(){
 return Response.json({enabled:false},{headers:{"Cache-Control":"private, no-store"}})
}
export function POST(){
 return Response.json({enabled:false},{status:403,headers:{"Cache-Control":"private, no-store"}})
}

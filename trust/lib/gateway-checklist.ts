// Fixed, country-neutral prompts. No nationality, document numbers, employer or
// financial details, legal outcomes, or partner submissions belong in this checklist.
export const gatewayTasks=[
 {id:"move-documents",group:"move",label:"Review travel and identity documents with official sources"},
 {id:"move-housing",group:"move",label:"Arrange accommodation for the move"},
 {id:"move-connectivity",group:"move",label:"Plan phone, internet and transport access"},
 {id:"move-health",group:"move",label:"Make a plan for ongoing healthcare and medicines"},
 {id:"resident-contacts",group:"resident",label:"Review emergency contacts and local support options"},
 {id:"resident-records",group:"resident",label:"Check where your personal records are securely kept"},
 {id:"resident-services",group:"resident",label:"Review household, health and community services"},
 {id:"resident-safety",group:"resident",label:"Review your personal safety and evidence backup plan"}
] as const
export type GatewayTaskId=(typeof gatewayTasks)[number]["id"]
export type GatewayGroup=(typeof gatewayTasks)[number]["group"]
export function gatewayTaskId(value:unknown):value is GatewayTaskId{
 return typeof value==="string"&&gatewayTasks.some(task=>task.id===value)
}
export function gatewayChecklist(rows:ReadonlyArray<{id:unknown;done?:unknown}>){
 return gatewayTasks.map(({id})=>({task:id,done:rows.some(row=>row.id===id&&row.done===true)}))
}

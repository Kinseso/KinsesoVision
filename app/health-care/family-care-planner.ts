export const settings=["Residential care","Home visits"] as const
export const regions=["Yorkshire and Humber","North West","London","Other UK region"] as const
export const needs=["Companionship","Meal preparation","Daily living support","Household support","Routine support"] as const
export type Setting=typeof settings[number]
export type Region=typeof regions[number]
export type Need=typeof needs[number]
export const examples=[
 {id:"example-a",name:"Example residential provider A",setting:"Residential care",region:"Yorkshire and Humber",needs:["Companionship","Daily living support","Routine support"]},
 {id:"example-b",name:"Example home visiting provider B",setting:"Home visits",region:"Yorkshire and Humber",needs:[...needs]},
 {id:"example-c",name:"Example home visiting provider C",setting:"Home visits",region:"London",needs:["Companionship","Meal preparation","Household support"]},
 {id:"example-d",name:"Example residential provider D",setting:"Residential care",region:"North West",needs:["Companionship","Daily living support"]},
] as const
export function matches(setting:Setting,region:Region,selected:Need[]){
 return examples.filter(p=>p.setting===setting&&p.region===region&&selected.every(n=>(p.needs as readonly string[]).includes(n)))
}
export function weeklyHours(minutes:number,visits:number){return [30,60,90,120].includes(minutes)&&[1,2,3,5,7,14].includes(visits)?minutes*visits/60:null}

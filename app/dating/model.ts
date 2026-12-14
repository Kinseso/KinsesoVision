export const interests=["Music","Travel","Cooking","Art","Books","Walking","Film","Sport","Design","Coffee"]
export const goals=["Long-term","Friendship","Open to dating"]
export const cities=["Bradford","Leeds","Manchester","London","Birmingham","Lagos","Other"]
export const plans=["Coffee at a busy café","A daytime gallery visit","A weekend food market","A public garden walk","A live music event"]
export type Profile={name:string,age:number,city:string,goal:string,tags:string[],portrait:number,plan:string}
export const initial:Profile={name:"",age:28,city:cities[0],goal:goals[0],tags:["Music","Walking"],portrait:0,plan:plans[0]}
export const examples:Profile[]=[
 {...initial,name:"Ari",tags:["Music","Art","Walking"],plan:plans[1]},
 {...initial,name:"Sam",age:32,portrait:1,city:"Leeds",tags:["Cooking","Coffee","Art"],goal:goals[1],plan:plans[2]},
 {...initial,name:"Ivy",age:30,portrait:2,city:"Manchester",tags:["Travel","Music","Sport"],goal:goals[2],plan:plans[4]},
 {...initial,name:"Alex",age:35,portrait:3,city:"London",tags:["Film","Walking","Books"],plan:plans[3]},
 {...initial,name:"Noor",age:27,portrait:4,city:"Bradford",tags:["Design","Travel","Music"],goal:goals[1]},
 {...initial,name:"Leo",age:31,portrait:5,city:"Lagos",tags:["Coffee","Walking","Sport"],plan:plans[2]}]
export function affinity(a:Profile,b:Profile){
 return [...a.tags.filter(t=>b.tags.includes(t)),...(a.goal===b.goal?["Same goal"]:[]),...(a.plan===b.plan?["Same date idea"]:[])]
}
export type Member=Profile&{id:string,liked:boolean,matched:boolean,saved:boolean,passed:boolean}
export type Call={id:string,from:string,to:string,video:boolean,offer:string,answer?:string,at:number}
export type View={me:Profile|null,id:string,members:Member[],chat:{from:string,to:string,text:string,at:number}[],call?:Call}

export type Product={id:string;name:string;category:string;price:number;unit:string;detail:string;choices:string[];seller:string}
export const catalog:Product[]=[
 {id:"express",name:"Express delivery",category:"Logistics",price:499,unit:"parcel",detail:"One sample parcel up to 2 kg in BD7. A confirmed test payment creates a tracked test pickup. No real dispatch.",choices:["Morning","Afternoon"],seller:"Kinseso Express"},
 {id:"site",name:"Site security review",category:"Services",price:12000,unit:"day",detail:"A sample day of site planning and documentation. No monitoring is activated.",choices:["Office","Retail"],seller:"Kinseso Services"},
 {id:"concierge",name:"Founder concierge",category:"Services",price:4500,unit:"hour",detail:"Plan a project launch or review a digital campaign in a sample booking.",choices:["Launch planning","Campaign review"],seller:"Kinseso Digital"},
 {id:"bowl",name:"Garden grain bowl",category:"Food",price:875,unit:"bowl",detail:"Sample menu with grains, roast vegetables and dressing. No food supplied or allergy assurances.",choices:["Regular","Large salad base"],seller:"Garden Kitchen"},
 {id:"ramen",name:"Ginger ramen",category:"Food",price:925,unit:"bowl",detail:"Wheat noodles, mushrooms, soy broth and spring onions. Sample menu only.",choices:["Mild","Spicy"],seller:"Garden Kitchen"},
 {id:"jacket",name:"City jacket",category:"Fashion",price:6400,unit:"item",detail:"Midweight cotton twill with a relaxed fit. Sample chest measurements in centimetres.",choices:["S · 92 cm","M · 100 cm","L · 108 cm","XL · 116 cm"],seller:"Studio North"},
 {id:"bag",name:"Everyday canvas tote",category:"Fashion",price:1950,unit:"item",detail:"Washable canvas shopper with inside pocket. 38 × 42 cm.",choices:["Ink","Sand"],seller:"Studio North"},
 {id:"fade",name:"Precision fade",category:"Salon",price:2500,unit:"visit",detail:"45-minute haircut. Select a preferred time for the simulated appointment.",choices:["09:00","11:30","15:00"],seller:"Kinseso Studio"},
 {id:"texture",name:"Texture styling",category:"Salon",price:4500,unit:"visit",detail:"60-minute styling session. All preview time slots use UK time.",choices:["10:00","13:00","16:00"],seller:"Kinseso Studio"},
 {id:"palette",name:"Colour consultation",category:"Beauty",price:2800,unit:"session",detail:"A 30-minute session to explore personal colour palettes and styles.",choices:["Warm palette","Cool palette","Mixed palette"],seller:"Kinseso Studio"},
 {id:"beauty",name:"Event styling",category:"Beauty",price:6000,unit:"session",detail:"A 90-minute sample booking for styling and a look plan.",choices:["Daytime","Evening"],seller:"Kinseso Studio"}
]
export type Line={id:string;option:string;qty:number}
export function calculate(lines:Line[]){
 if(!Array.isArray(lines)||!lines.length||lines.length>30)throw Error("Invalid basket")
 const seen=new Set<string>()
 const items=lines.map(({id,option,qty})=>{
   const p=catalog.find(x=>x.id===id)
   const key=id+"/"+option
   if(!p||!p.choices.includes(option)||seen.has(key)||!Number.isInteger(qty)||qty<1||qty>10)throw Error("Check item and quantity")
   seen.add(key)
   return {id,option,qty,name:p.name,seller:p.seller,price:p.price}
 })
 return {items,total:items.reduce((sum,x)=>sum+x.qty*x.price,0)}
}

// Plan files carry selections only. Rebuild every label and amount from our own catalogue.
export function restorePlan(raw:string){
 if(raw.length>16384)throw Error("Plan too large")
 const file=JSON.parse(raw)
 if(file?.format!=="kinseso-plan-v1"||Object.keys(file).length!==2||!Array.isArray(file.lines))
   throw Error("Unknown plan")
 const result=calculate(file.lines)
 if(file.lines.some((line:Line)=>Object.keys(line).length!==3))throw Error("Unknown item fields")
 return result
}

// Fictional points only. No addresses, contact details or arbitrary instructions
// travel from Marketplace to the local courier board.
export const expressStops=["Demo reception","Demo parcel desk","Demo office lobby"] as const
export function expressPlan(items:ReturnType<typeof calculate>["items"],destination=String(expressStops[0])){
 const fees=items.filter(i=>i.id==="express")
 if(!fees.length)return
 if(fees.length!==1)throw Error("Choose one Express window per test order.")
 if(!expressStops.some(point=>point===destination))throw Error("Choose a sample delivery point.")
 const goods=items.filter(i=>i.id!=="express")
 if(goods.some(i=>!["Food","Fashion"].includes(catalog.find(p=>p.id===i.id)?.category||""))||new Set(goods.map(i=>i.seller)).size>1)
   throw Error("Express supports one food or fashion seller per order. Keep appointments and services separate.")
 const {option,qty,price}=fees[0]
 return {
  zone:"BD7",from:goods[0]?.seller||"Demo collection desk",to:destination,
  parcels:qty,window:option,fee:price*qty,
  items:goods.map(i=>i.qty+" × "+i.name+" · "+i.option).join("\n")||"Sample parcel collection"
 }
}

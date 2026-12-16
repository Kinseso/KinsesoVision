// Run from the repository root with a private approved landscape portrait pair.
// Create portrait slides for lesson-video.cjs using Sharp and DejaVu Sans.
const sharp=require("sharp"),fs=require("node:fs")
const films=require("../app/academy/films.json")
const dir="public/learn",tmp=fs.mkdtempSync("/tmp/films-")
fs.mkdirSync(dir,{recursive:true})
const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;")
async function film(id,scenes){
 const home=id==="welcome",base=dir+"/"+id
 const photo=await sharp(process.argv[2]).extract({left:home?4:772,top:0,width:760,height:1024}).resize(534,720).png().toBuffer()
 const accent=({welcome:"#68f4d0",computer:"#85d9ff",machine:"#c9afff",median:"#ffcc78"})[id]
 for(const [i,[title,note]] of scenes.entries()){
  const name=tmp+"/"+id+i
  const text=(x,y,n,color,t)=>'<text x="'+x+'" y="'+y+'" font-size="'+n+'" fill="'+color+'" font-weight="bold">'+esc(t)+'</text>'
  const dots=scenes.map((_,j)=>'<rect x="'+(54+j*80)+'" y="106" width="68" height="6" rx="3" fill="'+(j<=i?accent:"#344467")+'"/>').join("")
  const slide=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" font-family="DejaVu Sans"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#081124"/><stop offset="1" stop-color="#1f3260"/></linearGradient></defs><rect width="1280" height="720" fill="url(#bg)"/>'+dots+text(54,73,25,accent,home?"KINSESO    /    SITE TOUR":"KINSESO ACADEMY    /    LESSON")+text(54,238,28,accent,"0"+(i+1)+"   /   0"+scenes.length)+text(51,324,Math.min(57,Math.floor(1050/title.length)),"white",title)+text(54,409,Math.min(38,Math.floor(1020/note.length)),accent,note)+text(54,548,21,"#d1dff9","AI-assisted portrait   •   Synthetic narration")+'<rect x="738" width="8" height="720" fill="'+accent+'"/></svg>')
  await sharp(slide).composite([{input:photo,left:746,top:0}]).removeAlpha().png().toFile(name+".png")
  if(i===0)await sharp(name+".png").resize(800).webp({quality:86}).toFile(base+".webp")
 }
}
;(async()=>{for(const id of ["welcome","computer","machine","median"])await film(id,films[id]);console.log(tmp)})()

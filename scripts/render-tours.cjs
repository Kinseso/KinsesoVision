// Original silent motion guides. Requires sharp, lucide-react, DejaVu Sans and ffmpeg.
const sharp=require("sharp"), icons=require("lucide-react"), React=require("react")
const {renderToStaticMarkup}=require("react-dom/server")
const {spawn}=require("node:child_process"), {once}=require("node:events")
const tours=require("../app/tours.json")
const dir="public/tours"
require("fs").mkdirSync(dir,{recursive:true})
const icon=(name,x,y,size,color)=>renderToStaticMarkup(React.createElement(icons[name],{size,color,strokeWidth:1.6})).replace("<svg ",`<svg x="${x}" y="${y}" `)
const svg=s=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" font-family="DejaVu Sans">${s}</svg>`)
const label=(x,y,size,color,text)=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="bold">${text}</text>`
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
async function render([id,title,color,...steps]){
 const encoder=spawn("ffmpeg",["-loglevel","error","-y","-f","rawvideo","-pixel_format","rgb24","-video_size","800x450","-framerate","12","-i","-","-an","-c:v","libx264","-threads","2","-crf","21","-pix_fmt","yuv420p","-movflags","+faststart",dir+"/"+id+".mp4"],{stdio:["pipe","ignore","inherit"]})
 const done=once(encoder,"close")
 const background=`<defs><radialGradient id="a" cx="78%" cy="49%" r="69%"><stop stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="#09142c" stop-opacity="0"/></radialGradient></defs><rect width="800" height="450" fill="#09142c"/><rect width="800" height="450" fill="url(#a)"/>`
 const orbit=[93,124,157,195,237].map(r=>`<circle cx="627" cy="212" r="${r}" fill="none" stroke="${color}" opacity=".28"/>`).join("")
 const tile=(i,y)=>`<g transform="translate(627,${y}) rotate(-9)"><rect x="-82" y="-80" width="158" height="158" rx="40" fill="${color}" opacity=".23"/><rect x="-69" y="-69" width="138" height="138" rx="35" fill="${color}"/>${icon(steps[i][0],-45,-45,90,"#09142c")}</g>`
 await sharp(svg(background+orbit+tile(0,212))).extract({left:480,top:65,width:294,height:294}).resize(160).webp().toFile(dir+"/"+id+".webp")
 for(let i=0;i<3;i++){
  const [,heading,copy]=steps[i]
  const base=background+orbit+label(40,56,16,color,"KINSESO    /    "+title.toUpperCase())+label(40,161,18,color,"0"+(i+1)+"   /   03")+label(38,215,Math.min(39,680/heading.length),"white",heading)+label(40,259,18,"#deedf8",copy)
  for(let f=0;f<48;f++){
   const t=(i*48+f)/144
   const satellites=[93,124,157,195].map((r,j)=>{const a=t*Math.PI*2*(j%2?-1:1)+j*1.6;return dot(627+Math.cos(a)*r,212+Math.sin(a)*r,4+j,color)}).join("")
   const bars=[0,1,2].map(j=>`<rect x="${40+j*116}" y="333" width="109" height="5" rx="2" fill="#364b64"/><rect x="${40+j*116}" y="333" width="${109*(j<i?1:j>i?0:(f+1)/48)}" height="5" rx="2" fill="${color}"/>`).join("")
   const frame=await sharp(svg(base+satellites+tile(i,212+10*Math.sin(t*Math.PI*6))+bars)).removeAlpha().raw().toBuffer()
   if(!encoder.stdin.write(frame))await once(encoder.stdin,"drain")
  }
 }
 encoder.stdin.end()
 if((await done)[0])throw Error(id)
 console.log(id)
}
;(async()=>{for(const tour of tours)await render(tour)})()

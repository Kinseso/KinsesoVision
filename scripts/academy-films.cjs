// Run from the repository root with a private approved landscape portrait pair.
// Requires Sharp, FFmpeg with libflite and DejaVu Sans. No external API or voice sample.
const sharp=require("sharp"),fs=require("node:fs"),{execFileSync:run}=require("node:child_process")
const films=require("../app/academy/films.json")
const dir="public/learn",tmp=fs.mkdtempSync("/tmp/films-")
fs.mkdirSync(dir,{recursive:true})
const clock=sec=>new Date(Math.round(sec*1000)).toISOString().slice(11,23)
const ff=(...args)=>run("ffmpeg",["-nostdin","-loglevel","error","-y",...args])
const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;")
async function film(id,scenes){
 const home=id==="welcome",base=dir+"/"+id
 const photo=await sharp(process.argv[2]).extract({left:home?4:772,top:0,width:760,height:1024}).resize(534,720).png().toBuffer()
 const accent=({welcome:"#68f4d0",computer:"#85d9ff",machine:"#c9afff",median:"#ffcc78"})[id]
 let time=0,en="WEBVTT\n\n",fr=en
 const video=[],audio=[]
 for(const [i,[title,note,line,translation]] of scenes.entries()){
  const name=tmp+"/"+id+i
  const text=(x,y,n,color,t)=>'<text x="'+x+'" y="'+y+'" font-size="'+n+'" fill="'+color+'" font-weight="bold">'+esc(t)+'</text>'
  const dots=scenes.map((_,j)=>'<rect x="'+(54+j*80)+'" y="106" width="68" height="6" rx="3" fill="'+(j<=i?accent:"#344467")+'"/>').join("")
  const slide=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" font-family="DejaVu Sans"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#081124"/><stop offset="1" stop-color="#1f3260"/></linearGradient></defs><rect width="1280" height="720" fill="url(#bg)"/>'+dots+text(54,73,25,accent,home?"KINSESO    /    SITE TOUR":"KINSES ACADEMY    /    LESSON")+text(54,238,28,accent,"0"+(i+1)+"   /   0"+scenes.length)+text(51,324,Math.min(57,Math.floor(1050/title.length)),"white",title)+text(54,409,Math.min(38,Math.floor(1020/note.length)),accent,note)+text(54,548,21,"#d1dff9","AI-assisted portrait   •   Synthetic narration")+'<rect x="738" width="8" height="720" fill="'+accent+'"/></svg>')
  await sharp(slide).composite([{input:photo,left:746,top:0}]).removeAlpha().png().toFile(name+".png")
  if(i===0)await sharp(name+".png").resize(800).webp({quality:86}).toFile(base+".webp")
  fs.writeFileSync(name+".txt",line.replaceAll("Kinseso","Kin seh so").replaceAll("Kinses","Kin sess"))
  const pcm=ff("-f","lavfi","-i","flite=textfile="+name+".txt:voice=rms","-af","atempo=0.94,aresample=24000","-ac","1","-f","s16le","pipe:1")
  const frames=Math.ceil(pcm.length/4000)+10
  const sound=Buffer.alloc(frames*4000)
  pcm.copy(sound,8000);audio.push(sound)
  const end=time+frames/12
  const cue=clock(time)+" --> "+clock(end)+"\n"
  en+=cue+line+"\n\n";fr+=cue+translation+"\n\n"
  video.push("file '"+name+".png'","duration "+(end-time))
  time=end
 }
 fs.writeFileSync(base+".en.vtt",en.trimEnd()+"\n");fs.writeFileSync(base+".fr.vtt",fr.trimEnd()+"\n")
 fs.writeFileSync(tmp+"/frames",video.join("\n")+"\n"+video.at(-2)+"\n")
 fs.writeFileSync(tmp+"/audio",Buffer.concat(audio))
 ff("-f","concat","-safe","0","-i",tmp+"/frames","-f","s16le","-ar","24000","-ac","1","-i",tmp+"/audio","-f","lavfi","-i","color=c="+accent.replace("#","0x")+":s=1280x8:r=12:d="+time,"-filter_complex","[0:v]fps=12,format=yuv420p[main];[main][2:v]overlay=x='-1280+1280*t/"+time+"':y=712:shortest=1[out]","-map","[out]","-map","1:a","-c:v","libx264","-threads","3","-preset","fast","-crf","20","-c:a","aac","-b:a","80k","-movflags","+faststart",base+".mp4")
 console.log(id,time)
}
;(async()=>{for(const [id,scenes] of Object.entries(films))await film(id,scenes)})()

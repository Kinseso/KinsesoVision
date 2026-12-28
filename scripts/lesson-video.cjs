// Rebuild from approved, individually mastered WAV takes. No API or customer uploads.
const fs=require("node:fs"),path=require("node:path"),sharp=require("sharp")
const {execFileSync}=require("node:child_process")
const films=require("../app/academy/films.json")
const [audio,slides,...requested]=process.argv.slice(2)
const tmp=fs.mkdtempSync("/tmp/lesson-")
const ff=(...args)=>execFileSync("ffmpeg",["-v","error","-y","-nostdin",...args],{maxBuffer:16000000})
const text=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;")
const clock=n=>new Date(Math.round(n*1000/30)).toISOString().slice(11,23)
async function build(id){
 // The welcome tour is a separately mastered motion film, not a slide lesson.
 if(id==="welcome")return
 const list=films[id],base="public/learn/"+id
 const files=[],sounds=[]
 let frames=0,en="WEBVTT\n\n",fr=en
 const pro=["joins","experiment","threshold"].includes(id)
 const accent=pro?"#ffce79":"#72f1d3"
 for(const [i,[title,note,line,translation]] of list.entries()){
  const name=id+i,file=tmp+"/"+name+".png",original=path.join(slides,name+".png")
  if(["computer","median","machine"].includes(id))fs.copyFileSync(original,file)
  else{
   const words=line.split(" "),lines=[""]
   for(const w of words){if(lines.at(-1).length+w.length>53)lines.push("");lines[lines.length-1]+=" "+w}
   if(lines.length>5)throw Error(name)
   const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" font-family="DejaVu Sans">
    <rect width="1280" height="720" fill="#07172b"/><path d="M950 0h330v360Z" fill="#102d44"/>
    <text x="70" y="80" font-size="25" fill="${accent}" font-weight="bold">KINSESO ACADEMY    /    ${pro?"PROFESSIONAL":"FOUNDATIONS"}</text>
    <text x="1160" y="80" text-anchor="end" fill="white" font-size="25">0${i+1}   /   0${list.length}</text>
    <text x="70" y="205" font-weight="bold" font-size="58" fill="white">${text(title)}</text>
    <text x="73" y="278" font-size="36" fill="${accent}">${text(note)}</text>
    <rect x="72" y="339" width="6" height="210" fill="${accent}"/>
    ${lines.map((s,j)=>`<text x="104" y="${378+43*j}" fill="white" font-size="32">${text(s)}</text>`).join("")}
    <text x="72" y="627" font-size="21" fill="#afc5d8">Pause to practise    •    English / Français    •    Synthetic narration</text></svg>`
   await sharp(Buffer.from(svg)).png().toFile(file)
   if(!i)await sharp(file).resize(800).webp({quality:85}).toFile(base+".webp")
  }
  const pcm=ff("-i",path.join(audio,name+".wav"),"-ar","48000","-ac","1","-f","s16le","pipe:1")
  const count=Math.ceil(pcm.length/3200)+(title.startsWith("Pause")?21:9)
  const out=Buffer.alloc(count*3200)
  pcm.copy(out,6400);sounds.push(out)
  const timing=clock(frames)+" --> "+clock(frames+count)+"\n"
  en+=timing+line+"\n\n";fr+=timing+translation+"\n\n"
  frames+=count
  files.push("file '"+file+"'","option framerate 30","duration "+count/30)
 }
 fs.writeFileSync(tmp+"/input",files.join("\n")+"\n"+files.at(-3)+"\noption framerate 30\n")
 fs.writeFileSync(tmp+"/sound",Buffer.concat(sounds))
 ff("-f","concat","-safe","0","-i",tmp+"/input","-f","s16le","-ar","48000","-ac","1","-i",tmp+"/sound","-f","lavfi","-i","color=c="+accent.replace("#","0x")+":s=1280x8:r=30:d="+frames/30,
 "-filter_complex","[0:v]fps=30,format=yuv420p[bg];[bg][2:v]overlay=x='-1280+1280*t/"+(frames/30)+"':y=712:shortest=1[out]","-map","[out]","-map","1:a","-t",String(frames/30),"-c:v","libx264","-threads","2","-preset","veryfast","-crf","20","-g","60","-af","loudnorm=I=-17:TP=-2:LRA=8,aresample=48000","-c:a","aac","-b:a","112k","-movflags","+faststart",base+".mp4")
 for(const [lang,body] of [["en",en],["fr",fr]])fs.writeFileSync(base+"."+lang+".vtt",body.trimEnd()+"\n")
 console.log(id,frames/30)
}
;(async()=>{try{for(const id of requested.length?requested:Object.keys(films))await build(id)}finally{fs.rmSync(tmp,{recursive:true,force:true})}})()

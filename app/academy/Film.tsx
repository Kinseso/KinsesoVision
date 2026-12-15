import films from "./films.json"

export default function Film({id,f=false}:{id:keyof typeof films;f?:boolean}){
 const base="/learn/"+id
 return <div className="min-w-0 space-y-3">
  <video key={base+f} aria-label={films[id][0][0]} className="w-full aspect-video rounded-2xl bg-slate-950" controls playsInline preload="none" poster={base+".webp"} src={base+".mp4"}>
   <track kind="captions" src={base+".en.vtt"} srcLang="en" label="English" default={!f}/>
   <track kind="subtitles" src={base+".fr.vtt"} srcLang="fr" label="Français" default={f}/>
  </video>
  <p className="text-sm text-slate-300">{f?"Portrait assisté par IA · Voix de synthèse en anglais · Sous-titres français":"AI-assisted portrait · Synthetic English narration · English and French captions"}</p>
  <details><summary className="underline cursor-pointer py-2">{f?"Lire la transcription":"Read transcript"}</summary>
   {films[id].map(([title,,line,translation])=><p className="py-2" key={title}>{f?translation:line}</p>)}
  </details>
 </div>
}

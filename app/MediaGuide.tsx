import guides from "./guides.json"
export default function MediaGuide({name}:{name:keyof typeof guides}){
 const [title,...steps]=guides[name]
 return <details className="kv-guide">
 <summary>{String(title)} · 12 sec video and transcript</summary>
 <video width={800} height={450} controls playsInline preload="none" aria-label={String(title)} src={"/guides/"+name+".mp4"}>
 <track kind="captions" srcLang="en" label="English" src={"/guides/"+name+".vtt"}/>
 </video>
 <ol>{steps.map(([a,b])=><li key={a}><strong>{a}.</strong> {b}</li>)}</ol></details>
}

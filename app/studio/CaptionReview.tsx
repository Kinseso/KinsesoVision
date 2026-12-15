"use client"
import {scriptTimeline,transcript,type Project} from "../lib/creative/project"
import {download} from "./render"

export default function CaptionReview({project,select,busy,allowed}:{
 project:Project,select:(index:number)=>void,busy:boolean,allowed:boolean
}){
 const cues=scriptTimeline(project)
 const copy=transcript(project)
 return <details>
  <summary className="cursor-pointer py-2">Review caption timing</summary>
  <p>{cues.filter(c=>c.text).length} of {cues.length} scenes have text. Empty captions use the written script for subtitle and transcript files. Audio is not transcribed.</p>
  <ol>{cues.map(c=><li key={c.index} className="my-3">
   <button type="button" disabled={busy} onClick={()=>{
    select(c.index)
    requestAnimationFrame(()=>document.getElementById("scene-caption")?.focus())
   }}>Edit scene {c.index+1} · {c.range}</button>
   <p style={{overflowWrap:"anywhere"}}><strong>{c.source}</strong> <bdi>{c.text}</bdi></p>
  </li>)}</ol>
  <button type="button" disabled={!allowed||busy||!copy} onClick={()=>download(new Blob([copy],{type:"text/plain;charset=utf-8"}),"transcript.txt")}>Save timed transcript</button>
 </details>
}

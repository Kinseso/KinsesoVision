"use client";
import {useRef,useState} from "react";
import MjpegPlayer,{type Controls} from "./MjpegPlayer"
import {BookmarkPlus} from "lucide-react";
import styles from "./ReviewPlayer.module.css";

import {caseMomentLimit,type Marker} from "../lib/case-timeline";
export type Moment=Marker;
export function timestamp(ms:number) {
  const part=(value:number)=>String(Math.floor(value)).padStart(2,"0");
  return part(ms/60000)+":"+part((ms/1000)%60)+"."+String(ms%1000).padStart(3,"0");
}

export default function ReviewPlayer({src,avi=false,moments,onChange,training=false,onError,onEnded,onLength,total=moments.length}:{
  avi?:boolean; onLength?:(seconds:number)=>void; onEnded?:()=>void; total?:number; src:string; moments:Moment[]; onChange:(value:Moment[])=>void; training?:boolean; onError:()=>void;
}) {
  const video=useRef<Controls>(null);
  const [ready,setReady]=useState(false);
  const [feedback,say]=useState("");
  function mark() {
    const player=video.current;
    if(!player || !ready || total>=caseMomentLimit)return;
    player.pause();
    const ms=Math.round(player.currentTime*1000);
    if(moments.some(m=>m.ms===ms)) {
      say("This moment is already marked. Move the playhead to mark another.");
      return;
    }
    onChange([...moments,{ms,note:""}].sort((a,b)=>a.ms-b.ms));
    say("Marked "+timestamp(ms)+". Add a short note below.");
  }
  function seek(ms:number){
    const player=video.current;
    if(!player)return;
    player.pause();
    if(ms>player.duration*1000+1){say("This time is outside the clip.");return;}
    player.currentTime=ms/1000;
    player.scrollIntoView({block:"nearest"});
    say("Paused at "+timestamp(ms));
  }
  return <div className={styles.player}>
    {src && <>
      {avi?<MjpegPlayer key={src} src={src} ref={video} label="Case recording" autoPlay
        onReady={duration=>{setReady(true);onLength?.(duration)}} onEnded={onEnded} onError={()=>setReady(false)}/>:
      <video key={src} ref={el=>{video.current=el}} aria-label={training?"Practice recording":"Case recording"} src={src}
        controls playsInline muted autoPlay={!training} preload="metadata"
        onDurationChange={e=>{if(Number.isFinite(e.currentTarget.duration))onLength?.(e.currentTarget.duration)}}
        onEnded={e=>{onLength?.(e.currentTarget.currentTime);onEnded?.()}} onLoadedMetadata={()=>setReady(true)} onError={()=>{setReady(false);onError();}}
        poster={training?"/trustcloud/cabin.webp":undefined}>
        {training && <track label="English" srcLang="en" kind="captions" src="/trustcloud/cabin.vtt"/>}
      </video>}
      <button type="button" disabled={!ready || total>=caseMomentLimit} onClick={mark}>
        <BookmarkPlus size={18} aria-hidden/>Mark this moment
      </button>
      <small>{total} of {caseMomentLimit} moments · Select a time to return to that frame.</small>
      <output aria-live="polite">{feedback}</output>
    </>}
    {moments.length>0 && <ol aria-label="Marked moments">
      {moments.map((m,i)=><li key={m.ms}>
        <button type="button" disabled={!src||!ready} onClick={()=>seek(m.ms)}>{timestamp(m.ms)}</button>
        <input aria-label={"Note at "+timestamp(m.ms)} value={m.note} maxLength={140}
          autoComplete="off" placeholder="What happened here?"
          onChange={e=>onChange(moments.map((row,j)=>i===j?{...row,note:e.target.value}:row))}/>
        <button type="button" aria-label={"Remove moment at "+timestamp(m.ms)} onClick={()=>{
          onChange(moments.filter(row=>row!==m));say("Removed "+timestamp(m.ms));
        }}>Remove</button>
      </li>)}
    </ol>}
  </div>;
}

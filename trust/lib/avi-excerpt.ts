import {indexMjpeg} from "./mjpeg.ts"
import {importBytes} from "./video-files.ts"

// Write a fresh, silent, single-stream AVI from the selected complete JPEG frames.
// Do not inherit any outer container indexes, file paths, audio or other streams.
// JPEG data may itself contain sensitive metadata. This is not a redaction tool.
export function excerpt(raw:ArrayBuffer,fromMs:number,toMs:number,width:number,height:number){
 const {frames,seconds}=indexMjpeg(raw)
 const microseconds=Math.round(seconds*1e6)
 const start=Math.round(fromMs*1000/microseconds),last=Math.round(toMs*1000/microseconds)
 if(![width,height,fromMs,toMs].every(Number.isSafeInteger)||width<1||height<1||width>4096||height>4096||
    width*height>9000000||fromMs<0||toMs<=fromMs||last<=start||last>=frames.length)throw Error("Invalid range")
 const selected=frames.slice(start,last+1)
 const count=selected.length, lengths=selected.map(([a,b])=>b-a)
 const payload=lengths.reduce((sum,n)=>sum+8+n+(n%2),0)
 const size=224+payload+8+16*count
 if(size>importBytes)throw Error("Choose a shorter interval")
 const out=new Uint8Array(size),src=new Uint8Array(raw)
 const v=new DataView(out.buffer)
 let pos=0
 function tag(word:string){for(const x of word)out[pos++]=x.charCodeAt(0)}
 function u32(...nums:number[]){for(const n of nums){v.setUint32(pos,n,true);pos+=4}}
 function u16(...nums:number[]){for(const n of nums){v.setUint16(pos,n,true);pos+=2}}
 const max=Math.max(...lengths)
 tag("RIFF");u32(size-8);tag("AVI ")
 tag("LIST");u32(192);tag("hdrl")
 tag("avih");u32(56,microseconds,Math.ceil(max/seconds),0,16,count,0,1,max,width,height,0,0,0,0)
 tag("LIST");u32(116);tag("strl")
 tag("strh");u32(56);tag("vids");tag("MJPG")
 u32(0,0,0,microseconds,1000000,0,count,max,0xffffffff,0)
 u16(0,0,width,height)
 tag("strf");u32(40,40,width,height);u16(1,24);tag("MJPG")
 u32(width*height*3,0,0,0,0)
 tag("LIST");u32(4+payload);tag("movi")
 for(const [a,b] of selected){
   tag("00dc");u32(b-a);out.set(src.subarray(a,b),pos);pos+=b-a+(b-a)%2
 }
 tag("idx1");u32(count*16)
 let offset=4
 for(const n of lengths){tag("00dc");u32(16,offset,n);offset+=8+n+n%2}
 if(pos!==size)throw Error("Export incomplete")
 return new Blob([out],{type:"video/x-msvideo"})
}

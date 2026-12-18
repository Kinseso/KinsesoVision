import {importBytes,matchesFormat} from "./video-files.ts"

// Index a bounded, single-video-track MJPEG AVI. Never run an external decoder
// or trust the AVI's frame count, offsets or dimensions for allocation.
export type FrameIndex={frames:[number,number][];seconds:number}
function check(ok:boolean):asserts ok{
  if(!ok)throw Error("This AVI requires a compatible player.")
}
function checkJpeg(b:Uint8Array,start:number,end:number){
  check(end-start>=12&&b[start]===255&&b[start+1]===216)
  let offset=start+2
  while(offset+9<end && offset-start<65536){
    check(b[offset]===255)
    const code=b[offset+1],size=b[offset+2]*256+b[offset+3]
    check(size>=2&&offset+2+size<=end)
    if([192,193,194].includes(code)){
      const h=b[offset+5]*256+b[offset+6],w=b[offset+7]*256+b[offset+8]
      check(size>=8&&h>0&&w>0&&w<=4096&&h<=4096&&w*h<=9000000)
      return
    }
    check(code!==218)
    offset+=size+2
  }
  throw Error("Missing JPEG dimensions")
}
export function indexMjpeg(raw:ArrayBuffer):FrameIndex{
  check(raw.byteLength<=importBytes&&matchesFormat(raw,"avi"))
  const b=new Uint8Array(raw),v=new DataView(raw)
  const tag=(i:number)=>String.fromCharCode(...b.subarray(i,i+4))
  const n=(i:number)=>v.getUint32(i,true)
  const frames:[number,number][]=[]
  let micros=0,tracks=0,stream="",chunks=0
  function parse(start:number,end:number,section:string,depth=0){
    check(depth<=3)
    for(let p=start;p<end;){
      check(p+8<=end&&++chunks<=50000)
      const id=tag(p),length=n(p+4),body=p+8,stop=body+length
      check(stop<=end)
      if(id==="LIST"){
        check(length>=4)
        const kind=tag(body)
        if(["hdrl","strl","movi","rec "].includes(kind))parse(body+4,stop,kind,depth+1)
      }else if(id==="avih"&&section==="hdrl"&&length>=40){
        micros=n(body)
      }else if(id==="strh"&&section==="strl"&&length>=8){
        if(tag(body)==="vids"){
          check(!stream && ["MJPG","JPEG"].includes(tag(body+4).toUpperCase()))
          stream=String(tracks).padStart(2,"0")
        }
        tracks++
      }else if((section==="movi"||section==="rec ")&&stream&&(id===stream+"dc"||id===stream+"db")){
        check(frames.length<12000)
        checkJpeg(b,body,stop)
        frames.push([body,stop])
      }
      p=stop+(length%2)
    }
  }
  check(n(4)+8===b.length)
  parse(12,b.length,"AVI ")
  check(micros>=8000&&micros<=1000000&&frames.length>0)
  return {frames,seconds:micros/1e6}
}

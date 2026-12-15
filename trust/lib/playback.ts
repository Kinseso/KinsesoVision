// Only call after verifying the grant and checking the complete object's SHA-256.
export function playback(bytes:ArrayBuffer,range:string|null){
 const size=bytes.byteLength
 const headers=new Headers({"Content-Type":"video/webm","Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff","Accept-Ranges":"bytes"})
 if(!range||!/^bytes=/i.test(range)||range.includes(",")){
  headers.set("Content-Length",String(size))
  return new Response(bytes,{headers})
 }
 const m=/^bytes=(\d*)-(\d*)$/i.exec(range)
 const start=m?.[1]?Number(m[1]):Math.max(0,size-Number(m?.[2]))
 const stop=m?.[1]&&m[2]?Number(m[2]):size-1
 if(!m||(!m[1]&&!m[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(stop)||start>=size||stop<start){
  headers.set("Content-Range","bytes */"+size)
  return new Response(null,{status:416,headers})
 }
 const end=Math.min(stop+1,size)
 headers.set("Content-Range","bytes "+start+"-"+(end-1)+"/"+size)
 headers.set("Content-Length",String(end-start))
 return new Response(bytes.slice(start,end),{status:206,headers})
}

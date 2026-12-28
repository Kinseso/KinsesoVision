"use client"
import {useEffect,useRef,useState} from "react"
import {fingerprint} from "../lib/check-copy"

export default function CopyCheck({source,expected}:{source:File;expected:string}){
 const [result,show]=useState(""),serial=useRef(0)
 useEffect(()=>()=>{serial.current++},[])
 async function compare(download:File){
  const id=++serial.current
  show("Checking this copy on your device…")
  try{
   const equal=download.size===source.size&&await fingerprint(download)===expected
   if(serial.current===id)show(equal?"Size and SHA-256 match. Check playback and the Vault receipt separately.":"Copy mismatch. Preserve both files. Check the selected original and download again.")
  }catch{if(serial.current===id)show("Copy unavailable. Keep both files.")}
 }
 return <details>
  <summary>Compare a recovered file</summary>
  <p>Choose the original video downloaded from the Vault. Excerpts and case ZIP files have different fingerprints. Matching bytes alone cannot establish the origin or current cloud availability.</p>
  <input type="file" aria-label="Recovered video to compare" onChange={e=>{
   const file=e.target.files?.[0];e.target.value="";if(file)void compare(file)
  }}/>
  <p role="status">{result}</p>
 </details>
}

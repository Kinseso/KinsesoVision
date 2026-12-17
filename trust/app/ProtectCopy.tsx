"use client"
import {useRef,useState} from "react"
import {LockKeyhole, ChevronDown} from "lucide-react"
import {validPhrase} from "../lib/protected-copy"
import styles from "./ProtectCopy.module.css"

export default function ProtectCopy({busy,save,dark=false}:{
  busy:boolean;save:(phrase:string)=>Promise<boolean>;dark?:boolean
}){
  const a=useRef<HTMLInputElement>(null)
  const b=useRef<HTMLInputElement>(null)
  const [error,warn]=useState("")
  const [done,finish]=useState(false)
  function clear(){
    if(a.current)a.current.value=""
    if(b.current)b.current.value=""
    warn("")
  }
  async function submit(){
    if(busy)return
    const phrase=a.current?.value||""
    finish(false)
    if(!validPhrase(phrase)){warn("Use 12 to 256 characters. Choose several unrelated words.");return}
    if(phrase!==b.current?.value){warn("The passphrases do not match. Enter them again.");return}
    clear()
    try{finish(await save(phrase))}
    catch{warn("Could not encrypt the backup. Keep the original and try again.")}
  }
  return <details className={styles.protect+" "+(dark?styles.dark:"")}
    onToggle={event=>{if(!event.currentTarget.open)clear()}}>
    <summary><LockKeyhole size={18} aria-hidden/>Create an encrypted copy <ChevronDown size={16} aria-hidden/></summary>
    <p>Use a new passphrase of at least 12 characters. Keep it away from the file. Kinseso cannot recover it. Never use your account password.</p>
    <div className={styles.fields} onInput={()=>{warn("");finish(false)}}>
      <label>New file passphrase<input ref={a} type="password" autoComplete="new-password" maxLength={256} disabled={busy}/></label>
      <label>Repeat file passphrase<input ref={b} type="password" autoComplete="new-password" maxLength={256} disabled={busy}/></label>
    </div>
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={submit} disabled={busy}>Download encrypted backup</button>
    <p className={styles.fine}>AES-256-GCM · .ktc file · Opens in the TrustCloud recording checker.</p>
    {done&&<p role="status">Encrypted copy prepared. Save the original ZIP fingerprint separately. Send the passphrase through a different channel.</p>}
  </details>
}

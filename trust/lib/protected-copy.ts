import {maxZipBytes} from "./check-copy.ts"

// KTC1 is a fixed-format wrapper around a byte-for-byte recording ZIP.
// No file-controlled work factors, filenames, or cleartext case identifiers.
const encoder=new TextEncoder()
const magic=encoder.encode("KTC1")
const headerSize=32 // magic, 16-byte salt, 12-byte nonce
const overhead=headerSize+16 // authentication tag
export const maxProtectedBytes=maxZipBytes+overhead

export function validPhrase(value:string) {
  return value.trim().length>=12 && value.length<=256 && !/[\r\n]/.test(value)
}

async function derive(passphrase:string, salt:Uint8Array<ArrayBuffer>, usage:"encrypt"|"decrypt") {
  if(!validPhrase(passphrase))throw Error("Invalid passphrase length")
  const raw=encoder.encode(passphrase)
  try{
    const material=await crypto.subtle.importKey("raw",raw,"PBKDF2",false,["deriveKey"])
    return await crypto.subtle.deriveKey({name:"PBKDF2",salt,hash:"SHA-256",iterations:600000},material,
      {name:"AES-GCM",length:256},false,[usage])
  }finally{raw.fill(0)}
}

export async function isProtected(file:Blob) {
  const start=new Uint8Array(await file.slice(0,4).arrayBuffer())
  return magic.every((byte,i)=>start[i]===byte)
}

// Both download paths pass only a freshly constructed or fully checked ZIP.
export async function protectCopy(zip:Blob, passphrase:string) {
  if(!zip.size || zip.size>maxZipBytes)throw Error("Invalid recording size")
  const header=crypto.getRandomValues(new Uint8Array(headerSize))
  header.set(magic)
  const key=await derive(passphrase,header.slice(4,20),"encrypt")
  const bytes=new Uint8Array(await zip.arrayBuffer())
  try{
    const encrypted=await crypto.subtle.encrypt(
      {name:"AES-GCM",iv:header.slice(20),additionalData:header,tagLength:128},key,bytes)
    return new Blob([header,encrypted],{type:"application/octet-stream"})
  }finally{bytes.fill(0)}
}

// Authentication alone does not establish the validity or origin of the ZIP.
// The reader also runs inspectCopy and compares the independently saved digest.
export async function unlockCopy(file:Blob, passphrase:string) {
  if(file.size<=overhead || file.size>maxProtectedBytes || !await isProtected(file))throw Error("Invalid protected file")
  const data=new Uint8Array(await file.arrayBuffer())
  const header=data.slice(0,headerSize)
  const key=await derive(passphrase,header.slice(4,20),"decrypt")
  const plain=new Uint8Array(await crypto.subtle.decrypt(
    {name:"AES-GCM",iv:header.slice(20),additionalData:header,tagLength:128},key,data.subarray(headerSize)))
  try{return new Blob([plain],{type:"application/zip"})}
  finally{plain.fill(0)}
}

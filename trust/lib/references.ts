// Labels only. Access to a record always depends on the signed-in account.
export function reference(prefix:"INS"|"MKT"|"PAY"|"KIN",id:string=crypto.randomUUID()){
 const hex=id.replaceAll("-","").toUpperCase()
 // Use the random ends of a v4 UUID, skipping the version and variant.
 return [prefix,hex.slice(0,4),hex.slice(4,8),hex.slice(-8,-4),hex.slice(-4)].join("-")
}

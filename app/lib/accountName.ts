// Some early accounts have a sign-in address saved in the name field.
// Never derive a name from an address or from a different, public profile.
export function accountName(value:unknown):string {
  if(typeof value!=="string" || value.length>100)return ""
  const name=value.trim().normalize("NFC").replace(/\s+/gu," ")
  if(!/\p{L}/u.test(name) || /[@\p{Cc}\p{Bidi_Control}]/u.test(name.normalize("NFKC")))return ""
  return name
}

export const nameHint="Enter your name or a nickname, up to 100 characters. Leave out email addresses."

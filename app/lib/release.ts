export const version="1.0.0-beta.51-preview"
export function localStudioEnabled(){
 return process.env.KINSESO_LOCAL_STUDIO!=="off"
}
export function buildRef(){
 const sha=process.env.VERCEL_GIT_COMMIT_SHA
 return sha&&/^[0-9a-f]{40}$/.test(sha)?sha.slice(0,12):"local"
}

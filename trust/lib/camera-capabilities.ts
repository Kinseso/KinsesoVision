// Local-only onboarding. A declaration is not a verified device connection.
// Keep every direct network operation denied until a separately reviewed adapter
// binds a specific model + firmware + authenticated device and passes acceptance.
export const cameraFamilies=["Unknown / other","GPLUSPR / possible W6 family","RECODA M530G4W lead","Documented ONVIF IP camera"] as const
export type Family=typeof cameraFamilies[number]
export const sourceChoices=[
 {id:"files",label:"I can read original recording files from card, USB or a documented export",kind:"local"},
 {id:"system-video",label:"My operating system exposes the camera as a video input",kind:"local"},
 {id:"gateway",label:"Manufacturer documents an RTSP feed and I have an authorised local gateway",kind:"experimental"},
 {id:"profile-t",label:"Manufacturer documents ONVIF Profile T for this exact model and firmware",kind:"future"},
 {id:"profile-g",label:"Manufacturer documents ONVIF Profile G for this exact model and firmware",kind:"future"},
 {id:"vendor-sdk",label:"Manufacturer offers a permitted SDK for this exact model and firmware",kind:"future"}
] as const
export type Source=typeof sourceChoices[number]["id"]
export type CameraPlan={family:Family;identified:boolean;localReview:boolean;systemPreview:boolean;authorisedGateway:boolean;documentationLeads:Source[];directPairing:false;directControl:false;directLive:false;directRetrieval:false}
function label(value:string){
 // Allow ordinary exterior labels/version strings; never require a serial, IP,
 // password, Wi-Fi name, URL, private endpoint or credentials.
 return typeof value==="string"&&value.length<=48&&/^[A-Za-z0-9][A-Za-z0-9 ._()/-]*$/.test(value.trim())&&!value.includes("://")&&!/^\d{1,3}(\.\d{1,3}){3}$/.test(value)
}
export function cameraPlan(input:{family:Family;model:string;firmware:string;sources:Source[];consent:boolean}):CameraPlan|null{
 if(input.consent!==true||!cameraFamilies.some(f=>f===input.family)||!Array.isArray(input.sources)||
    input.sources.some(id=>!sourceChoices.some(s=>s.id===id))||
    (input.model!==""&&!label(input.model))||(input.firmware!==""&&!label(input.firmware)))return null
 const identified=label(input.model)&&label(input.firmware)
 const has=(id:Source)=>input.sources.includes(id)
 return {family:input.family,identified,localReview:has("files"),systemPreview:has("system-video"),
  authorisedGateway:identified&&has("gateway"),
  documentationLeads:identified?sourceChoices.filter(s=>s.kind==="future"&&has(s.id)).map(s=>s.id):[],
  directPairing:false,directControl:false,directLive:false,directRetrieval:false}
}

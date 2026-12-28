// A route describes a transport. It never grants access or authenticates hardware.
// New network adapters require a reviewed protocol and model + firmware acceptance.
export const routes = [
  {id:"card",name:"Memory card or USB storage",status:"Partially supported",detail:"Select original files. Local checks, playback for supported codecs and optional Vault backup.",transport:"file"},
  {id:"browser",name:"Phone, USB webcam or capture input",status:"Partially supported",detail:"Allow video access in SecureStream. Preview a system camera, save a still or record in a compatible browser.",transport:"media"},
  {id:"folder",name:"Desktop recording folders",status:"Partially supported",detail:"Watch a selected folder on supported browsers. Windows installation and card removal tests remain open.",transport:"directory"},
  {id:"bridge",name:"IP camera or CCTV via an authorised RTSP gateway",status:"Experimental",detail:"Local bridge files only. These are converted copies and require a configured gateway.",transport:"bridge"},
  {id:"gpluspr",name:"Multi-CH 1080p • GPLUSPR Wi-Fi",status:"Pending physical testing",detail:"The network prefix does not identify the hardware. Direct pairing awaits an approved interface, model and firmware. Try the card route separately.",transport:null},
  {id:"body",name:"Body cameras and fleet recorders",status:"Pending physical testing",detail:"Check permission and try exported files separately. A direct adapter requires the specific device contract.",transport:null},
  {id:"onvif",name:"Direct ONVIF controls",status:"Unsupported",detail:"No discovery, pairing or configuration. Check the vendor's supported profiles.",transport:null},
  {id:"other",name:"Other Wi-Fi, cellular and future Kinseso cameras",status:"Unsupported",detail:"No direct 4G, 5G or proprietary connections. A brand or chipset alone does not establish support.",transport:null}
] as const
export const resolutions = [360,720,1080] as const
export function cameraRequest(input:string,height:number):MediaStreamConstraints{
  if(!resolutions.some(x=>x===height)) throw RangeError("Select an available resolution")
  return {video:{...(input ? {deviceId:{exact:input}} : {}),width:{ideal:height*16/9},height:{ideal:height}},audio:false}
}

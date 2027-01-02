// Opt-in notifications only. No fetch handler, offline caches or page interception.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()))
self.addEventListener("push",event=>{
 let kind
 try{kind=event.data.json().type}catch{}
 if(!["call","delivery","test","camera","security"].includes(kind))return
 const call=kind==="call",delivery=kind==="delivery",security=kind==="security"
 const body=delivery?"Your test delivery has an update.":call?"Incoming invitation. Open Social Hub to respond.":kind==="test"?"Background alerts are connected.":security?"A recording or upload needs review. Open TrustCloud.":"A camera signal or motion suggestion needs review."
 event.waitUntil(self.registration.showNotification(delivery?"Kinseso Logistics":call?"Kinseso Social Hub":"TrustCloud",{
  body,tag:delivery?"kinseso-delivery":call?"kinseso-call":kind==="test"?"kinseso-test":security?"kinseso-security":"kinseso-camera",data:{call,delivery}
 }))
})
self.addEventListener("notificationclick",event=>{
 event.notification.close()
 event.waitUntil(self.clients.openWindow(event.notification.data?.delivery?"/logistics":event.notification.data?.call?"/trust/creators?view=live":"/trust/app/dashboard#monitor-heading"))
})

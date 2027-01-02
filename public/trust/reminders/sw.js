// Dedicated, owner-opted-in private reminder scope. No fetch listener or caching.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()))
self.addEventListener("push",event=>{
 let type
 try{type=event.data.json().type}catch{}
 if(type!=="ksee-reminder")return
 event.waitUntil(self.registration.showNotification("KSEE reminder",{
  body:"A private reminder is due. Open Kinseso and sign in to view it.",
  tag:"kinseso-private-reminder",data:{kind:"ksee-reminder"}
 }))
})
self.addEventListener("notificationclick",event=>{
 event.notification.close()
 event.waitUntil(self.clients.openWindow("/"))
})

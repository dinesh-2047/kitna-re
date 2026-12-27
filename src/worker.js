/* global cacheName, assets */
self.addEventListener("install",e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets))))
self.addEventListener("activate",e=>e.waitUntil((async()=>{
for(const k of await caches.keys())if(k.startsWith("kitna-")&&k!==cacheName)await caches.delete(k)
await self.clients.claim()})()))
self.addEventListener("fetch",e=>{
const u=new URL(e.request.url)
if(u.origin!==location.origin||e.request.method!=="GET"||u.pathname.startsWith("/api/"))return
const key=e.request.mode==="navigate"?"/":u.pathname
if(assets.includes(key))e.respondWith(caches.open(cacheName).then(async c=>await c.match(key)||fetch(e.request)))})
self.addEventListener("sync",e=>{if(e.tag==="ledger")e.waitUntil(self.clients.matchAll().then(list=>list.forEach(client=>client.postMessage("sync"))))})

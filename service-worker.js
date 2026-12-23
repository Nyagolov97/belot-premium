const CACHE="belot-v20-new-game-rollback";
const ASSETS=["./","./index.html","./css/main.css?v=20","./assets/player-avatars.png","./js/main.js?v=20","./js/settings.js","./js/core/deck.js","./js/rules/rules.js","./js/ai/bot.js","./manifest.json"];
self.addEventListener("install",event=>{event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(ASSETS);await self.skipWaiting()})())});
self.addEventListener("activate",event=>{event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith("belot-")&&key!==CACHE).map(key=>caches.delete(key)));await self.clients.claim()})())});
self.addEventListener("fetch",event=>{if(event.request.method!=="GET")return;event.respondWith((async()=>{const cached=await caches.match(event.request);if(cached)return cached;try{return await fetch(event.request)}catch(error){return cached||Response.error()}})())});

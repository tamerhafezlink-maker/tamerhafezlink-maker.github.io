/* RestaurantHub RestaurantHub template v16.14.55 — offline shell; external APIs remain network-only. */
'use strict';
const CACHE='rh-template-v16.14.55';
const CORE=['/','/borgy.html','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(CORE);await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('rh-borgy-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);if(url.origin!==self.location.origin)return;if(req.mode==='navigate'){event.respondWith((async()=>{try{const r=await fetch(req);if(r.ok){const c=await caches.open(CACHE);c.put(req,r.clone());}return r;}catch(e){return(await caches.match(req))||(await caches.match('/'));}})());}else if(CORE.includes(url.pathname)){event.respondWith((async()=>{const c=await caches.match(req);if(c)return c;const r=await fetch(req);if(r.ok){const cache=await caches.open(CACHE);cache.put(req,r.clone());}return r;})());}});

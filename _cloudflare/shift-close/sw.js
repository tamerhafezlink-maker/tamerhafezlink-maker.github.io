/* RestaurantHub Borgy shift-close-only v16.14.33 — same-origin offline shell. */
'use strict';
const CACHE='rh-borgy-shift-close-v161433';
const BASE=new URL(self.registration.scope).pathname.replace(/\/?$/, '/');
const CORE=[BASE,BASE+'index.html',BASE+'borgy.html',BASE+'manifest.webmanifest',BASE+'icon-192.png',BASE+'icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(CORE);await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('rh-borgy-shift-close-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);if(url.origin!==self.location.origin||!url.pathname.startsWith(BASE))return;if(req.mode==='navigate'){event.respondWith((async()=>{try{const r=await fetch(req);if(r.ok){const c=await caches.open(CACHE);c.put(req,r.clone());}return r;}catch(e){return(await caches.match(req))||(await caches.match(BASE));}})());}else if(CORE.includes(url.pathname)){event.respondWith((async()=>{const c=await caches.open(CACHE);const cached=await c.match(req);if(cached)return cached;const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r;})());}});

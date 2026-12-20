"use strict";
const CACHE_NAME="sakina-shell-v5";
const APP_SHELL=["./","./index.html","./style.css?v=full-v3","./sharing.js?v=full-v3","./shared-space.js?v=full-v3","./app.js?v=full-v3","./manifest.webmanifest","./app-icon.svg"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE_NAME).then(async cache=>{await cache.addAll(APP_SHELL);try{const url="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";const response=await fetch(new Request(url,{mode:"no-cors"}));await cache.put(url,response)}catch(e){}}).then(()=>self.skipWaiting()))});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",event=>{
 const request=event.request;if(request.method!=="GET")return;
 const url=new URL(request.url);if(url.href==="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"){event.respondWith(caches.match(url.href).then(cached=>cached||fetch(request)));return}if(url.origin!==self.location.origin)return;
 if(request.mode==="navigate"){event.respondWith(fetch(request).then(response=>{const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put("./index.html",copy));return response}).catch(()=>caches.match("./index.html")));return}
 if(!/\.(?:js|css|svg|webmanifest)$/.test(url.pathname))return;
 event.respondWith(caches.match(request).then(cached=>{const fresh=fetch(request).then(response=>{if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put(request,response.clone()));return response}).catch(()=>cached);return cached||fresh}));
});

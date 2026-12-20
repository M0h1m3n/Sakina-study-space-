"use strict";
const CACHE_NAME="sakina-shell-v11";
const APP_SHELL=["./index.html","./style.css?v=full-v7","./sharing.js?v=full-v7","./shared-space.js?v=full-v7","./app.js?v=full-v7","./manifest.webmanifest","./app-icon.svg"];
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 const isAsset=/\.(?:js|css|svg|webmanifest)$/.test(url.pathname);
 if(isAsset){
  event.respondWith(fetch(request).then(response=>{
   if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put(request,response.clone()));
   return response;
  }).catch(()=>caches.match(request)));
  return;
 }
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{
   const type=response.headers.get("content-type")||"";
   if(response.ok&&type.includes("text/html")){
    const copy=response.clone();
    caches.open(CACHE_NAME).then(cache=>cache.put("./index.html",copy));
    return response;
   }
   return caches.match("./index.html").then(cached=>cached||response);
  }).catch(()=>caches.match("./index.html")));
 }
});
const CACHE='julia-v83.40';
const ASSETS=['./','./index.html','./julia.html','./sara.html','./data.js?v=65','./sync-config.js?v=65','./manifest.json','./icon-180.png','./icon-192.png','./icon-512.png','./icon-julia-180.png','./icon-sara-180.png','./julia-goed-antwoord.m4a','./sara-goed-antwoord.m4a','./julia-klok.wav','./klok-tik.wav','./audio/julia-goed-antwoord.m4a','./audio/sara-goed-antwoord.m4a','./audio/julia-klok.wav','./audio/klok-tik.wav'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await Promise.allSettled(ASSETS.map(async path=>{const r=await fetch(path,{cache:'reload'});if(r.ok)await cache.put(path,r)}));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Only remove obsolete application caches, never LocalStorage or IndexedDB.
 await Promise.all((await caches.keys()).filter(k=>k.startsWith('julia-')&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
async function cachedResponse(request){
 const cache=await caches.open(CACHE);
 return (await cache.match(request))||(await cache.match(request,{ignoreSearch:true}))||
 (request.mode==='navigate'?new Response('Geen offline kopie van deze pagina. Verbind met internet en herlaad.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}):Response.error());
}
async function cachedAudioRange(request,range){
 const cached=await cachedResponse(request);if(!cached.ok)return cached;
 const audio=await cached.blob(),m=/^bytes=(\d*)-(\d*)$/i.exec(range),size=audio.size;
 if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Math.min(Number(m[2]),size-1):size-1;
 if(start>=size||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 return new Response(audio.slice(start,end+1),{status:206,headers:{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(end-start+1),'Content-Type':audio.type||'application/octet-stream'}});
}
self.addEventListener('fetch',event=>{
 const request=event.request,u=new URL(request.url);
 if(request.method!=='GET'||u.origin!==location.origin)return;
 const range=request.headers.get('Range');
 if(range){event.respondWith(fetch(request,{cache:'no-store'}).catch(()=>cachedAudioRange(request,range)));return}
 event.respondWith((async()=>{
  try{const response=await fetch(request,{cache:'no-store'});if(response.ok){const copy=response.clone();try{await (await caches.open(CACHE)).put(request,copy)}catch{}}return response}
  catch{return cachedResponse(request)}
 })());
});

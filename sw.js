const V='studio-v2';
const SHELL=['./','index.html','app.css','manifest.webmanifest','js/app.js','js/render.js','js/slides.js','js/tts.js','js/transcribe.js','vendor/mp4/mp4-muxer.mjs','fonts/NotoSansArabic-Regular.ttf','fonts/NotoSansArabic-Bold.ttf','fonts/NotoNaskhArabic-Regular.ttf','fonts/NotoNaskhArabic-Bold.ttf','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('studio-v')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(/\.(js|css|html)$|\/$/.test(u.pathname)&&!u.pathname.includes('/vendor/')){e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(V).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})));return}
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(resp=>{if(resp.ok&&(u.pathname.includes('/vendor/')||u.pathname.includes('/samples/'))){const cp=resp.clone();caches.open(V).then(c=>c.put(e.request,cp))}return resp})))});

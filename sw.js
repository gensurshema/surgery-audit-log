const C='audit-v423';const F=['./','index.html','presenter.js','compat.js','jszip.min.js','manifest.webmanifest','icon-192.png','icon-512.png','names.gif','grades.gif'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==H).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Online: fetch the newest copy (skip the browser cache). Offline, or no answer within 3 seconds: use the saved copy.
// The saved copy is one complete version, stored when that version installs, so files of two versions never mix.
// Only the app's own files: requests to other sites (Google Drive sync, GitHub) go straight to the network.
// The how-to pictures and the PDF reader are kept after they are first opened, and stay through updates: they are not downloaded with every version.
const H='audit-help-1';
const WAIT=3000;let slowTill=0;
const saved=r=>caches.open(C).then(c=>c.match(r,{ignoreSearch:true})).then(x=>x||(r.mode==='navigate'?caches.open(C).then(c=>c.match('index.html')):undefined));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.searchParams.has('fresh'))return;   // ?fresh= is the update check: never answer it from the saved copy
  if(/\/(help|pdf)\//.test(u.pathname)){e.respondWith(caches.open(H).then(c=>c.match(e.request).then(x=>x||fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}))).catch(()=>Response.error()));return}
  const net=fetch(new Request(e.request.url,{cache:'no-store',credentials:'same-origin'}));
  const late=new Promise(ok=>setTimeout(ok,Date.now()<slowTill?0:WAIT)).then(()=>saved(e.request)).then(r=>{if(!r)return net;slowTill=Date.now()+20000;return r});
  e.respondWith(Promise.race([net,late]).catch(()=>saved(e.request).then(r=>r||Response.error())));
  net.catch(()=>{})});

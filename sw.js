// Guarda la app para que abra sin internet. Cambia con cada versión de index.html.
// v17: abre con la copia guardada si el internet es lento, si el WiFi pide iniciar sesión
// o si el servidor falla, y nunca reemplaza la app guardada por una página que no sea la app.
const CACHE="caja-9d414f94";
const BASE=["./","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png"];
const EXTRA=["https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"]; // si falla no impide instalar
const ESPERA=3000;   // ms que esperamos al internet antes de abrir la copia guardada
const TOPE=60000;    // ms máximos para bajar algo en segundo plano
const esApp=t=>t.length>100000&&t.indexOf("window.LISTO13")>=0;
const conTope=(req,opt)=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),TOPE);
  return fetch(req,Object.assign({},opt||{},{signal:ac.signal})).finally(()=>clearTimeout(t))};
// Solo guarda la página si de verdad es Kaja completa (no la del WiFi del aeropuerto ni un error)
async function guardarPagina(r,c){
  if(!r||r.status!==200||r.redirected||(r.type!=="basic"&&r.type!=="default"))return false;
  const t=await r.clone().text();if(!esApp(t))return false;
  const k=c||await caches.open(CACHE),h={headers:{"content-type":"text/html; charset=utf-8"}};
  await k.put("./index.html",new Response(t,h));await k.put("./",new Response(t,h));return true}
self.addEventListener("install",e=>{e.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  const r=await fetch("./index.html",{cache:"reload"});
  if(!(await guardarPagina(r,c)))throw new Error("index.html no es la app");  // la versión anterior sigue funcionando
  for(const u of BASE.slice(2)){const x=await fetch(u,{cache:"reload"});
    if(!x.ok||(x.headers.get("content-type")||"").indexOf("text/html")>=0)throw new Error("falta "+u);await c.put(u,x)}
  await Promise.all(EXTRA.map(u=>c.add(u).catch(()=>{})));
  await self.skipWaiting()})())});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.indexOf("caja-")===0&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Avisos: tocar una notificación abre la app en la sección que corresponde
self.addEventListener("notificationclick",e=>{e.notification.close();const d=e.notification.data||{};
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(cs=>{const c=cs[0];
    if(c){c.postMessage({caja:"ir",v:d.v||"inicio",lib:d.lib||""});return c.focus()}
    return self.clients.openWindow("./#"+String(d.v||"inicio").split(":")[0]+(d.lib?"@"+d.lib:""))}))});
// Listo para avisos desde un servidor (push), si algún día se agrega
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(_){d={body:e.data?e.data.text():""}}
  e.waitUntil(self.registration.showNotification(d.title||"Kaja",{body:d.body||"",tag:d.tag||"caja-push",icon:"icon-192.png",data:{v:d.v||"inicio",lib:d.lib||""}}))});
const guardada=()=>caches.match("./index.html").then(h=>h||caches.match("./"));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  // Lo de otras páginas (como el precio del dólar) siempre va a internet, nunca se guarda
  if(new URL(e.request.url).origin!==self.location.origin&&!EXTRA.includes(e.request.url))return;
  // La página principal: se intenta la versión nueva por ESPERA ms; si no llega, abre la guardada
  // y la nueva se sigue bajando en segundo plano para la próxima vez.
  if(e.request.mode==="navigate"){
    const red=conTope(e.request,{cache:"no-cache"}).then(async r=>({r,ok:await guardarPagina(r)})).catch(()=>({r:null,ok:false}));
    e.waitUntil(red);
    e.respondWith(guardada().then(g=>{
      if(!g)return red.then(x=>x.r||Response.error());
      return Promise.race([red,new Promise(s=>setTimeout(()=>s(null),ESPERA))]).then(x=>x&&x.ok?x.r:g);
    }));
    return;
  }
  // Lo demás: primero lo guardado; se actualiza en segundo plano solo con respuestas buenas
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>{
    const red=conTope(e.request).then(r=>{
      const html=(r.headers.get("content-type")||"").indexOf("text/html")>=0;
      if(r&&!r.redirected&&!html&&(r.ok||r.type==="opaque")){const c=r.clone();caches.open(CACHE).then(k=>k.put(e.request,c))}
      return r}).catch(()=>hit||Response.error());
    if(hit){e.waitUntil(red.catch(()=>{}));return hit}
    return Promise.race([red,new Promise(s=>setTimeout(()=>s(Response.error()),8000))]);
  }));
});

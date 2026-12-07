// Service worker: cache do app shell para abrir sem sinal. Dados do Supabase nunca são cacheados.
var CACHE = 'leads-shell-v52';
var SHELL = ['./', 'index.html', 'css/style.css', 'css/mira.css', 'mira/logo-claro.svg', 'mira/logo-escuro.svg', 'js/app.js',  'manifest.webmanifest', 'logo-systextil.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var mesmo = url.origin === self.location.origin;
  if (!mesmo && url.hostname !== 'cdn.jsdelivr.net') return;
  e.respondWith(
    fetch(req).then(function(res){
      if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function(c){ c.put(req, cp); }); }
      return res;
    }).catch(function(){
      return caches.match(req).then(function(r){ return r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()); });
    })
  );
});

// Web Push: aviso de follow-ups enviado pelo servidor (função push-diario).
self.addEventListener('push', function(e){
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch(err) {}
  e.waitUntil(self.registration.showNotification(d.title || 'Qualificação de Leads', { body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || '/#/hoje' } }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/#/hoje';
  e.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(cs){
    for (var i = 0; i < cs.length; i++) { if ('focus' in cs[i]) { cs[i].navigate(url); return cs[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});

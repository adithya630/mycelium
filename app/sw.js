// Mycelium service worker: makes the app installable and lets it open without internet.
// Only this app's own files are cached. Database traffic is never cached here.
const VERSION = "mycelium-v75";
const SHELL = ["./", "index.html", "config.js", "manifest.webmanifest", "vendor/supabase.js", "icons/icon-192.png", "icons/icon-512.png", "register.html", "taxonomy.js", "sr-data.js", "spore-map.js"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method === "POST" && new URL(req.url).pathname.endsWith("/share-target")) {
    // "Share to Mycelium" from another app: keep the shared text/files on this device only, then open Portal capture
    e.respondWith((async () => {
      try {
        const fd = await req.formData(); const c = await caches.open("myc-share"); const files = []; let i = 0;
        for (const f of fd.getAll("files")) { if (!f || !f.size || i >= 10) continue; const k = "f" + (i++);
          await c.put("/__share__/file/" + k, new Response(f, { headers: { "Content-Type": f.type || "application/octet-stream" } }));
          files.push({ k, name: f.name || k, type: f.type || "" }); }
        await c.put("/__share__/meta", new Response(JSON.stringify({ title: fd.get("title") || "", text: fd.get("text") || "", url: fd.get("url") || "", files }), { headers: { "Content-Type": "application/json" } }));
      } catch (err) {}
      return Response.redirect("./?shared=1#capture", 303);
    })());
    return;
  }
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/\.(apk|zip)$/.test(url.pathname)) return;
  const fresh = () => fetch(req).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  });
  const isPage = req.mode === "navigate" || /(?:\/|\.html|config\.js|taxonomy\.js)$/.test(url.pathname);
  if (isPage) {
    // newest version when online, saved copy when offline
    e.respondWith(fresh().catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
  } else {
    e.respondWith(caches.match(req).then(hit => { const net = fresh().catch(() => hit); return hit || net; }));
  }
});

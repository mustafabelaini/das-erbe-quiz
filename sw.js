/* Service Worker für „Der Dümmste fliegt“.
   Zweck: App-Installation und schneller Start. Dateien kommen zuerst aus dem Netz (damit Updates sofort da sind)
   und fallen bei schlechtem Netz auf die gespeicherte Kopie zurück.
   Angefasst werden nur die Dateien dieses Spiels. Alles andere (andere Unterseiten, MQTT, fremde Hosts) läuft unverändert am Worker vorbei. */
const CACHE = "erbe-app-v1";
const SCOPE = new URL("./", self.location).href;
const CORE = [
  "./", "index.html", "lang_it.js", "fragen.js", "fragen_it.js", "frasi.js", "umfrage.js", "jeopardy.js",
  "TwemojiCountryFlags.woff2", "manifest.webmanifest", "manifest-it.webmanifest",
  "fonts/barlow-latin-400-normal.woff2", "fonts/barlow-latin-600-normal.woff2",
  "fonts/barlow-condensed-latin-700-normal.woff2", "fonts/barlow-condensed-latin-800-normal.woff2",
  "fonts/barlow-condensed-latin-800-italic.woff2",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
];
const OWN = /^(index\.html|lang_it\.js|fragen\.js|fragen_it\.js|frasi\.js|umfrage\.js|jeopardy\.js|TwemojiCountryFlags\.woff2|manifest(-it)?\.webmanifest|fonts\/[\w.-]+|icons\/[\w.-]+)?$/;
const NETWORK_WAIT_MS = 5000;

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("erbe-app-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function keyFor(req) {
  const u = new URL(req.url);
  u.search = "";
  u.hash = "";
  if (req.mode === "navigate" || u.pathname.endsWith("/index.html")) return SCOPE;
  return u.href;
}

function fromNetwork(req, key) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), NETWORK_WAIT_MS);
    fetch(req).then(res => {
      clearTimeout(t);
      if (res && res.ok && res.type === "basic") {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {});
      }
      resolve(res);
    }, err => { clearTimeout(t); reject(err); });
  });
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  const rel = url.pathname.slice(new URL(SCOPE).pathname.length);
  if (!OWN.test(rel)) return;            // z. B. gattino-3d/ oder personalmanagement-grundkurs-1/
  const key = keyFor(req);
  e.respondWith(
    fromNetwork(req, key).catch(() =>
      caches.open(CACHE).then(c => c.match(key)).then(hit => hit || Response.error())
    )
  );
});

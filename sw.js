/* 밥반장 서비스 워커: 앱 파일을 기기에 저장해 인터넷 없이도 열리게 합니다. */
const VERSION = "bb-1.30";
const SHELL = [
  "./", "index.html", "version.json", "style.css", "theme.css", "backend.js", "local.js", "app.js", "food.js", "mobile.js", "busan.json", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "fonts/noto-sans-kr-korean-400-normal.woff2", "fonts/noto-sans-kr-korean-500-normal.woff2",
  "fonts/noto-sans-kr-korean-700-normal.woff2", "fonts/noto-sans-kr-latin-400-normal.woff2",
  "fonts/noto-sans-kr-latin-500-normal.woff2", "fonts/noto-sans-kr-latin-700-normal.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (/\/(fonts|icons)\//.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
    return;
  }
  // 앱 파일: 인터넷이 되면 최신 파일, 3초 안에 안 오거나 끊기면 저장된 파일
  const cached = () => caches.match(e.request, { ignoreSearch: true })
    .then((r) => r || caches.match(new URL("index.html", self.registration.scope).href));
  const net = fetch(e.request, { cache: "no-cache" }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  });
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done && r) { done = true; resolve(r); } };
    const timer = setTimeout(() => (e.request.mode === "navigate" ? cached() : caches.match(e.request, { ignoreSearch: true })).then(finish), 3000);
    net.then((r) => { clearTimeout(timer); finish(r); })
      .catch(() => { clearTimeout(timer); cached().then((r) => finish(r || Response.error())); });
  }));
});

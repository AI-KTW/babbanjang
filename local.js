/* 밥반장 로컬 모드: 서버 없이 이 기기 안에서만 동작합니다.
   - 데이터는 브라우저 저장소(IndexedDB)에 저장합니다.
   - 화면 코드가 부르는 /api/... 요청을 가로채서 backend.js로 처리합니다. */
"use strict";
(function () {
  const DB_NAME = "babbanjang", STORE = "kv", KEY = "db";
  const realFetch = window.fetch.bind(window);
  let store = null;

  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function readDb() {
    const d = await idb();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      t.onsuccess = () => res(t.result || null);
      t.onerror = () => rej(t.error);
    });
  }
  let saving = Promise.resolve();
  let readFailed = false; // 읽기에 실패했으면 저장하지 않음 (빈 데이터로 덮어쓰기 방지)
  function writeDb(data) {
    if (readFailed) return Promise.resolve();
    saving = saving.then(() => idb().then((d) => new Promise((res, rej) => {
      const tx = d.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(data, KEY);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    }))).catch((e) => {
      console.error(e);
      if (window.toast) toast("저장하지 못했습니다. 저장 공간을 확인하고 백업 파일을 받아 두세요.", true);
    });
    return saving;
  }

  const ready = (async () => {
    let data = null;
    for (let t = 0; t < 3; t++) {
      try { data = await readDb(); readFailed = false; break; }
      catch (e) { readFailed = true; console.error("저장소 읽기 실패", e); await new Promise((r) => setTimeout(r, 400 * (t + 1))); }
    }
    store = new BB.Store(data || BB.emptyDb());
    if (readFailed) {
      // 기존 데이터를 지키기 위해 이번 실행에서는 저장하지 않고 다시 열기를 안내
      setTimeout(() => {
        const v = document.getElementById("view");
        if (v) v.innerHTML = `<div class="card bd" style="padding:28px;line-height:1.7"><h2 style="margin-top:0">저장된 기록을 불러오지 못했어요</h2>
          <p class="muted">기록은 안전하게 그대로 있어요. 앱을 다시 열어 주세요. 계속되면 휴대폰을 재시작해 보세요.</p>
          <button class="btn pri" onclick="location.reload()">다시 열기</button></div>`;
      }, 300);
      return;
    }
    // 앱에 들어 있는 부산 맛집 목록 반영 (새 버전일 때만)
    try {
      const res = await realFetch("busan.json", { cache: "no-cache" });
      if (res.ok && store.applyPreset(await res.json())) await writeDb(store.db);
    } catch (e) { /* 오프라인이면 다음에 */ }
    // 브라우저가 저장 공간이 부족할 때 임의로 지우지 않도록 요청
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  })();

  async function local(url, opt) {
    await ready;
    const u = new URL(url, location.href);
    const path = u.pathname.replace(/^\/?api\//, "");
    const q = Object.fromEntries(u.searchParams.entries());
    const method = (opt && opt.method) || "GET";
    let body = {};
    if (opt && opt.body) { try { body = JSON.parse(opt.body); } catch (e) { body = {}; } }
    const actor = decodeURIComponent((opt && opt.headers && opt.headers["X-Actor"]) || "");
    if (readFailed) return { status: 503, body: { error: "저장된 기록을 불러오지 못했어요. 앱을 다시 열어 주세요." } };
    const r = store.call(method, path, q, body, actor);
    if (r.status === 200 && (method !== "GET" || path === "food")) await writeDb(store.db);
    return r;
  }

  // /api/ 요청 가로채기
  window.fetch = async function (input, opt) {
    const url = typeof input === "string" ? input : input.url;
    const u = new URL(url, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith("/api/")) return realFetch(input, opt);
    const r = await local(url, opt);
    const isText = typeof r.body === "string";
    return new Response(isText ? r.body : JSON.stringify(r.body), {
      status: r.status, headers: { "Content-Type": r.ctype || "application/json; charset=utf-8" } });
  };

  // 다운로드 링크(<a href="/api/...">): 파일로 저장
  document.addEventListener("click", async (e) => {
    const a = e.target.closest && e.target.closest('a[href^="/api/"]');
    if (!a) return;
    e.preventDefault();
    const r = await local(a.getAttribute("href"), { method: "GET" });
    if (r.status !== 200) return window.toast && toast((r.body && r.body.error) || "내보내지 못했습니다.", true);
    const blob = new Blob([r.body], { type: r.ctype || "application/octet-stream" });
    const file = new File([blob], r.filename || "download", { type: blob.type });
    // 휴대폰: 공유 시트(카톡, 메일, 파일 저장)로 바로 보낼 수 있으면 그것을 씁니다.
    if (navigator.canShare && navigator.canShare({ files: [file] }) && window.matchMedia("(max-width:820px)").matches) {
      try { await navigator.share({ files: [file], title: r.filename }); return; } catch (err) { if (err.name === "AbortError") return; }
    }
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href; link.download = r.filename || "download";
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
    if (/backup/.test(r.filename || "")) localStorage.setItem("bb.lastBackup", new Date().toISOString());
  });

  window.BB_LOCAL = { ready, get store() { return store; } };
})();

/* 밥반장 모바일·앱: 아래 탭 메뉴, 더보기, 앱 설치, 서비스 워커, 계정 */
"use strict";

const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let installEvt = null;

function renderTabbar(p) {
  $("#tabbar").innerHTML = NAV.map(([k, t]) => `<a href="#/${k}" class="${k === p ? "on" : ""}">${ICON[k]}<span>${t}</span></a>`).join("");
}

// ───────────── 앱 설치 ─────────────
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvt = e;
  $("#install").hidden = false;
});
window.addEventListener("appinstalled", () => { installEvt = null; $("#install").hidden = true; toast("앱을 설치했습니다."); });
$("#install").onclick = installHelp;

async function installHelp() {
  if (installEvt) {
    installEvt.prompt();
    await installEvt.userChoice;
    installEvt = null;
    $("#install").hidden = true;
    return;
  }
  const https = location.protocol === "https:" || location.hostname === "localhost";
  modal({ title: "휴대폰에 앱 설치", size: "sm sheet",
    body: `${isStandalone() ? '<div class="notice ok" style="margin-top:0">지금 앱으로 실행 중입니다.</div>' : ""}
      ${https ? "" : '<div class="notice" style="margin-top:0;background:#FEF3C7;color:#92400E">앱 설치는 <b>https://</b> 주소에서만 됩니다.</div>'}
      <div class="install-step ${isIOS ? "hl" : ""}"><b>아이폰 (Safari)</b><ol>
        <li>Safari로 이 주소를 엽니다. (다른 브라우저는 설치가 안 될 수 있어요)</li>
        <li>아래쪽 <b>공유 버튼</b> <span class="ico">⬆︎</span>을 누릅니다.</li>
        <li><b>홈 화면에 추가</b>를 누르고 <b>추가</b>를 누릅니다.</li></ol></div>
      <div class="install-step ${!isIOS ? "hl" : ""}"><b>안드로이드 (Chrome, 삼성 인터넷)</b><ol>
        <li>Chrome으로 이 주소를 엽니다.</li>
        <li>오른쪽 위 <b>⋮ 메뉴</b> → <b>앱 설치</b> (또는 <b>홈 화면에 추가</b>)를 누릅니다.</li></ol></div>
      <div class="install-step"><b>PC (Chrome, Edge)</b><ol><li>주소창 오른쪽의 <b>설치 아이콘</b>을 누르거나, 메뉴 → <b>앱 설치</b>를 누릅니다.</li></ol></div>
      <p class="hint" style="margin-bottom:0;line-height:1.6">설치하면 홈 화면 아이콘으로 바로 열리고 인터넷 없이도 동작합니다. 데이터는 이 기기에만 저장됩니다.<br>아이폰은 <b>꼭 홈 화면에 추가해서</b> 쓰세요. Safari에서만 열어 두고 오래 안 쓰면 저장된 데이터가 지워질 수 있습니다.</p>`,
    foot: `<button class="btn pri" data-close>확인</button>` });
}

// ───────────── 계정 ─────────────
async function logout() {
  if (!(await confirmBox("로그아웃할까요? 다시 들어오려면 팀 코드가 필요합니다.", "로그아웃", false))) return;
  await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json", "X-BB": "1" }, body: "{}" });
  localStorage.removeItem("bb.lastState");
  closeModal();
  showLogin("로그아웃했습니다.");
}

function bindAccount(el) {
  $("#install-help", el).onclick = installHelp;
  if (!$("#chg-code", el)) return; // 로컬 모드: 로그인 없음
  $("#chg-code", el).onclick = () => {
    const m = modal({ title: "팀 코드 변경", size: "sm",
      body: `<div class="form" style="grid-template-columns:100px 1fr">
        <label>현재 코드</label><input type="password" id="c-cur" autocomplete="current-password">
        <label>새 코드</label><input type="password" id="c-new" autocomplete="new-password" placeholder="6자 이상">
        <label>새 코드 확인</label><input type="password" id="c-new2" autocomplete="new-password"></div>
        <p class="hint" style="margin-bottom:0">바꾸면 이 기기를 뺀 <b>모든 기기가 로그아웃</b>됩니다. 팀원들에게 새 코드를 알려 주세요.</p>`,
      foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">변경</button>` });
    $("#ok", m).onclick = async () => {
      if ($("#c-new", m).value !== $("#c-new2", m).value) return toast("새 코드가 서로 다릅니다.", true);
      await api("POST", "auth/change", { current: $("#c-cur", m).value, code: $("#c-new", m).value });
      closeModal(); toast("팀 코드를 바꿨습니다.");
    };
  };
}

// ───────────── 서비스 워커 / 온라인 상태 ─────────────
// ───────────── 자동 업데이트 ─────────────
// 앱을 열 때, 다시 화면에 나올 때, 30분마다 version.json 을 서버에서 직접 확인합니다.
// 새 버전이면 저장해 둔 앱 파일(캐시)을 비우고 새로고침합니다. 기록 데이터(IndexedDB)는 건드리지 않습니다.
const swOK = "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost");
let updating = false;
async function forceUpdate(newV) {
  if (updating || sessionStorage.getItem("bb.tried") === newV) return; // 같은 버전으로 반복 새로고침 방지
  updating = true;
  sessionStorage.setItem("bb.tried", newV);
  try {
    // 새 화면 파일을 실제로 받을 수 있을 때만 새로고침 (도중에 끊겨도 기존 앱은 그대로 열림)
    const r = await fetch("index.html?v=" + encodeURIComponent(newV), { cache: "no-store" });
    if (!r.ok) throw new Error("index");
    if (swOK) { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update().catch(() => {}); }
  } catch (e) { updating = false; sessionStorage.removeItem("bb.tried"); return; }
  sessionStorage.setItem("bb.updated", newV || "1");
  const u = new URL(location.href);
  u.searchParams.set("v", newV || Date.now());
  u.searchParams.delete("action");
  location.replace(u.toString());
}
// 입력 창이 열려 있으면 업데이트를 미뤘다가, 창을 닫은 뒤에 적용
let pendingV = null;
setInterval(() => { if (pendingV && !document.querySelector(".modal-bg") && !document.hidden) { const v = pendingV; pendingV = null; forceUpdate(v); } }, 1500);
async function checkUpdate(manual) {
  if (!navigator.onLine) { if (manual) toast("인터넷이 연결되면 확인할 수 있어요.", true); return; }
  try {
    const res = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    const { version } = await res.json();
    if (version && version !== window.APP_VERSION) {
      if (document.querySelector(".modal-bg")) { pendingV = version; return; }
      return forceUpdate(version);
    }
    if (manual) toast(`최신 버전이에요 (${window.APP_VERSION}).`);
  } catch (e) { if (manual) toast("확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.", true); }
}
window.checkUpdate = checkUpdate;
if (swOK) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {}));
checkUpdate();
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkUpdate(); });
window.addEventListener("pageshow", (e) => { if (e.persisted) checkUpdate(); });
setInterval(checkUpdate, 30 * 60 * 1000);
if (sessionStorage.getItem("bb.updated")) {
  const v = sessionStorage.getItem("bb.updated");
  sessionStorage.removeItem("bb.updated");
  setTimeout(() => toast(`새 버전${v && v !== "1" ? " " + v : ""}으로 업데이트했어요.`), 800);
}
window.addEventListener("online", () => { if (S && S.offline) load(); });
window.addEventListener("offline", () => $("#offline").classList.add("show"));

// 화면이 이 파일보다 먼저 그려졌을 때(느린 인터넷) 탭 메뉴를 바로 그립니다.
if (typeof S !== "undefined" && S) renderTabbar(page());

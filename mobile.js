/* 밥반장 모바일·앱: 아래 탭 메뉴, 더보기, 앱 설치, 서비스 워커, 계정 */
"use strict";

const TABS = [["today", "오늘"], ["meals", "기록"], ["settle", "정산"], ["food", "맛집"]];
const MORE = [["fund", "공동비"], ["stats", "통계"], ["settings", "설정"]];
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let installEvt = null;

function renderTabbar(p) {
  const inMore = MORE.some(([k]) => k === p);
  $("#tabbar").innerHTML = TABS.map(([k, t]) => `<a href="#/${k}" class="${k === p ? "on" : ""}">${ICON[k]}<span>${t}</span></a>`).join("") +
    `<a href="#" id="more" class="${inMore ? "on" : ""}"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg><span>${inMore ? PAGES.find(([k]) => k === p)[1] : "더보기"}</span></a>`;
  $("#more").onclick = (e) => { e.preventDefault(); moreSheet(); };
}

function moreSheet() {
  const m = modal({ title: "더보기", size: "sm sheet",
    body: `<div class="more-list">${MORE.map(([k, t]) => `<a href="#/${k}">${ICON[k]}<span>${t}</span><i>›</i></a>`).join("")}</div>
      <div class="more-sec"><label class="muted small">작업자 (기록에 남는 이름)</label>
        <select id="m-actor" style="width:100%"><option value="">선택 안 함</option>${S.members.filter((x) => x.active || x.name === actor()).map((x) => `<option ${x.name === actor() ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>
      <div class="more-sec" style="display:flex;gap:8px;flex-wrap:wrap">${isStandalone() ? "" : '<button class="btn" id="m-install">앱으로 설치</button>'}<a class="btn" href="/api/backup">백업 파일 받기</a></div>` });
  $$(".more-list a", m).forEach((a) => a.addEventListener("click", () => closeModal()));
  $("#m-actor", m).onchange = (e) => { localStorage.setItem("bb.actor", e.target.value); renderChrome(); toast(e.target.value ? `작업자: ${e.target.value}` : "작업자 선택 해제"); };
  const ib = $("#m-install", m); if (ib) ib.onclick = installHelp;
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
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
window.addEventListener("online", () => { if (S && S.offline) load(); });
window.addEventListener("offline", () => $("#offline").classList.add("show"));

// 화면이 이 파일보다 먼저 그려졌을 때(느린 인터넷) 탭 메뉴를 바로 그립니다.
if (typeof S !== "undefined" && S) renderTabbar(page());

/* 밥반장 프런트엔드 — 외부 라이브러리 없음 */
"use strict";

// ───────────── 유틸 ─────────────
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const won = (n) => Math.round(Number(n) || 0).toLocaleString("ko-KR");
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + won(Math.abs(n));
const sgnCls = (n) => (n > 0 ? "plus" : n < 0 ? "minus" : "");
const TYPE = { cafeteria: "구내식당", outside: "외식" };
const PAY = { common: "공동비", personal: "개인 결제" };
const KIND = { deposit: "입금", refund: "환급" };
const POLICY = { leader: "밥반장이 부담", payer: "결제자가 부담 (공동비 결제면 밥반장)", split: "참석 멤버가 나눠 부담" };
const WEEK = "일월화수목금토";
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmtDate = (s) => { const d = new Date(s + "T00:00:00"); return `${d.getMonth() + 1}/${d.getDate()} (${WEEK[d.getDay()]})`; };
const fmtMonth = (m) => `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`;
const shiftMonth = (m, k) => { const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + k, 1); return ymd(d).slice(0, 7); };
const typeBadge = (t) => `<span class="bdg ${t === "cafeteria" ? "caf" : "out"}">${TYPE[t]}</span>`;
const heads = (m) => m.attendeeIds.length + (m.guests || 0);
const perPerson = (m) => (heads(m) ? Math.round(m.amount / heads(m)) : m.amount);
const ICON = {
  today: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  meals: '<svg viewBox="0 0 24 24"><path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v6M7 3v6M17 3c-2 2-2 6 0 8v10"/></svg>',
  fund: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/></svg>',
  settle: '<svg viewBox="0 0 24 24"><path d="M9 7h6M9 11h6M9 15h4M6 3h12a1 1 0 0 1 1 1v17l-3-2-2 2-2-2-2 2-2-2-3 2V4a1 1 0 0 1 1-1z"/></svg>',
  stats: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  del: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
};

function toast(msg, err, action) {
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "") + (action ? " has-act" : "");
  t.textContent = msg;
  if (action) {
    const b = document.createElement("button");
    b.textContent = action.label;
    b.onclick = () => { t.remove(); action.fn(); };
    t.appendChild(b);
  }
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), action ? 6000 : err ? 4500 : 2500);
}

// ───────────── 상태 / API ─────────────
let S = null; // 서버 상태
const UI = {
  month: ymd(new Date()).slice(0, 7),
  mealFilter: { type: "", leader: "" },
  fundMonth: "",
  settleMonth: "",
  statsYear: new Date().getFullYear(),
};
const actor = () => localStorage.getItem("bb.actor") || "";

async function api(method, path, body) {
  const opt = { method, headers: { "X-Actor": encodeURIComponent(actor()), "X-BB": "1" } };
  if (body !== undefined) {
    opt.headers["Content-Type"] = "application/json";
    opt.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch("/api/" + path, opt);
  } catch (e) {
    toast("처리하지 못했습니다. 앱을 다시 열어 주세요.", true);
    throw e;
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith("auth/")) { showLogin(); throw new Error("login"); }
  if (!res.ok) {
    toast(data.error || "오류가 발생했습니다.", true);
    if (res.status === 409 || res.status === 404) await load();
    throw new Error(data.error);
  }
  if (data.state) setState(data.state);
  return data;
}

function setState(st) {
  S = st;
  S.mById = Object.fromEntries(S.members.map((m) => [m.id, m]));
  if (!st.offline) {
    const { mById, ...plain } = st; void mById;
    try { localStorage.setItem("bb.lastState", JSON.stringify({ ...plain, savedAt: new Date().toISOString() })); } catch (e) { /* 용량 초과 무시 */ }
  }
  $("#offline").classList.toggle("show", !!st.offline);
  $("#banner").classList.remove("show");
  renderChrome();
  render();
}
const nm = (id) => (S.mById[id] ? S.mById[id].name : id == null ? "-" : "(삭제됨)");
const activeMembers = () => S.members.filter((m) => m.active);

async function load() {
  let res;
  try {
    res = await fetch("/api/state");
  } catch (e) {
    const cached = localStorage.getItem("bb.lastState");
    if (cached) return setState({ ...JSON.parse(cached), offline: true });
    throw e;
  }
  if (res.status === 401) return showLogin();
  setState(await res.json());
}

function showLogin(msg) {
  $("#app").hidden = true;
  $("#login").hidden = false;
  $("#login-msg").textContent = msg || "";
  setTimeout(() => $("#login-code").focus(), 50);
}
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: $("#login-code").value }) }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : { error: "서버에 연결할 수 없습니다." };
  if (!res || !res.ok) { $("#login-msg").textContent = data.error || "로그인하지 못했습니다."; return; }
  $("#login-code").value = "";
  $("#login").hidden = true;
  $("#app").hidden = false;
  await load();
});

// ───────────── 라우팅 / 공통 화면 ─────────────
const PAGES = [
  ["today", "오늘"], ["meals", "식사 기록"], ["fund", "공동비"], ["settle", "정산"], ["stats", "통계"], ["food", "맛집"], ["settings", "설정"],
];
// 아래 탭(=왼쪽 메뉴)은 5개. 공동비·통계는 정산·기록 안의 하위 탭입니다.
const NAV = [["today", "오늘"], ["meals", "기록"], ["settle", "정산"], ["food", "맛집"], ["settings", "설정"]];
const PARENT = { stats: "meals", fund: "settle" };
const SUBS = { meals: [["meals", "목록"], ["stats", "통계"]], settle: [["settle", "정산"], ["fund", "공동비"]] };
const page = () => (location.hash.slice(2) || "today").split("?")[0];
window.addEventListener("hashchange", () => { closeModal(); render(); });

function renderChrome() {
  $("#nav").innerHTML = NAV.map(([k, t]) => `<a href="#/${k}" data-k="${k}">${ICON[k]}${t}</a>`).join("");
  const d = new Date(S.today + "T00:00:00");
  $("#today").textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`;
}
$("#reload").addEventListener("click", () => load());

function render() {
  if (!S) return;
  const p = PAGES.find(([k]) => k === page()) ? page() : "today";
  const parent = PARENT[p] || p;
  document.body.dataset.page = parent;
  $$("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.k === parent));
  if (window.renderTabbar) renderTabbar(parent);
  $("#title").textContent = NAV.find(([k]) => k === parent)[1];
  const scroll = window.scrollY;
  const view = $("#view");
  if (SUBS[parent]) {
    view.innerHTML = `<div class="subtabs">${SUBS[parent].map(([k, t]) => `<a href="#/${k}" class="${k === p ? "on" : ""}">${t}</a>`).join("")}</div><div id="subview"></div>`;
    VIEWS[p]($("#subview"));
  } else VIEWS[p](view);
  if (render.last === p) window.scrollTo(0, scroll);
  render.last = p;
}

// ───────────── 모달 ─────────────
function modal({ title, body, foot, size, onMount }) {
  closeModal();
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal ${size || ""}"><div class="mh"><h3>${title}</h3><button class="icon-btn" data-close>✕</button></div>
    <div class="mb">${body}</div><div class="mf">${foot || ""}</div></div>`;
  document.body.appendChild(bg);
  bg.addEventListener("mousedown", (e) => { if (e.target === bg) bg.dataset.down = "1"; });
  bg.addEventListener("click", (e) => { if ((e.target === bg && bg.dataset.down) || e.target.closest("[data-close]")) closeModal(); bg.dataset.down = ""; });
  onMount && onMount(bg);
  const first = $("input:not([type=checkbox]):not([type=hidden]),select", bg);
  if (first && !window.matchMedia("(max-width:820px)").matches) first.focus(); // 휴대폰에서는 키보드가 바로 뜨지 않게
  return bg;
}
function closeModal() { const m = $(".modal-bg"); if (m) m.remove(); if ($("#banner").classList.contains("show")) load(); }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

function confirmBox(msg, okLabel = "확인", danger = true) {
  return new Promise((resolve) => {
    const m = modal({ title: "확인", size: "sm", body: `<div style="line-height:1.6">${msg}</div>`,
      foot: `<button class="btn" data-close>취소</button><button class="btn ${danger ? "danger" : "pri"}" id="ok">${okLabel}</button>` });
    $("#ok", m).onclick = () => { closeModal(); resolve(true); };
    $$("[data-close]", m).forEach((b) => b.addEventListener("click", () => resolve(false)));
  });
}

// ───────────── 오늘 ─────────────
function monthSummary(month) {
  const ms = S.meals.filter((m) => m.date.startsWith(month));
  const total = ms.reduce((a, m) => a + m.amount, 0);
  const h = ms.reduce((a, m) => a + heads(m), 0);
  const caf = ms.filter((m) => m.type === "cafeteria");
  return { total, count: ms.length, perPerson: h ? Math.round(total / h) : 0, caf: caf.length, out: ms.length - caf.length,
    cafAmt: caf.reduce((a, m) => a + m.amount, 0) };
}

function viewToday(el) {
  const cur = S.currentLeaderId;
  const month = S.today.slice(0, 7);
  const sm = monthSummary(month);
  const todayMeals = S.meals.filter((m) => m.date === S.today);
  const cafPct = sm.count ? Math.round((sm.caf / sm.count) * 100) : 0;
  const onboarded = S.meals.length || S.txns.length || localStorage.getItem("bb.onboarded");
  if (activeMembers().length < 2 || !onboarded) return viewOnboard(el);
  void cafPct;
  el.innerHTML = `
  <div class="today">
    <div class="card hero hero-dark hero2 ${todayMeals.length ? "is-done" : ""}">
      <div class="h-top">
        <div class="avatar">${esc(nm(cur).slice(0, 1))}</div>
        <div class="h-who"><div class="lab">${todayMeals.length ? "다음 밥반장" : "오늘의 밥반장"}</div>
          <div class="name">${esc(nm(cur))}${/팀장$/.test(nm(cur)) ? "" : "<small>팀장</small>"}</div></div>
        <div class="h-tools"><button class="glass-icon" id="skip" title="건너뛰기" aria-label="건너뛰기"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l9 7-9 7z"/><path d="M19 5v14"/></svg></button><button class="glass-icon" id="swap" title="반장 바꾸기" aria-label="반장 바꾸기"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4L3 8l4 4"/><path d="M3 8h14"/><path d="M17 20l4-4-4-4"/><path d="M21 16H7"/></svg></button></div>
      </div>
      ${todayMeals.length ? `<button class="h-done" id="today-done">✓ 오늘 기록 완료 · ${esc(nm(todayMeals[0].leaderId))} · ${esc(todayMeals[0].place || TYPE[todayMeals[0].type])} ${won(todayMeals.reduce((a, m) => a + m.amount, 0))}원<i>›</i></button>`
        : `<div class="h-next"><span class="lab">다음</span>${S.upcoming.map((id) => `<span class="nx">${esc(nm(id))}</span>`).join('<i>›</i>') || '<span class="nx">-</span>'}</div>`}
      <div class="h-actions ${todayMeals.length ? "after" : ""}">
        <button class="btn pri" id="rec-out">${todayMeals.length ? "추가 기록" : "외식 기록"}</button>
        <button class="btn glass" id="rec-caf">구내식당 <b>${won(S.settings.cafeteriaPrice * activeMembers().length)}</b></button>
      </div>
    </div>
    <div class="card sum4">
      <a href="#/stats"><span>${Number(month.slice(5))}월 지출</span><b>${won(sm.total)}</b></a>
      <a href="#/meals"><span>식사</span><b>${sm.count}회</b></a>
      <a href="#/stats"><span>1인 평균</span><b>${won(sm.perPerson)}</b></a>
      <a href="#/fund"><span>공동비</span><b class="${S.fundBalance < 0 ? "minus" : ""}">${S.fundBalance < 0 ? "−" : ""}${won(Math.abs(S.fundBalance))}</b></a>
    </div>
    <div id="home-extra" class="home-extra"></div>
  </div>`;
  if (cur) {
    $("#rec-out").onclick = () => mealForm(null, { type: "outside" });
    $("#rec-caf").onclick = quickCafeteria;
    $("#skip").onclick = skipDialog;
    $("#swap").onclick = swapDialog;
    const done = $("#today-done"); if (done) done.onclick = () => (location.hash = "#/meals");
  }
  bindMealTable(el);
  if (window.renderHomeExtras) renderHomeExtras($("#home-extra"));
}

// 구내식당 한 번에 기록: 오늘 반장, 활성 멤버 전원, 단가 × 인원, 공동비 결제 (실행 취소 가능)
async function quickCafeteria() {
  const prev = S.currentLeaderId;
  const ids = activeMembers().map((m) => m.id);
  const r = await api("POST", "meals", { date: S.today, leaderId: prev, type: "cafeteria", place: "", attendeeIds: ids, guests: 0,
    amount: S.settings.cafeteriaPrice * ids.length, payMethod: "common", payerId: null, memo: "" });
  toast(`구내식당 ${ids.length}명 ${won(S.settings.cafeteriaPrice * ids.length)}원 기록했어요`, false, { label: "실행 취소", fn: async () => {
    const m = S.meals.find((x) => x.id === r.id);
    if (m) await api("DELETE", `meals/${m.id}?version=${m.version}`);
    if (S.members.some((x) => x.id === prev && x.active)) await api("POST", "rotation", { action: "set", leaderId: prev, reason: "기록 취소" });
    toast("기록을 취소했어요.");
  } });
}

// 처음 시작: 팀장이 2명 이상 될 때까지 오늘 화면에서 바로 등록
function viewOnboard(el) {
  const act = activeMembers();
  const inactive = S.members.filter((m) => !m.active);
  el.innerHTML = `
  <div class="card hero hero-dark onboard">
    <div class="lab">시작하기</div>
    <div class="ob-title">밥반장 순번을 만들어 볼까요?</div>
    <p class="ob-desc">팀장 이름을 <b>순번 순서대로</b> 추가하세요. 2명 이상이면 바로 시작할 수 있어요.</p>
    ${act.length ? `<div class="queue">${act.map((m, i) => `<div class="q"><span>${i + 1}</span>${esc(m.name)}</div>`).join("")}</div>` : ""}
    <form class="ob-form" id="ob-form">
      <input type="text" id="ob-name" placeholder="${act.length ? `${act.length + 1}번째 팀장 이름` : "첫 번째 팀장 이름"}" autocomplete="off" enterkeyhint="done" maxlength="30">
      <button class="btn pri" type="submit">추가</button>
    </form>
    ${act.length >= 2 ? `<button class="btn big ob-start" id="ob-start">이 순서로 시작하기 →</button>` : ""}
    ${inactive.length ? `<p class="ob-desc small">쉬는 중인 멤버 ${inactive.length}명은 <a href="#/settings">설정</a>에서 다시 켤 수 있어요.</p>` : ""}
    <p class="ob-desc small">이전에 쓰던 데이터가 있다면 <a href="#/settings">설정 → 백업에서 복원</a>으로 가져오세요.</p>
  </div>`;
  $("#ob-form").onsubmit = async (e) => {
    e.preventDefault();
    const v = $("#ob-name").value.trim();
    if (!v) return $("#ob-name").focus();
    await api("POST", "members", { name: v });
    const n = $("#ob-name");
    if (n) n.focus();
  };
  const st = $("#ob-start");
  if (st) st.onclick = () => { localStorage.setItem("bb.onboarded", "1"); render(); toast(`${nm(S.currentLeaderId)} 팀장부터 시작합니다.`); };
}

function skipDialog() {
  const cur = S.currentLeaderId;
  const m = modal({ title: "순번 건너뛰기", size: "sm",
    body: `<p style="margin-top:0"><b>${esc(nm(cur))}</b> 팀장의 차례를 건너뛰고 <b>${esc(nm(S.upcoming[0] ?? cur))}</b> 팀장으로 넘깁니다.</p>
      <div class="form" style="grid-template-columns:60px 1fr"><label>사유</label><input type="text" id="reason" placeholder="예: 휴가, 출장 (선택)"></div>`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">건너뛰기</button>` });
  $("#ok", m).onclick = async () => {
    await api("POST", "rotation", { action: "skip", expected: cur, reason: $("#reason", m).value.trim() });
    closeModal(); toast("순번을 넘겼습니다.");
  };
}

function swapDialog() {
  const cur = S.currentLeaderId;
  const m = modal({ title: "반장 바꾸기", size: "sm",
    body: `<p style="margin-top:0" class="muted">오늘의 밥반장을 직접 지정합니다. 이후 순번은 지정한 사람 다음부터 이어집니다.</p>
      <div class="form" style="grid-template-columns:60px 1fr"><label>반장</label>
      <select id="who">${activeMembers().map((x) => `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
      <label>사유</label><input type="text" id="reason" placeholder="선택"></div>`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">지정</button>` });
  $("#ok", m).onclick = async () => {
    await api("POST", "rotation", { action: "set", expected: cur, leaderId: Number($("#who", m).value), reason: $("#reason", m).value.trim() });
    closeModal(); toast("밥반장을 바꿨습니다.");
  };
}

// ───────────── 식사 기록 ─────────────
function mealTable(meals, { compact, footer } = {}) {
  if (!meals.length) return `<div class="empty">기록이 없습니다.</div>`;
  return mealTableDesk(meals, { compact, footer }) + mealCards(meals, { footer });
}

function mealCards(meals, { footer } = {}) {
  const total = meals.reduce((a, m) => a + m.amount, 0);
  return `<div class="only-mob meal-cards">${meals.map((m) => `<div class="meal-card" data-edit="${m.id}">
      <div class="r1"><span class="d">${fmtDate(m.date)}</span>${typeBadge(m.type)}<b class="pl">${esc(m.place || (m.type === "cafeteria" ? "구내식당" : "-"))}</b><span class="amt">${won(m.amount)}원</span></div>
      <div class="r2 muted">반장 ${esc(nm(m.leaderId))} · ${m.attendeeIds.length}명${m.guests ? ` +손님 ${m.guests}` : ""} · 1인 ${won(perPerson(m))}원 · ${m.payMethod === "common" ? "공동비" : esc(nm(m.payerId)) + " 결제"}${m.memo ? " · " + esc(m.memo) : ""}</div>
    </div>`).join("")}
    ${footer ? `<div class="meal-card total"><span>${footer} 합계 (${meals.length}건)</span><b>${won(total)}원</b></div>` : ""}</div>`;
}

function mealTableDesk(meals, { compact, footer } = {}) {
  const total = meals.reduce((a, m) => a + m.amount, 0);
  return `<table class="tbl only-desk"><thead><tr>
    <th>날짜</th><th>구분</th><th>식당</th><th>밥반장</th><th>참석</th>
    <th class="num">금액</th><th class="num">1인당</th><th>결제</th>${compact ? "" : "<th>메모</th>"}<th class="act"></th></tr></thead>
    <tbody>${meals.map((m) => `<tr>
      <td>${fmtDate(m.date)}</td><td>${typeBadge(m.type)}</td>
      <td>${esc(m.place || (m.type === "cafeteria" ? "구내식당" : "-"))}</td>
      <td>${esc(nm(m.leaderId))}</td>
      <td title="${esc(m.attendeeIds.map(nm).join(", "))}">${m.attendeeIds.length}명${m.guests ? ` <span class="muted">+손님 ${m.guests}</span>` : ""}</td>
      <td class="num"><b>${won(m.amount)}</b></td><td class="num">${won(perPerson(m))}</td>
      <td>${m.payMethod === "common" ? '<span class="bdg gray">공동비</span>' : `<span class="bdg pers">${esc(nm(m.payerId))} 결제</span>`}</td>
      ${compact ? "" : `<td class="memo" title="${esc(m.memo)}">${esc(m.memo)}</td>`}
      <td class="act"><button class="icon-btn" data-edit="${m.id}" title="수정">${ICON.edit}</button>${compact ? "" : `<button class="icon-btn" data-del="${m.id}" title="삭제">${ICON.del}</button>`}</td>
    </tr>`).join("")}</tbody>
    ${footer ? `<tfoot><tr><td colspan="5">${footer} 합계 (${meals.length}건)</td><td class="num">${won(total)}</td><td class="num"></td><td colspan="${compact ? 2 : 3}"></td></tr></tfoot>` : ""}
  </table>`;
}
function bindMealTable(el) {
  $$("[data-edit]", el).forEach((b) => (b.onclick = () => mealForm(S.meals.find((m) => m.id === Number(b.dataset.edit)))));
  $$("[data-del]", el).forEach((b) => (b.onclick = async () => {
    const m = S.meals.find((x) => x.id === Number(b.dataset.del));
    if (!(await confirmBox(`${fmtDate(m.date)} ${esc(m.place || "구내식당")} ${won(m.amount)}원 기록을 삭제할까요?<br><span class="muted small">현재 순번은 바뀌지 않습니다. 필요하면 '반장 바꾸기'로 조정해 주세요.</span>`, "삭제"))) return;
    await api("DELETE", `meals/${m.id}?version=${m.version}`);
    toast("삭제했습니다.");
  }));
}

function viewMeals(el) {
  const f = UI.mealFilter;
  const all = UI.month === "all" ? S.meals : S.meals.filter((m) => m.date.startsWith(UI.month));
  const meals = all.filter((m) => (!f.type || m.type === f.type) && (!f.leader || m.leaderId === Number(f.leader)));
  const leaders = [...new Set(S.meals.map((m) => m.leaderId))];
  el.innerHTML = `
  <div class="toolbar">
    ${monthNav(UI.month, true)}
    <select id="ft"><option value="">구분 전체</option><option value="cafeteria" ${f.type === "cafeteria" ? "selected" : ""}>구내식당</option><option value="outside" ${f.type === "outside" ? "selected" : ""}>외식</option></select>
    <select id="fl"><option value="">밥반장 전체</option>${S.members.filter((m) => leaders.includes(m.id)).map((m) => `<option value="${m.id}" ${String(m.id) === f.leader ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select>
    <span class="sp"></span>
    <button class="btn pri" id="add">＋ 기록</button>
  </div>
  <div class="card fill">${mealTable(meals, { footer: UI.month === "all" ? "전체" : fmtMonth(UI.month) })}</div>`;
  bindMonthNav(el, (m) => { UI.month = m; render(); });
  $("#ft").onchange = (e) => { f.type = e.target.value; render(); };
  $("#fl").onchange = (e) => { f.leader = e.target.value; render(); };
  $("#add").onclick = () => mealForm();
  bindMealTable(el);
}

function monthNav(m, allowAll) {
  return `<div class="monthnav"><button class="btn sm" data-mv="-1" ${m === "all" ? "disabled" : ""}>‹</button>
    <b>${m === "all" ? "전체 기간" : fmtMonth(m)}</b><button class="btn sm" data-mv="1" ${m === "all" ? "disabled" : ""}>›</button>
    ${allowAll ? `<button class="btn sm ghost" data-mv="all">${m === "all" ? "이번 달" : "전체"}</button>` : ""}</div>`;
}
function bindMonthNav(el, set) {
  $$("[data-mv]", el).forEach((b) => (b.onclick = () => {
    const v = b.dataset.mv;
    const cur = UI._mn;
    if (v === "all") set(b.textContent === "전체" ? "all" : S.today.slice(0, 7));
    else set(shiftMonth(cur, Number(v)));
  }));
}

function mealForm(meal, preset) {
  const edit = !!meal;
  const st = S.settings;
  const d = meal ? { ...meal, attendeeIds: [...meal.attendeeIds] } : {
    date: S.today, leaderId: S.currentLeaderId, type: "outside", place: "", attendeeIds: activeMembers().map((m) => m.id),
    guests: 0, amount: 0, payMethod: "common", payerId: null, memo: "", ...(preset || {}),
  };
  let amountTouched = edit;
  // 수정 시에는 비활성 멤버라도 기록에 포함된 사람은 보여줌
  const pool = S.members.filter((m) => m.active || d.attendeeIds.includes(m.id) || m.id === d.leaderId || m.id === d.payerId);
  const places = [...new Set(S.meals.filter((m) => m.place).map((m) => m.place))];

  const m = modal({
    title: edit ? "식사 기록 수정" : "식사 기록",
    body: `<div class="form">
      <label>날짜</label><div><input type="date" id="f-date" value="${d.date}" style="width:180px"></div>
      <label>밥반장</label><div><select id="f-leader" style="width:180px">${pool.map((x) => `<option value="${x.id}" ${x.id === d.leaderId ? "selected" : ""}>${esc(x.name)}${x.id === S.currentLeaderId ? " (오늘 순번)" : ""}${x.active ? "" : " (비활성)"}</option>`).join("")}</select>
        <div class="hint" id="f-leader-hint"></div></div>
      <label>구분</label><div class="seg" id="f-type"><button type="button" data-v="cafeteria">구내식당</button><button type="button" data-v="outside">외식</button></div>
      <label id="l-place">식당 이름</label><div id="w-place"><input type="text" id="f-place" list="dl-place" value="${esc(d.place)}" placeholder="이전에 간 식당은 자동완성됩니다" autocomplete="off">
        <datalist id="dl-place">${places.map((p) => `<option value="${esc(p)}">`).join("")}</datalist></div>
      <label style="align-self:start;padding-top:6px">참석자</label><div>
        <div class="chips" id="f-att">${pool.map((x) => `<label class="chip ${d.attendeeIds.includes(x.id) ? "on" : ""} ${x.active ? "" : "dim"}"><input type="checkbox" value="${x.id}" ${d.attendeeIds.includes(x.id) ? "checked" : ""}>${esc(x.name)}</label>`).join("")}</div>
        <div style="margin-top:8px;display:flex;align-items:center;gap:10px"><span class="muted">손님</span>
          <div class="stepper"><button type="button" data-g="-1">−</button><span id="f-guests">${d.guests}</span><button type="button" data-g="1">+</button></div>
          <span class="hint">손님 몫: ${POLICY[st.guestPolicy]}</span></div></div>
      <label>금액</label><div><div class="amount"><input type="text" inputmode="numeric" id="f-amount" value="${d.amount ? won(d.amount) : ""}" placeholder="0">원
        <span class="hint" id="f-pp"></span></div><div class="hint" id="f-auto"></div></div>
      <label>결제 방식</label><div style="display:flex;gap:10px;align-items:center"><div class="seg" id="f-pay"><button type="button" data-v="common">공동비</button><button type="button" data-v="personal">개인 결제</button></div>
        <select id="f-payer" style="width:160px">${pool.map((x) => `<option value="${x.id}">${esc(x.name)} 결제</option>`).join("")}</select></div>
      <label>메모</label><input type="text" id="f-memo" value="${esc(d.memo)}" placeholder="선택">
    </div>`,
    foot: `${edit ? `<button class="btn danger" id="f-del">삭제</button>` : ""}${edit ? `<span class="hint only-desk">마지막 수정 ${esc(d.updatedAt.replace("T", " ").slice(0, 16))}</span>` : `<span class="hint only-desk">저장하면 다음 순번으로 넘어갑니다.</span>`}<span class="sp"></span>
      <button class="btn" data-close>취소</button><button class="btn pri" id="f-save">${edit ? "수정 저장" : "저장"}</button>`,
  });

  const amountEl = $("#f-amount", m);
  const parseAmt = () => Number(amountEl.value.replace(/[^\d]/g, "")) || 0;
  const att = () => $$("#f-att input:checked", m).map((i) => Number(i.value));
  let payerTouched = edit && d.payMethod === "personal";
  $("#f-payer", m).value = d.payerId ?? d.leaderId;

  function sync() {
    $$("#f-type button", m).forEach((b) => b.classList.toggle("on", b.dataset.v === d.type));
    $("#f-type", m).classList.toggle("caf-on", d.type === "cafeteria");
    $$("#f-pay button", m).forEach((b) => b.classList.toggle("on", b.dataset.v === d.payMethod));
    $("#f-payer", m).style.display = d.payMethod === "personal" ? "" : "none";
    const isCaf = d.type === "cafeteria";
    $("#l-place", m).textContent = isCaf ? "장소" : "식당 이름";
    $("#f-place", m).placeholder = isCaf ? "구내식당 (비워 두면 '구내식당')" : "이전에 간 식당은 자동완성됩니다";
    $$("#f-att .chip", m).forEach((c) => c.classList.toggle("on", $("input", c).checked));
    $("#f-guests", m).textContent = d.guests;
    const h = att().length + d.guests;
    if (isCaf && !amountTouched) amountEl.value = won(st.cafeteriaPrice * h);
    $("#f-auto", m).innerHTML = isCaf ? (amountTouched
      ? `직접 입력한 금액입니다. <a href="#" id="f-recalc">자동 계산으로 되돌리기</a> (${won(st.cafeteriaPrice)}원 × ${h}명 = ${won(st.cafeteriaPrice * h)}원)`
      : `자동 계산: 1인 ${won(st.cafeteriaPrice)}원 × ${h}명. 직접 고칠 수도 있습니다.`) : "";
    const rc = $("#f-recalc", m);
    if (rc) rc.onclick = (e) => { e.preventDefault(); amountTouched = false; sync(); };
    const a = parseAmt();
    $("#f-pp", m).textContent = h ? `1인당 약 ${won(a / h)}원 (${h}명)` : "";
    const lid = Number($("#f-leader", m).value);
    $("#f-leader-hint", m).textContent = !edit && lid !== S.currentLeaderId ? `오늘 순번은 ${nm(S.currentLeaderId)} 팀장입니다. 저장 후 순번은 ${nm(lid)} 팀장 다음 사람으로 넘어갑니다.` : "";
    $("#f-leader-hint", m).className = "hint warn";
    if (!payerTouched) $("#f-payer", m).value = lid;
  }
  $$("#f-type button", m).forEach((b) => (b.onclick = () => { d.type = b.dataset.v; sync(); }));
  $$("#f-pay button", m).forEach((b) => (b.onclick = () => { d.payMethod = b.dataset.v; sync(); }));
  $$("#f-att input", m).forEach((i) => (i.onchange = sync));
  $$("[data-g]", m).forEach((b) => (b.onclick = () => { d.guests = Math.max(0, d.guests + Number(b.dataset.g)); sync(); }));
  $("#f-leader", m).onchange = sync;
  $("#f-payer", m).onchange = () => { payerTouched = true; };
  amountEl.oninput = () => {
    amountTouched = true;
    const pos = amountEl.value.length - amountEl.selectionStart;
    const v = parseAmt();
    amountEl.value = v ? won(v) : "";
    amountEl.setSelectionRange(amountEl.value.length - pos, amountEl.value.length - pos);
    sync();
  };
  sync();

  if (edit) $("#f-del", m).onclick = async () => {
    if (!(await confirmBox(`${fmtDate(meal.date)} ${esc(meal.place || "구내식당")} ${won(meal.amount)}원 기록을 삭제할까요?<br><span class="muted small">현재 순번은 바뀌지 않습니다.</span>`, "삭제"))) return;
    await api("DELETE", `meals/${meal.id}?version=${meal.version}`);
    toast("삭제했습니다.");
  };
  $("#f-save", m).onclick = async () => {
    const body = {
      date: $("#f-date", m).value, leaderId: Number($("#f-leader", m).value), type: d.type,
      place: $("#f-place", m).value.trim(), attendeeIds: att(), guests: d.guests, amount: parseAmt(),
      payMethod: d.payMethod, payerId: d.payMethod === "personal" ? Number($("#f-payer", m).value) : null,
      memo: $("#f-memo", m).value.trim(),
    };
    if (!body.date) return toast("날짜를 입력해 주세요.", true);
    if (!body.attendeeIds.length && !body.guests) return toast("참석자를 한 명 이상 선택해 주세요.", true);
    if (body.type === "outside" && !body.place) return toast("식당 이름을 입력해 주세요.", true);
    if (!body.amount && !(await confirmBox("금액이 0원입니다. 그대로 저장할까요?", "저장", false))) return;
    if (edit) { body.version = meal.version; await api("PUT", `meals/${meal.id}`, body); toast("수정했습니다."); }
    else {
      await api("POST", "meals", body);
      toast(`저장했습니다. 다음 밥반장은 ${nm(S.currentLeaderId)} 팀장입니다.`);
    }
    closeModal();
  };
}

// ───────────── 공동비 ─────────────
function viewFund(el) {
  const month = UI.fundMonth;
  const list = month ? S.txns.filter((t) => t.date.startsWith(month)) : S.txns;
  const dep = S.txns.filter((t) => t.kind === "deposit").reduce((a, t) => a + t.amount, 0);
  const ref = S.txns.filter((t) => t.kind === "refund").reduce((a, t) => a + t.amount, 0);
  const spent = S.meals.filter((m) => m.payMethod === "common").reduce((a, m) => a + m.amount, 0);
  const per = {};
  S.txns.forEach((t) => { per[t.memberId] = (per[t.memberId] || 0) + (t.kind === "deposit" ? t.amount : -t.amount); });
  const months = [...new Set(S.txns.map((t) => t.date.slice(0, 7)))].sort().reverse();
  el.innerHTML = `
  <div class="card stat fund-line mb compact"><div><div class="l">공동비 잔액</div><div class="v ${S.fundBalance < 0 ? "minus" : ""}">${S.fundBalance < 0 ? "−" : ""}${won(Math.abs(S.fundBalance))}<small>원</small></div></div>
    <div class="s">입금 ${won(dep)}${ref ? ` − 환급 ${won(ref)}` : ""} − 식사 지출 ${won(spent)}${S.fundBalance < 0 ? '<br><span class="minus">잔액이 부족해요. 입금이 필요합니다.</span>' : ""}</div></div>
  <div class="fund-acts mb">
    <button class="btn pri" id="t-add">＋ 입금 / 환급</button>
    <div class="bulk"><input type="text" inputmode="numeric" id="b-amt" value="${won(S.settings.bulkAmount)}"><button class="btn" id="b-go">${activeMembers().length}명 일괄 입금</button></div>
  </div>
  <div class="card fill">
      <div class="hd"><h2>입금·환급 내역</h2><span class="sp"></span>
        <select id="fm"><option value="">전체 기간</option>${months.map((x) => `<option value="${x}" ${x === month ? "selected" : ""}>${fmtMonth(x)}</option>`).join("")}</select></div>
      ${list.length ? `<div class="only-mob m-list">${list.map((t) => `<div class="m-row">
          <div class="m-main"><b>${esc(nm(t.memberId))}</b> ${t.kind === "deposit" ? '<span class="bdg pers">입금</span>' : '<span class="bdg out">환급</span>'}
            <div class="muted small">${fmtDate(t.date)} ${t.date.slice(0, 4)}${t.memo ? " · " + esc(t.memo) : ""}</div></div>
          <b class="num ${t.kind === "refund" ? "minus" : ""}">${t.kind === "refund" ? "−" : ""}${won(t.amount)}</b>
          <span class="m-act"><button class="icon-btn" data-tedit="${t.id}">${ICON.edit}</button><button class="icon-btn" data-tdel="${t.id}">${ICON.del}</button></span></div>`).join("")}
          <div class="m-row total"><span>합계 (${list.length}건)</span><b>${won(list.reduce((a, t) => a + (t.kind === "deposit" ? t.amount : -t.amount), 0))}원</b></div></div>
        <table class="tbl only-desk"><thead><tr><th>날짜</th><th>팀장</th><th>구분</th><th class="num">금액</th><th>메모</th><th class="act"></th></tr></thead><tbody>
        ${list.map((t) => `<tr><td>${fmtDate(t.date)} <span class="muted small">${t.date.slice(0, 4)}</span></td><td>${esc(nm(t.memberId))}</td>
          <td>${t.kind === "deposit" ? '<span class="bdg pers">입금</span>' : '<span class="bdg out">환급</span>'}</td>
          <td class="num ${t.kind === "refund" ? "minus" : ""}"><b>${t.kind === "refund" ? "−" : ""}${won(t.amount)}</b></td><td class="memo">${esc(t.memo)}</td>
          <td class="act"><button class="icon-btn" data-tedit="${t.id}">${ICON.edit}</button><button class="icon-btn" data-tdel="${t.id}">${ICON.del}</button></td></tr>`).join("")}
        </tbody><tfoot><tr><td colspan="3">합계 (${list.length}건)</td><td class="num">${won(list.reduce((a, t) => a + (t.kind === "deposit" ? t.amount : -t.amount), 0))}</td><td colspan="2"></td></tr></tfoot></table>`
        : '<div class="empty">입금 내역이 없습니다.</div>'}
  </div>`;
  void per;
  $("#fm").onchange = (e) => { UI.fundMonth = e.target.value; render(); };
  $("#t-add").onclick = () => txnForm();
  $("#b-go").onclick = bulkDialog;
  $$("[data-tedit]", el).forEach((b) => (b.onclick = () => txnForm(S.txns.find((t) => t.id === Number(b.dataset.tedit)))));
  $$("[data-tdel]", el).forEach((b) => (b.onclick = async () => {
    const t = S.txns.find((x) => x.id === Number(b.dataset.tdel));
    if (!(await confirmBox(`${fmtDate(t.date)} ${esc(nm(t.memberId))} ${KIND[t.kind]} ${won(t.amount)}원을 삭제할까요?`, "삭제"))) return;
    await api("DELETE", `txns/${t.id}?version=${t.version}`); toast("삭제했습니다.");
  }));
}

function bulkDialog() {
  const amt = Number($("#b-amt").value.replace(/[^\d]/g, ""));
  if (!amt) return toast("금액을 입력해 주세요.", true);
  const am = activeMembers();
  const m = modal({ title: "일괄 입금", size: "sm",
    body: `<div class="form" style="grid-template-columns:70px 1fr"><label>날짜</label><input type="date" id="b-date" value="${S.today}">
      <label>메모</label><input type="text" id="b-memo" value="${fmtMonth(S.today.slice(0, 7))} 공동비"></div>
      <p class="muted" style="margin-bottom:0">${am.map((x) => esc(x.name)).join(", ")} — 각 <b>${won(amt)}원</b>, 합계 <b>${won(amt * am.length)}원</b></p>`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">등록</button>` });
  $("#ok", m).onclick = async () => {
    const r = await api("POST", "txns/bulk", { date: $("#b-date", m).value, amount: amt, memo: $("#b-memo", m).value.trim() });
    closeModal(); toast(`${r.count}명에게 입금을 등록했습니다.`);
  };
}

function txnForm(t) {
  const edit = !!t;
  const d = t || { date: S.today, memberId: activeMembers()[0]?.id, kind: "deposit", amount: "", memo: "" };
  const pool = S.members.filter((x) => x.active || x.id === d.memberId);
  const m = modal({ title: edit ? "공동비 내역 수정" : "입금 / 환급 등록", size: "sm",
    body: `<div class="form" style="grid-template-columns:70px 1fr">
      <label>구분</label><div class="seg" id="t-kind"><button type="button" data-v="deposit">입금</button><button type="button" data-v="refund">환급 (돌려줌)</button></div>
      <label>날짜</label><input type="date" id="t-date" value="${d.date}">
      <label>팀장</label><select id="t-mem">${pool.map((x) => `<option value="${x.id}" ${x.id === d.memberId ? "selected" : ""}>${esc(x.name)}${x.active ? "" : " (비활성)"}</option>`).join("")}</select>
      <label>금액</label><div class="amount"><input type="text" inputmode="numeric" id="t-amt" value="${d.amount ? won(d.amount) : ""}" placeholder="0">원</div>
      <label>메모</label><input type="text" id="t-memo" value="${esc(d.memo)}" placeholder="선택"></div>
      <p class="hint" style="margin-bottom:0">환급: 공동비에서 팀장에게 돈을 돌려준 경우 (예: 멤버가 빠질 때 남은 잔액 정리)</p>`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">${edit ? "수정 저장" : "등록"}</button>` });
  let kind = d.kind;
  const sync = () => $$("#t-kind button", m).forEach((b) => b.classList.toggle("on", b.dataset.v === kind));
  $$("#t-kind button", m).forEach((b) => (b.onclick = () => { kind = b.dataset.v; sync(); }));
  sync();
  const amt = $("#t-amt", m);
  amt.oninput = () => { const v = Number(amt.value.replace(/[^\d]/g, "")); amt.value = v ? won(v) : ""; };
  $("#ok", m).onclick = async () => {
    const body = { date: $("#t-date", m).value, memberId: Number($("#t-mem", m).value), kind,
      amount: Number(amt.value.replace(/[^\d]/g, "")), memo: $("#t-memo", m).value.trim() };
    if (!body.amount) return toast("금액을 입력해 주세요.", true);
    if (edit) { body.version = t.version; await api("PUT", `txns/${t.id}`, body); } else await api("POST", "txns", body);
    closeModal(); toast(edit ? "수정했습니다." : "등록했습니다.");
  };
}

// ───────────── 정산 ─────────────
async function viewSettle(el) {
  const month = UI.settleMonth;
  el.innerHTML = '<div class="empty">계산 중…</div>';
  const r = await (await fetch("/api/settle" + (month ? "?month=" + month : ""))).json();
  if (page() !== "settle") return;
  const f = r.fund;
  const months = [...new Set([...S.meals, ...S.txns].map((x) => x.date.slice(0, 7)))].sort().reverse();
  const period = month ? fmtMonth(month) : "전체 누적";
  const tot = (k) => r.rows.reduce((a, x) => a + x[k], 0);
  const cols = month ? 7 : 6;
  el.innerHTML = `
  <div class="toolbar">
    <select id="sm"><option value="">전체 누적</option>${months.map((x) => `<option value="${x}" ${x === month ? "selected" : ""}>${fmtMonth(x)}</option>`).join("")}</select>
    <span class="sp"></span>
    <button class="btn" id="export">내보내기</button>
  </div>
  <div class="print-only">
    <div class="pr-head"><div><h1>점심 식비 정산서</h1><div style="margin-top:6px">정산 기간: ${period}${month ? ` (${month}-01 ~ ${month}-${new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()})` : ""}</div></div>
      <table class="sign"><tr><td>작성</td><td>검토</td><td>확인</td></tr><tr><td></td><td></td><td></td></tr></table></div>
    <table class="pr-sum"><tr>
      ${month ? `<td>전월 이월</td><td class="num">${won(f.carry)}원</td>` : ""}
      <td>총 입금</td><td class="num">${won(f.deposit - f.refund)}원</td><td>공동비 지출</td><td class="num">${won(f.commonSpent)}원</td></tr><tr>
      <td>개인 결제</td><td class="num">${won(f.personal)}원</td><td>공동비 잔액</td><td class="num"><b>${won(f.balance)}원</b></td>${month ? "<td></td><td></td>" : ""}</tr></table>
  </div>
  <div class="grid g4 mb screen-only settle-sum no-hl">
    <div class="card stat"><div class="l">총 입금</div><div class="v">${won(f.deposit - f.refund)}<small>원</small></div>${f.refund ? `<div class="s">입금 ${won(f.deposit)} − 환급 ${won(f.refund)}</div>` : ""}${month ? `<div class="s">전월 이월 공동비 ${won(f.carry)}원</div>` : ""}</div>
    <div class="card stat"><div class="l">공동비 지출</div><div class="v">${won(f.commonSpent)}<small>원</small></div></div>
    <div class="card stat hl"><div class="l">공동비 잔액 ${month ? "(월말 기준)" : ""}</div><div class="v ${f.balance < 0 ? "minus" : ""}">${f.balance < 0 ? "−" : ""}${won(Math.abs(f.balance))}<small>원</small></div></div>
    <div class="card stat"><div class="l">개인 결제</div><div class="v">${won(f.personal)}<small>원</small></div><div class="s">개인이 먼저 낸 금액 (잔액에 +로 반영)</div></div>
  </div>
  <div class="card fill">
    <div class="hd screen-only"><h2>팀장별 정산 — ${period}</h2><span class="sp"></span><span class="muted small">잔액 + 남은 돈 / − 낼 돈 · 손님 몫: ${POLICY[S.settings.guestPolicy]}</span></div>
    ${r.rows.length ? `<div class="only-mob screen-only settle-cards">${r.rows.map((x) => `<div class="s-card ${x.active ? "" : "inactive"}">
        <div class="s-top"><b>${esc(x.name)}</b>${x.active ? "" : ' <span class="muted small">(비활성)</span>'}<span class="s-bal ${sgnCls(x.balance)}">${signed(x.balance)}<small>원</small></span></div>
        <div class="s-grid">${month ? `<span>이월<b class="${sgnCls(x.carry)}">${signed(x.carry)}</b></span>` : ""}<span>입금<b>${won(x.deposit)}</b></span><span>개인 결제<b>${won(x.personal)}</b></span>
          <span>참석<b>${x.count}회</b></span><span>내 몫<b>${won(x.share)}</b></span></div></div>`).join("")}
        <div class="s-card total"><span>잔액 합계</span><b>${signed(tot("balance"))}원</b></div></div>
      <table class="tbl settle-table"><thead><tr><th>팀장</th>${month ? '<th class="num">전월 이월</th>' : ""}<th class="num">입금</th><th class="num">개인 결제</th><th class="num">참석 횟수</th><th class="num">내 몫</th><th class="num">잔액</th></tr></thead>
    <tbody>${r.rows.map((x) => `<tr class="${x.active ? "" : "inactive"}"><td><b>${esc(x.name)}</b>${x.active ? "" : ' <span class="muted small">(비활성)</span>'}</td>
      ${month ? `<td class="num ${sgnCls(x.carry)}">${signed(x.carry)}</td>` : ""}
      <td class="num">${won(x.deposit)}</td><td class="num">${won(x.personal)}</td><td class="num">${x.count}회</td><td class="num">${won(x.share)}</td>
      <td class="num ${sgnCls(x.balance)}"><b>${signed(x.balance)}</b></td></tr>`).join("")}</tbody>
    <tfoot><tr><td>합계</td>${month ? `<td class="num">${signed(tot("carry"))}</td>` : ""}<td class="num">${won(tot("deposit"))}</td><td class="num">${won(tot("personal"))}</td><td class="num"></td><td class="num">${won(tot("share"))}</td><td class="num">${signed(tot("balance"))}</td></tr></tfoot></table>`
    : '<div class="empty">정산할 데이터가 없습니다.</div>'}
    <div class="bd muted small screen-only foot-note"><span class="check ${r.check ? "ok" : "bad"}">${r.check ? "✓ 검증됨: 팀장 잔액 합계 = 공동비 잔액" : "✕ 합계가 맞지 않습니다"}</span><br>
      내 몫 = 참석한 식사마다 (금액 ÷ 참석 인원)의 합. 1원 단위 나머지는 밥반장(개인 결제면 결제자)에게 붙습니다.<br>
      잔액 = ${month ? "전월 이월 + " : ""}입금 + 개인 결제 − 내 몫 &nbsp;·&nbsp; 공동비 잔액 = 총 입금 − 공동비로 결제한 식사 합계
    </div>
  </div>
  <div class="print-only pr-foot">잔액: + 남은 돈 / − 낼 돈 &nbsp;|&nbsp; 내 몫 = 참석한 식사의 (금액 ÷ 참석 인원) 합계 &nbsp;|&nbsp; 손님 몫: ${POLICY[S.settings.guestPolicy]}<br>
    검증: 멤버 잔액 합계 ${signed(tot("balance"))}원 = 공동비 잔액 ${won(f.balance)}원 ${r.check ? "(일치)" : "(불일치)"} &nbsp;|&nbsp; 출력일 ${S.today}</div>`;
  $("#sm").onchange = (e) => { UI.settleMonth = e.target.value; render(); };
  $("#export").onclick = () => {
    const q = month ? "?month=" + month : "";
    const m = modal({ title: "내보내기", size: "sm sheet", body: `<div class="menu-list">
        <a href="/api/export/settle.csv${q}"><b>정산표</b><span>엑셀(CSV) · ${period}</span></a>
        <a href="/api/export/meals.csv${q}"><b>식사 기록</b><span>엑셀(CSV) · ${period}</span></a>
        <button id="ex-print"><b>인쇄 / PDF</b><span>결재용 A4 한 장</span></button></div>` });
    $("#ex-print", m).onclick = () => { closeModal(); setTimeout(() => window.print(), 100); };
    $$(".menu-list a", m).forEach((a) => a.addEventListener("click", () => setTimeout(closeModal, 50)));
  };
}

// ───────────── 통계 ─────────────
async function viewStats(el) {
  const year = UI.statsYear;
  const r = await (await fetch("/api/stats?year=" + year)).json();
  if (page() !== "stats") return;
  const max = Math.max(1, ...r.months.map((m) => m.total));
  const yTotal = r.months.reduce((a, m) => a + m.total, 0);
  const yCount = r.months.reduce((a, m) => a + m.count, 0);
  const c = r.byType.cafeteria, o = r.byType.outside;
  const lmax = Math.max(1, ...r.leaders.map((x) => x[1]));
  el.innerHTML = `<div class="fill stats-fill">
  <div class="toolbar"><div class="monthnav"><button class="btn sm" id="yp">‹</button><b>${year}년</b><button class="btn sm" id="yn">›</button></div></div>
  <div class="grid g4 mb">
    <div class="card stat"><div class="l">연간 총액</div><div class="v">${won(yTotal)}<small>원</small></div></div>
    <div class="card stat"><div class="l">식사 횟수</div><div class="v">${yCount}<small>회</small></div></div>
    <div class="card stat"><div class="l">구내식당</div><div class="v">${c.count}<small>회</small></div><div class="s">${won(c.amount)}원</div></div>
    <div class="card stat"><div class="l">외식</div><div class="v">${o.count}<small>회</small></div><div class="s">${won(o.amount)}원</div></div>
  </div>
  <div class="card mb"><div class="hd"><h2>월별 총액</h2></div><div class="bd">
    <div class="bars">${r.months.map((m) => `<div class="b ${m.total ? "" : "zero"}" title="${m.count}회 ${won(m.total)}원"><em>${m.total ? won(m.total) : ""}</em><i style="height:${(m.total / max) * 150}px"></i><span>${Number(m.month.slice(5))}월</span></div>`).join("")}</div>
  </div></div>
  <div class="grid g2">
    <div class="card"><div class="hd"><h2>밥반장별 담당 횟수</h2></div><div class="bd">
      ${r.leaders.length ? r.leaders.map(([id, n]) => `<div class="hbar"><span>${esc(nm(id))}</span><div class="t"><i style="width:${(n / lmax) * 100}%"></i></div><span class="num">${n}회</span></div>`).join("") : '<div class="empty">기록 없음</div>'}
    </div></div>
    <div class="card"><div class="hd"><h2>자주 간 식당 (외식)</h2></div>
      ${r.places.length ? `<table class="tbl"><thead><tr><th>#</th><th>식당</th><th class="num">방문</th><th class="num">총액</th><th class="num">회당 평균</th></tr></thead><tbody>
        ${r.places.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.place)}</b></td><td class="num">${p.count}회</td><td class="num">${won(p.amount)}</td><td class="num">${won(p.amount / p.count)}</td></tr>`).join("")}</tbody></table>`
        : '<div class="empty">기록 없음</div>'}
    </div>
  </div></div>`;
  $("#yp").onclick = () => { UI.statsYear--; render(); };
  $("#yn").onclick = () => { UI.statsYear++; render(); };
}

// ───────────── 설정 ─────────────
async function viewSettings(el) {
  const st = S.settings;
  const ms = S.members;
  const SEC = UI.setSec || "members";
  el.innerHTML = `
  <div class="subtabs set-tabs">${[["members", "멤버"], ["ops", "운영"], ["data", "데이터 · 앱"]].map(([k, t]) => `<a href="#" data-sec="${k}" class="${SEC === k ? "on" : ""}">${t}</a>`).join("")}</div>
  <div class="grid g2 set-grid" style="align-items:start">
    <div class="card set-sec fill ${SEC === "members" ? "on" : ""}"><div class="hd"><h2>멤버 (순번 순서)</h2><span class="sp"></span><span class="muted small">활성 ${activeMembers().length}명</span></div><div class="bd">
      ${ms.map((m, i) => `<div class="member-row ${m.active ? "" : "off"}">
        <span class="ord">${i + 1}</span><span class="nm" data-ren="${m.id}" title="눌러서 이름 수정"><span class="nm-t">${esc(m.name)}</span>${m.id === S.currentLeaderId ? '<span class="now-badge">오늘 반장</span>' : ""}</span>
        <button class="icon-btn" data-up="${i}" ${i ? "" : "disabled"} title="위로">▲</button><button class="icon-btn" data-down="${i}" ${i < ms.length - 1 ? "" : "disabled"} title="아래로">▼</button>
        <button class="icon-btn" data-ren="${m.id}" title="이름 수정">${ICON.edit}</button>
        <label class="switch" title="${m.active ? "활성" : "비활성"}"><input type="checkbox" data-act="${m.id}" ${m.active ? "checked" : ""}><i></i></label>
        <button class="icon-btn" data-mdel="${m.id}" title="삭제">${ICON.del}</button></div>`).join("") || '<div class="empty">멤버를 추가해 주세요.</div>'}
      <div style="display:flex;gap:8px;margin-top:14px"><input type="text" id="new-m" placeholder="새 멤버 이름" style="flex:1"><button class="btn pri" id="add-m">추가</button></div>
      <p class="hint" style="margin-bottom:0">기록이 있는 멤버는 삭제할 수 없고 비활성으로 바꿉니다. 비활성 멤버는 순번과 기본 참석자에서 빠집니다.</p>
    </div></div>
    <div class="set-col">
      <div class="card mb set-sec ${SEC === "ops" ? "on" : ""}"><div class="hd"><h2>운영 설정</h2></div><div class="bd">
        <div class="form" style="grid-template-columns:130px 1fr">
          <label>구내식당 1인 단가</label><div class="amount"><input type="text" inputmode="numeric" id="s-price" value="${won(st.cafeteriaPrice)}">원</div>
          <label>일괄 입금 기본액</label><div class="amount"><input type="text" inputmode="numeric" id="s-bulk" value="${won(st.bulkAmount)}">원</div>
          <label style="align-self:start;padding-top:8px">손님 몫 처리</label><div>${Object.entries(POLICY).map(([k, v]) => `<label style="display:flex;gap:8px;align-items:center;padding:5px 0;cursor:pointer"><input type="radio" name="gp" value="${k}" ${st.guestPolicy === k ? "checked" : ""}>${v}</label>`).join("")}
            <div class="hint">바꾸면 지난 기록을 포함해 정산 전체가 다시 계산됩니다.</div></div>
        </div>
        <div style="text-align:right;margin-top:14px"><button class="btn pri" id="s-save">설정 저장</button></div>
      </div></div>
      <div class="card mb set-sec ${SEC === "data" ? "on" : ""}"><div class="hd"><h2>데이터 관리</h2></div><div class="bd" style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn" href="/api/backup">백업 파일 받기 (JSON)</a>
        <button class="btn" id="restore">백업에서 복원</button><input type="file" id="restore-file" accept=".json,application/json" hidden>
        <span class="sp" style="flex:1"></span><button class="btn danger" id="reset">전체 초기화</button>
        <p class="hint" style="margin:6px 0 0;width:100%;line-height:1.6">데이터는 <b>이 기기에만</b> 저장됩니다. 휴대폰을 바꾸거나 앱·사이트 데이터를 지우면 사라지니 <b>백업 파일을 정기적으로 받아</b> 카톡이나 메일로 보관해 두세요. 새 기기에서는 "백업에서 복원"으로 옮깁니다.</p>
      </div></div>
      <div class="card mb set-sec ${SEC === "data" ? "on" : ""}"><div class="hd"><h2>앱</h2></div><div class="bd" style="display:flex;gap:8px;flex-wrap:wrap">
        <label class="set-row"><div><b>웹 맛집 검색</b><div class="hint">켜면 맛집 화면과 홈에서 네이버 지도·카카오맵·구글 지도로 바로 검색할 수 있어요. 검색할 때만 휴대폰 데이터를 써요(한 번에 수 MB). 끄면 인터넷을 전혀 쓰지 않아요.</div></div>
          <span class="switch"><input type="checkbox" id="web-on" ${localStorage.getItem("bb.web") !== "0" ? "checked" : ""}><i></i></span></label>
        <div class="ver-row"><span>앱 버전 <b>${esc(window.APP_VERSION || "-")}</b><span class="hint"> · 앱을 열 때 자동으로 업데이트돼요<br>화면 ${innerWidth}×${innerHeight} · 기기 ${screen.width}×${screen.height}${navigator.standalone ? " · 홈 화면 앱" : ""}</span></span><button class="btn sm" id="chk-upd">업데이트 확인</button></div>
        <button class="btn" id="install-help">휴대폰에 앱 설치</button>
      </div></div>
    </div>
  </div>
  <details class="card log-card set-sec ${SEC === "data" ? "on" : ""}"><summary class="hd"><h2>변경 이력</h2><span class="sp"></span><span class="muted small">최근 200건 ›</span></summary><div class="bd"><div class="log" id="log">불러오는 중…</div></div></details>`;

  $$("[data-sec]", el).forEach((a) => (a.onclick = (e) => { e.preventDefault(); UI.setSec = a.dataset.sec; render(); }));
  const reorder = async (i, j) => {
    const ids = ms.map((m) => m.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await api("POST", "members/reorder", { ids });
  };
  $$("[data-up]", el).forEach((b) => (b.onclick = () => reorder(Number(b.dataset.up), Number(b.dataset.up) - 1)));
  $$("[data-down]", el).forEach((b) => (b.onclick = () => reorder(Number(b.dataset.down), Number(b.dataset.down) + 1)));
  $$("[data-act]", el).forEach((c) => (c.onchange = async () => {
    const m = S.mById[c.dataset.act];
    try { await api("PUT", `members/${m.id}`, { name: m.name, active: c.checked, version: m.version }); toast(`${m.name}: ${c.checked ? "활성" : "비활성"}`); } catch (e) { render(); }
  }));
  $$("[data-ren]", el).forEach((b) => (b.onclick = () => {
    const m = S.mById[b.dataset.ren];
    const md = modal({ title: "이름 수정", size: "sm", body: `<input type="text" id="rn" value="${esc(m.name)}" style="width:100%">`,
      foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">저장</button>` });
    const go = async () => { await api("PUT", `members/${m.id}`, { name: $("#rn", md).value, active: m.active, version: m.version }); closeModal(); };
    $("#ok", md).onclick = go; $("#rn", md).onkeydown = (e) => e.key === "Enter" && go();
  }));
  $$("[data-mdel]", el).forEach((b) => (b.onclick = async () => {
    const m = S.mById[b.dataset.mdel];
    if (!(await confirmBox(`${esc(m.name)} 멤버를 삭제할까요?`, "삭제"))) return;
    await api("DELETE", `members/${m.id}`); toast("삭제했습니다.");
  }));
  const addM = async () => { const v = $("#new-m").value.trim(); if (!v) return; await api("POST", "members", { name: v }); toast(`${v} 추가`); $("#new-m") && $("#new-m").focus(); };
  $("#add-m").onclick = addM;
  $("#new-m").onkeydown = (e) => e.key === "Enter" && addM();
  $$("#s-price,#s-bulk", el).forEach((i) => (i.oninput = () => { const v = Number(i.value.replace(/[^\d]/g, "")); i.value = v ? won(v) : ""; }));
  $("#s-save").onclick = async () => {
    await api("PUT", "settings", { cafeteriaPrice: Number($("#s-price").value.replace(/[^\d]/g, "")) || 0,
      bulkAmount: Number($("#s-bulk").value.replace(/[^\d]/g, "")) || 0, guestPolicy: $("input[name=gp]:checked").value });
    toast("설정을 저장했습니다.");
  };
  $("#restore").onclick = () => $("#restore-file").click();
  $("#restore-file").onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch (err) { return toast("JSON 파일을 읽을 수 없습니다.", true); }
    if (data.app !== "babbanjang") return toast("밥반장 백업 파일이 아닙니다.", true);
    if (!(await confirmBox(`<b>${esc(file.name)}</b><br>백업 시각 ${esc(data.exportedAt)}<br>멤버 ${data.members.length}명 · 식사 ${data.meals.length}건 · 공동비 ${data.txns.length}건<br><br>현재 데이터를 모두 지우고 이 백업으로 바꿉니다. 계속할까요?`, "복원"))) return;
    await api("POST", "restore", data); toast("복원했습니다.");
  };
  $("#reset").onclick = async () => {
    // 입력 없이 두 번 확인 (아이폰 한글 키보드·키보드 가림 문제 방지)
    if (!(await confirmBox(`<b>멤버, 식사 기록, 공동비, 평점, 설정</b>이 모두 삭제됩니다.<br>되돌릴 수 없으니 필요하면 먼저 <b>백업 파일 받기</b>를 해 두세요.`, "계속"))) return;
    if (!(await confirmBox(`정말 <b>모든 데이터를 삭제</b>할까요?`, "모두 삭제"))) return;
    await api("POST", "reset", { confirm: "초기화" });
    localStorage.removeItem("bb.onboarded");
    UI.setSec = "members";
    toast("초기화했습니다.");
    location.hash = "#/today";
  };
  if (window.bindAccount) bindAccount(el);
  $("#chk-upd").onclick = () => window.checkUpdate && window.checkUpdate(true);
  $("#web-on").onchange = (e) => { localStorage.setItem("bb.web", e.target.checked ? "1" : "0"); toast(e.target.checked ? "웹 맛집 검색을 켰어요." : "웹 맛집 검색을 껐어요. 이제 인터넷을 쓰지 않아요."); };
  const logs = await (await fetch("/api/logs")).json();
  if (!$("#log")) return;
  $("#log").innerHTML = logs.map((l) => `<div><span class="muted">${esc(l.ts.replace("T", " "))}</span><b>${esc(l.action)}</b><span>${esc(l.detail)}</span></div>`).join("") || '<span class="muted">이력이 없습니다.</span>';
}

const VIEWS = { today: viewToday, meals: (el) => { UI._mn = UI.month; viewMeals(el); }, fund: viewFund, settle: viewSettle, stats: viewStats, food: (el) => viewFood(el), settings: viewSettings };

async function boot() {
  try {
    const st = await (await fetch("/api/auth/status")).json();
    if (!st.loggedIn) return showLogin(st.configured ? "" : "서버에 팀 코드가 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.");
  } catch (e) { /* 오프라인: 저장된 데이터로 */ }
  try {
    await load();
  } catch (e) {
    $("#view").innerHTML = `<div class="card bd" style="padding:30px"><h2 style="margin-top:0">서버에 연결할 수 없습니다</h2>
      <p class="muted">앱을 다시 열어 주세요. 계속되면 브라우저 저장 공간을 확인해 주세요.</p><button class="btn pri" onclick="location.reload()">다시 시도</button></div>`;
  }
  if (new URLSearchParams(location.search).get("action") === "record" && S && S.currentLeaderId && !S.offline) mealForm();
}
boot();

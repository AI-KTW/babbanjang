/* 밥반장 2차: 구내식당 식단표, 맛집 추천, 맛집 데이터, 지도 */
"use strict";

let F = null; // /api/food 결과
const FUI = { tab: "rec", filter: "all", sort: "score", q: "", sel: null, dq: "", checked: new Set(), pinMode: null, gu: "", limit: 60, here: null };
const SRC = {
  gov: '<span class="bdg gov">공무원</span>',
  yt: '<span class="bdg yt">유튜브</span>',
  cert: (k) => `<span class="bdg cert ${k === "모범음식점" ? "c-model" : k === "착한가격업소" ? "c-good" : "c-safe"}">${esc({ 모범음식점: "모범", 착한가격업소: "착한가격", 안심식당: "안심" }[k] || k)}</span>`,
};
const stars = (n) => (n == null ? '<span class="muted">-</span>' : `<span class="stars">${"★".repeat(Math.round(n))}<i>${"★".repeat(5 - Math.round(n))}</i></span>`);
const fileB64 = (file) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(",")[1] || "");
  r.onerror = rej;
  r.readAsDataURL(file);
});

async function loadFood() {
  const res = await fetch("/api/food");
  F = await res.json();
  F.byId = Object.fromEntries(F.items.map((r) => [r.id, r]));
  return F;
}
const badges = (r) => [r.govVisits ? SRC.gov : "", r.ytVideos ? SRC.yt : "", ...r.certs.map(SRC.cert)].join(" ");
const walkTxt = (r) => (r.walk ? `도보 ${r.walk}분` : '<span class="muted">거리 미입력</span>');

// ───────────── 홈: 구내식당 메뉴 + 추천 ─────────────
function backupNotice() {
  if (!S.local || !(S.meals.length + S.txns.length)) return "";
  const last = localStorage.getItem("bb.lastBackup");
  const days = last ? Math.floor((Date.now() - new Date(last)) / 86400000) : null;
  if (days !== null && days < 14) return "";
  return `<div class="banner show backup-nag">${days === null ? "아직 백업한 적이 없어요." : `마지막 백업이 ${days}일 전이에요.`} 휴대폰을 잃어버리면 데이터도 사라지니 백업해 두세요.
    <a class="btn sm" href="/api/backup">백업 받기</a></div>`;
}

async function renderHomeExtras(el) {
  el.innerHTML = backupNotice() + `<div class="grid g2 mb" id="home-grid">
    <div class="card"><div class="hd"><h2>오늘 뭐 먹지?</h2><span class="sp"></span><a class="link" href="#/food">맛집 ›</a></div>
      <div class="bd" id="home-search"><div class="muted">불러오는 중…</div></div></div>
    <div class="card"><div class="hd"><h2>추천 맛집</h2><span class="sp"></span><a class="link" href="#/food">전체 ›</a></div>
      <div id="home-rec"></div></div>
  </div>`;
  await loadFood();
  const hs = $("#home-search");
  if (!hs) return;
  if (webOn()) { hs.innerHTML = searchChipsHtml(6); bindSearchChips(hs); }
  else { const c = hs.closest(".card"); c.parentElement.classList.remove("g2"); c.remove(); }
  const box = $("#home-rec");
  const pool = F.items.filter((r) => !r.hidden && (r.govVisits || r.certs.length || r.ytVideos || r.ratingCount) && r.parts.recent === 0);
  const top = pool.sort((a, b) => b.score - a.score || daySeed(a.id) - daySeed(b.id)).slice(0, 3);
  box.innerHTML = top.map((r, i) => `<div class="rec-mini">
      <span class="rank">${i + 1}</span><div class="nm"><b>${esc(r.name)}</b> ${badges(r)}<div class="muted small">${[r.gu, r.menu && esc(r.menu.slice(0, 20)), r.lastVisit ? `마지막 방문 ${fmtDate(r.lastVisit)}` : ""].filter(Boolean).join(" · ")}</div></div>
      <span class="score">${r.score}</span><button class="btn sm" data-go="${r.id}"><span class="only-desk">여기로 </span>가기</button></div>`).join("");
  if (!top.length) { const c = box.closest(".card"); c.parentElement.classList.remove("g2"); c.remove(); }
  const g = $("#home-grid"); if (g && !g.children.length) g.remove();
  $$("[data-go]", box).forEach((b) => (b.onclick = () => goHere(F.byId[b.dataset.go])));
}

// ───────────── 웹 맛집 검색 (네이버 지도 · 카카오맵 · 구글 지도) ─────────────
const ENGINES = {
  naver: ["네이버 지도", (q) => `https://map.naver.com/p/search/${encodeURIComponent(q)}`],
  kakao: ["카카오맵", (q) => `https://map.kakao.com/?q=${encodeURIComponent(q)}`],
  google: ["구글 지도", (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}`],
};
const reviewUrl = (q) => `https://search.naver.com/search.naver?where=blog&query=${encodeURIComponent(q)}`;
const webOn = () => localStorage.getItem("bb.web") !== "0"; // 기본은 켜짐, 설정에서 끌 수 있음
const engine = () => (ENGINES[localStorage.getItem("bb.engine")] ? localStorage.getItem("bb.engine") : "naver");
const area = () => (F && F.area) || "부산";
function openSearch(q, eng) {
  window.open(ENGINES[eng || engine()][1](q), "_blank", "noopener");
}

const BASIC_MENUS = ["국밥", "칼국수", "돈까스", "백반", "쌀국수", "초밥", "짬뽕", "제육볶음", "샐러드", "부대찌개", "김치찌개", "비빔밥", "우동", "수제버거", "마라탕"];
const SEASON = { 6: ["냉면", "콩국수", "물회"], 7: ["냉면", "콩국수", "삼계탕"], 8: ["냉면", "콩국수", "삼계탕"],
  11: ["순대국", "칼국수", "샤브샤브"], 12: ["순대국", "샤브샤브", "곰탕"], 1: ["곰탕", "갈비탕", "샤브샤브"], 2: ["곰탕", "만둣국", "갈비탕"] };
const menuWords = (txt) => String(txt || "").split(/[,·/|]+/).map((w) => w.trim()).filter((w) => w && w.length <= 10);

/** 내 기록으로 검색어 만들기: 좋아한 메뉴, 오랜만인 메뉴, 제철·새 메뉴 (최근 2주에 먹은 메뉴는 뺌) */
function searchSuggestions() {
  const today = new Date(S.today + "T00:00:00");
  const days = (d) => (d ? (today - new Date(d + "T00:00:00")) / 86400000 : 1e9);
  const recentDays = (F && F.weights.recentDays) || 14;
  const items = (F && F.items) || [];
  const recent = new Set();
  items.filter((r) => days(r.lastVisit) < recentDays).forEach((r) => menuWords(r.menu).forEach((w) => recent.add(w)));
  const seen = new Set(), out = [];
  const add = (q, why) => { if (!q || seen.has(q) || recent.has(q)) return; seen.add(q); out.push({ q, why }); };
  items.filter((r) => r.ratingAvg >= 4).sort((a, b) => b.ratingAvg - a.ratingAvg).forEach((r) => menuWords(r.menu).forEach((w) => add(w, "팀이 좋아한 메뉴")));
  items.filter((r) => r.teamVisits && days(r.lastVisit) >= 30).sort((a, b) => b.teamVisits - a.teamVisits).forEach((r) => menuWords(r.menu).forEach((w) => add(w, "오랜만에")));
  (SEASON[today.getMonth() + 1] || []).forEach((w) => add(w, "제철"));
  const eaten = new Set(items.filter((r) => r.teamVisits).flatMap((r) => menuWords(r.menu)));
  BASIC_MENUS.filter((w) => !eaten.has(w)).forEach((w) => add(w, "새로운 메뉴"));
  BASIC_MENUS.forEach((w) => add(w, "인기 메뉴"));
  return out;
}

function searchChipsHtml(limit) {
  const sug = searchSuggestions().slice(0, limit);
  const ar = area();
  return `<div class="ws-area">${ar === "부산" ? '<b>부산</b> 전체에서 · <span class="muted">동네를 정하면 더 정확해요</span>' : `<b>${esc(ar)}</b> 근처`} <a href="#" class="link" data-area>${ar === "부산" ? "동네 정하기" : "변경"}</a></div>
    <div class="ws-chips">${sug.map((x) => `<button class="ws-chip" data-q="${esc(x.q)}" title="${esc(x.why)}"><span>${esc(x.q)}</span><i>${esc(x.why)}</i></button>`).join("")}</div>
    <div class="hint" style="margin-top:8px">누르면 ${ENGINES[engine()][0]}에서 "${esc(ar ? ar + " " : "")}메뉴 맛집"을 찾아요.</div>`;
}

function bindSearchChips(root) {
  $$("[data-q]", root).forEach((b) => (b.onclick = () => openSearch(`${area()} ${b.dataset.q} 맛집`.trim())));
  $$("[data-area]", root).forEach((a) => (a.onclick = (e) => { e.preventDefault(); areaDialog(); }));
}

function areaDialog() {
  const m = modal({ title: "검색 지역", size: "sm",
    body: `<p class="muted" style="margin-top:0">사무실 근처 동네나 역 이름을 적어 주세요. 맛집 검색어 앞에 붙어요.</p>
      <input type="text" id="ar-v" value="${esc(area())}" placeholder="예: 광화문, 종로3가역, 여의도동" style="width:100%" maxlength="40">`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">저장</button>` });
  const go = async () => { await api("PUT", "food/settings", { area: $("#ar-v", m).value }); closeModal(); await loadFood(); render(); toast("지역을 저장했어요."); };
  $("#ok", m).onclick = go;
  $("#ar-v", m).onkeydown = (e) => e.key === "Enter" && go();
}

function webSearchCard() {
  const eng = engine();
  return `<div class="card mb ws-card"><div class="hd"><h2>웹에서 맛집 찾기</h2></div><div class="bd">
    <form class="ws-form" id="ws-form"><input type="search" id="ws-q" placeholder="메뉴나 식당 이름 (예: 국밥, 을지로 칼국수)" enterkeyhint="search">
      <button class="btn pri" type="submit">검색</button></form>
    <div class="seg ws-eng" id="ws-eng">${Object.entries(ENGINES).map(([k, [t]]) => `<button type="button" data-v="${k}" class="${k === eng ? "on" : ""}">${t}</button>`).join("")}</div>
    <div class="ws-sub">${searchChipsHtml(10)}</div>
    <div class="hint ws-foot">마음에 드는 곳을 찾았으면 <a href="#" class="link" id="ws-add">＋ 식당 등록</a>해 두세요. 평점과 방문 기록이 쌓여 추천이 정확해져요.</div>
  </div></div>`;
}

function bindWebSearch(el) {
  $("#ws-form", el).onsubmit = (e) => {
    e.preventDefault();
    const q = $("#ws-q", el).value.trim();
    if (!q) return openSearch(`${area()} 맛집`.trim());
    const isName = F.items.some((r) => r.name === q);
    openSearch(`${area()} ${q}${isName || /맛집|식당/.test(q) ? "" : " 맛집"}`.trim());
  };
  $$("#ws-eng button", el).forEach((b) => (b.onclick = () => { localStorage.setItem("bb.engine", b.dataset.v); render(); }));
  bindSearchChips($(".ws-sub", el));
  $("#ws-add", el).onclick = (e) => { e.preventDefault(); restaurantForm(null); };
}

function goHere(r) {
  if (!S.currentLeaderId) return toast("활성 멤버가 없습니다.", true);
  mealForm(null, { type: "outside", place: r.name });
}

// ───────────── 맛집 화면 ─────────────
async function viewFood(el) {
  if (!F || !el.querySelector(".food-tabs")) el.innerHTML = '<div class="empty">불러오는 중…</div>';
  await loadFood();
  if (page() !== "food") return;
  el.innerHTML = `<div class="subtabs food-tabs" id="ftab-wrap"><div class="seg" id="ftab">
      <button data-v="rec">추천</button><button data-v="manage">관리</button></div></div>
    <div id="fbody"></div>`;
  $$("#ftab button", el).forEach((b) => { b.classList.toggle("on", b.dataset.v === FUI.tab); b.onclick = () => { FUI.tab = b.dataset.v; render(); }; });
  if (FUI.tab !== "manage") FUI.tab = "rec";
  if (FUI.tab === "rec") return foodRec($("#fbody", el));
  $("#fbody", el).innerHTML = '<div id="fb-data"></div><h3 class="sec-title">지도 · 추천 점수</h3><div id="fb-map"></div>';
  foodData($("#fb-data"));
  foodMapSettings($("#fb-map"));
}

const kmBetween = (a, b) => {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
// 오늘 날짜로 섞기: 점수가 같은 곳끼리는 매일 순서가 바뀌어 다양한 곳이 추천됩니다.
const daySeed = (id) => { let h = 2166136261; for (const c of S.today + ":" + id) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const distTxt = (r) => (r.km != null ? (r.km < 1 ? `${Math.round(r.km * 1000)}m` : `${r.km.toFixed(1)}km`) : "");

function filtered() {
  const today = new Date(S.today + "T00:00:00");
  let list = F.items.filter((r) => !r.hidden);
  const f = FUI.filter;
  if (f === "model") list = list.filter((r) => r.certs.includes("모범음식점"));
  if (f === "good") list = list.filter((r) => r.certs.includes("착한가격업소"));
  if (f === "safe") list = list.filter((r) => r.certs.includes("안심식당"));
  if (f === "mine") list = list.filter((r) => r.teamVisits || r.ratingCount || r.origin !== "공공데이터");
  if (f === "new") list = list.filter((r) => !r.teamVisits);
  if (FUI.gu) list = list.filter((r) => r.gu === FUI.gu);
  if (FUI.sort === "near" && FUI.here) {
    list.forEach((r) => (r.km = r.lat != null ? kmBetween(FUI.here, r) : null));
    list = list.filter((r) => r.km != null).sort((a, b) => a.km - b.km);
    return list;
  }
  if (FUI.q) { const q = FUI.q.toLowerCase(); list = list.filter((r) => (r.name + r.menu + r.address).toLowerCase().includes(q)); }
  if (FUI.sort === "walk") list.sort((a, b) => (a.walk ?? 1e9) - (b.walk ?? 1e9) || b.score - a.score);
  else list.sort((a, b) => b.score - a.score || daySeed(a.id) - daySeed(b.id));
  void today;
  return list;
}

function mapBox(list, { selId, interactive } = {}) {
  if (!F.map.hasImage) return "";
  const pins = list.filter((r) => r.pos).slice(0, 60);
  return `<div class="map ${interactive ? "picking" : ""}" id="map"><img src="${F.map.url}" alt="지도" draggable="false">
    ${F.office.pos ? `<span class="pin office" style="left:${F.office.pos[0] * 100}%;top:${F.office.pos[1] * 100}%" title="사무실">사무실</span>` : ""}
    ${pins.map((r, i) => `<span class="pin ${r.id === selId ? "on" : ""}" data-pin="${r.id}" style="left:${r.pos[0] * 100}%;top:${r.pos[1] * 100}%" title="${esc(r.name)}">${i < 9 ? i + 1 : ""}</span>`).join("")}
  </div>`;
}

const isMobile = () => window.matchMedia("(max-width:820px)").matches;

function detailSheet(id) {
  const r = F.byId[id];
  if (!r) return;
  const m = modal({ title: esc(r.name), size: "sheet", body: detailCard(r) });
  m.querySelector(".modal .mb > .card").classList.add("bare");
  bindDetail(r);
}

function locate() {
  if (!navigator.geolocation) { toast("이 기기는 위치를 확인할 수 없어요.", true); FUI.sort = "score"; return; }
  navigator.geolocation.getCurrentPosition(
    (p) => { FUI.here = { lat: p.coords.latitude, lng: p.coords.longitude }; if (page() === "food") render(); },
    () => { toast("위치 권한이 없어 추천순으로 보여드려요.", true); FUI.sort = "score"; if (page() === "food") render(); },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

function foodRec(el) {
  const list = filtered();
  const mobile = isMobile();
  if (FUI.sel == null || !F.byId[FUI.sel]) FUI.sel = list[0]?.id ?? null;
  const sel = F.byId[FUI.sel];
  const FL = [["all", "전체"], ["mine", "우리 팀"], ["model", "모범"], ["good", "착한가격"], ["safe", "안심"], ["new", "안 가본 곳"]];
  const guCount = {}; F.items.forEach((r) => { if (r.gu) guCount[r.gu] = (guCount[r.gu] || 0) + 1; });
  el.innerHTML = (webOn() ? webSearchCard() : `<div class="card bd mb web-off muted small">웹 맛집 검색이 꺼져 있어요. <a class="link" href="#/settings">설정</a>에서 켜면 네이버 지도·카카오맵으로 바로 찾을 수 있어요.</div>`) + `
  <h3 class="sec-title">내 맛집 목록</h3>
  <div class="toolbar">
    <div class="seg" id="ff">${FL.map(([k, t]) => `<button data-v="${k}" class="${FUI.filter === k ? "on" : ""}">${t}</button>`).join("")}</div>
    <select id="fgu"><option value="">부산 전체</option>${BB.GU_LIST.filter((g) => guCount[g]).map((g) => `<option value="${g}" ${FUI.gu === g ? "selected" : ""}>${g} (${guCount[g]})</option>`).join("")}</select>
    <div class="seg" id="fs"><button data-v="score" class="${FUI.sort === "score" ? "on" : ""}">추천순</button><button data-v="near" class="${FUI.sort === "near" ? "on" : ""}">내 주변</button></div>
    <input type="text" id="fq" placeholder="식당·메뉴·동네 검색" value="${esc(FUI.q)}" style="width:220px">
    <span class="sp"></span><span class="muted small">${list.length}곳</span>
  </div>
  ${FUI.sort === "near" ? `<div class="hint near-hint">${FUI.here ? "현재 위치에서 가까운 순이에요. 위치 정보가 있는 모범음식점 위주로 나와요." : "위치를 확인하는 중이에요…"}</div>` : ""}

  ${F.items.length ? `<div class="grid food-grid">
    <div class="card"><div class="rec-list">${list.slice(0, FUI.limit).map((r, i) => `
      <div class="rec-item ${r.id === FUI.sel ? "on" : ""}" data-sel="${r.id}">
        <span class="rank">${i + 1}</span>
        <div class="nm"><div><b>${esc(r.name)}</b> ${badges(r)}</div>
          <div class="muted small">${[distTxt(r) && `<b class="dist">${distTxt(r)}</b>`, r.gu, r.menu && esc(r.menu.slice(0, 24)), r.teamVisits ? `우리 팀 ${r.teamVisits}회` : ""].filter(Boolean).join(" · ")}</div></div>
        <div class="right"><div class="score">${r.score}</div>${r.ratingCount ? `<div class="small">${stars(r.ratingAvg)}</div>` : ""}</div>
      </div>`).join("") || '<div class="empty">조건에 맞는 식당이 없습니다.</div>'}
      ${list.length > FUI.limit ? `<button class="more-btn" id="more-list">${list.length - FUI.limit}곳 더 보기</button>` : ""}</div></div>
    <div class="food-side">
      ${mapBox(list, { selId: FUI.sel })}
      ${mobile ? "" : `<div id="detail">${sel ? detailCard(sel) : ""}</div>`}
    </div></div>`
    : `<div class="card empty" style="padding:36px">아직 등록한 맛집이 없어요.<br>위에서 검색해 보고 마음에 드는 곳을 등록하거나, 외식을 기록하면 자동으로 쌓여요.</div>`}`;
  if (webOn()) bindWebSearch(el);
  $$("#ff button", el).forEach((b) => (b.onclick = () => { FUI.filter = b.dataset.v; FUI.sel = null; FUI.limit = 60; render(); }));
  $$("#fs button", el).forEach((b) => (b.onclick = () => {
    FUI.sort = b.dataset.v; FUI.limit = 60;
    if (FUI.sort === "near") locate();
    render();
  }));
  $("#fgu", el).onchange = (e) => { FUI.gu = e.target.value; FUI.sel = null; FUI.limit = 60; render(); };
  const mb = $("#more-list", el); if (mb) mb.onclick = () => { FUI.limit += 100; render(); };
  const fq = $("#fq", el);
  fq.oninput = () => { FUI.q = fq.value; clearTimeout(fq._t); fq._t = setTimeout(() => { render(); const n = $("#fq"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $$("[data-sel]", el).forEach((d) => (d.onclick = () => { FUI.sel = Number(d.dataset.sel); if (mobile) return detailSheet(FUI.sel); render(); }));
  $$("[data-pin]", el).forEach((d) => (d.onclick = () => { FUI.sel = Number(d.dataset.pin); if (mobile) return detailSheet(FUI.sel); render(); const it = $(`[data-sel="${FUI.sel}"]`); it && it.scrollIntoView({ block: "nearest" }); }));
  const gd = $("#go-data", el); if (gd) gd.onclick = () => { FUI.tab = "manage"; render(); };
  const gm = $("#go-map", el); if (gm) gm.onclick = (e) => { e.preventDefault(); FUI.tab = "manage"; render(); };
  if (sel && !mobile) bindDetail(sel);
}

const placeQuery = (r) => {
  const addr = (r.address || "").split(/\s+/).filter((w) => /(구|동|로|길)$/.test(w)).slice(0, 2).join(" ");
  return `${r.name} ${addr || area()}`.trim();
};

function detailCard(r) {
  const me = S.members.find((m) => m.name === actor());
  const mine = me && r.ratings.find((x) => x.memberId === me.id);
  const P = { gov: "공무원 맛집", cert: "공식 인증", youtube: "유튜브", rating: "팀 평점", recent: `최근 ${F.weights.recentDays}일 내 방문` };
  return `<div class="card">
    <div class="hd"><div><h2 style="font-size:18px">${esc(r.name)}</h2><div style="margin-top:6px">${badges(r) || '<span class="bdg gray">출처 없음</span>'}</div></div><span class="sp"></span>
      <div class="score big">${r.score}<small>점</small></div></div>
    <div class="bd detail">
      <div class="kv"><span>대표 메뉴</span><b>${esc(r.menu) || "-"}</b></div>
      ${r.walk ? `<div class="kv"><span>거리</span><b>${walkTxt(r)}</b></div>` : ""}
      ${r.address ? `<div class="kv"><span>주소</span><span>${esc(r.address)}</span></div>` : ""}
      ${r.memo ? `<div class="kv"><span>메모</span><span>${esc(r.memo)}</span></div>` : ""}
      ${r.tel ? `<div class="kv"><span>전화</span><a class="link" href="tel:${esc(r.tel.replace(/[^\d]/g, ""))}">${esc(r.tel)}</a></div>` : ""}
      ${r.govVisits ? `<div class="box gov-box"><div class="t">공무원 방문 통계</div><div class="kv"><span>방문</span><b>${r.govVisits}회</b></div><div class="kv"><span>1인 평균</span><b>${r.govPerPerson ? won(r.govPerPerson) + "원" : "-"}</b></div><div class="kv"><span>최근 방문</span><b>${r.govLast || "-"}</b></div></div>` : ""}
      ${r.ytVideos ? `<div class="box yt-box"><div class="t">유튜브</div><div class="kv"><span>영상</span><b>${r.ytVideos}개</b></div>${r.ytMemo ? `<div class="small">${esc(r.ytMemo)}</div>` : ""}</div>` : ""}
      <div class="box"><div class="t">우리 팀</div>
        <div class="kv"><span>방문</span><b>${r.teamVisits ? `${r.teamVisits}회 · 마지막 ${fmtDate(r.lastVisit)}` : "아직 안 가봤어요"}</b></div>
        <div class="kv"><span>평점</span><b>${r.ratingCount ? `${stars(r.ratingAvg)} ${r.ratingAvg} (${r.ratingCount}명)` : "-"}</b></div>
        ${r.ratings.map((x) => `<div class="small rating-line"><b>${esc(nm(x.memberId))}</b> ${stars(x.score)} ${esc(x.comment)}</div>`).join("")}
        <div class="rate-form">
          <select id="rt-m">${activeMembers().map((m) => `<option value="${m.id}" ${me && me.id === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select>
          <span class="star-pick" id="rt-s">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" class="${mine && n <= mine.score ? "on" : ""}">★</button>`).join("")}</span>
          <input type="text" id="rt-c" placeholder="한 줄 평 (선택)" value="${esc(mine ? mine.comment : "")}">
          <button class="btn sm" id="rt-save">평점 남기기</button>
        </div></div>
      <details class="small"><summary class="muted">점수 계산 내역</summary>
        ${Object.entries(r.parts).filter(([, v]) => v !== 0).map(([k, v]) => `<div class="kv"><span>${P[k]}</span><span class="${v < 0 ? "minus" : ""}">${v > 0 ? "+" : ""}${v}</span></div>`).join("")}</details>
      ${webOn() ? `<div class="ws-links">${Object.entries(ENGINES).map(([k, [t, url]]) => `<a class="btn sm" target="_blank" rel="noopener" href="${esc(url(placeQuery(r)))}">${t}</a>`).join("")}<a class="btn sm" target="_blank" rel="noopener" href="${esc(reviewUrl(placeQuery(r)))}">블로그 리뷰</a></div>` : ""}
      <div class="actions" style="margin-top:14px"><button class="btn pri" id="d-go">오늘 여기로 가기</button><button class="btn" id="d-edit">정보 수정</button></div>
    </div></div>`;
}

function bindDetail(r) {
  let score = 0;
  const me = S.members.find((m) => m.name === actor());
  const mine = me && r.ratings.find((x) => x.memberId === me.id);
  if (mine) score = mine.score;
  const paint = () => $$("#rt-s button").forEach((b) => b.classList.toggle("on", Number(b.dataset.n) <= score));
  $$("#rt-s button").forEach((b) => (b.onclick = () => { score = Number(b.dataset.n) === score ? 0 : Number(b.dataset.n); paint(); }));
  $("#rt-m").onchange = () => {
    const x = r.ratings.find((y) => y.memberId === Number($("#rt-m").value));
    score = x ? x.score : 0; $("#rt-c").value = x ? x.comment : ""; paint();
  };
  $("#rt-save").onclick = async () => {
    await api("PUT", `food/rating/${r.id}`, { memberId: Number($("#rt-m").value), score, comment: $("#rt-c").value });
    toast(score ? "평점을 남겼습니다." : "평점을 지웠습니다.");
  };
  $("#d-go").onclick = () => goHere(r);
  $("#d-edit").onclick = () => restaurantForm(r);
}

// ───────────── 맛집 데이터 탭 ─────────────
function foodData(el) {
  const q = FUI.dq.toLowerCase();
  const list = F.items.filter((r) => !q || (r.name + r.address + r.menu).toLowerCase().includes(q));
  FUI.checked = new Set([...FUI.checked].filter((id) => F.byId[id]));
  const KIND = { gov: "공무원 맛집", cert: "공식 인증" };
  el.innerHTML = `
  <div class="grid g4 mb">
    <button class="card import-btn" id="im-gov"><span class="bdg gov">공무원</span><b>업무추진비 CSV 가져오기</b><span class="muted small">공공기관 업무추진비 공개 자료</span></button>
    <button class="card import-btn" id="im-cert"><span class="bdg cert">인증</span><b>인증 업소 CSV 가져오기</b><span class="muted small">모범음식점 · 안심식당 · 착한가격업소</span></button>
    <button class="card import-btn" id="im-yt"><span class="bdg yt">유튜브</span><b>유튜브 맛집 등록</b><span class="muted small">식당, 영상 수, 메모를 직접 입력</span></button>
    <button class="card import-btn" id="im-add"><span class="bdg gray">직접</span><b>식당 직접 등록</b><span class="muted small">이름, 메뉴, 거리 등</span></button>
  </div>
  ${F.imports.length ? `<div class="card mb"><div class="hd"><h2>가져온 파일</h2><span class="sp"></span><span class="muted small">파일을 지우면 그 파일에서 온 집계만 빠집니다.</span></div>
    <table class="tbl"><thead><tr><th>종류</th><th>파일</th><th>메모</th><th class="num">반영 건수</th><th class="num">식당</th><th>가져온 시각</th><th class="act"></th></tr></thead><tbody>
    ${F.imports.map((x) => `<tr><td>${x.kind === "gov" ? SRC.gov : SRC.cert(x.cert_kind)}</td><td>${esc(x.filename)}</td><td class="muted">${esc(x.label)}</td><td class="num">${won(x.rows)}</td><td class="num">${won(x.places)}곳</td><td class="muted">${esc(x.created_at.replace("T", " ").slice(0, 16))}</td>
      <td class="act"><button class="icon-btn" data-imdel="${x.id}" title="삭제">${ICON.del}</button></td></tr>`).join("")}</tbody></table></div>` : ""}
  <div class="card">
    <div class="hd"><h2>식당 목록</h2><span class="muted small">${F.items.length}곳</span><span class="sp"></span>
      <button class="btn sm" id="merge" ${FUI.checked.size === 2 ? "" : "disabled"}>선택한 2곳 합치기</button>
      <input type="text" id="dq" placeholder="검색" value="${esc(FUI.dq)}" style="width:200px;height:32px"></div>
    ${list.length ? `<table class="tbl"><thead><tr><th style="width:30px"></th><th>식당</th><th>출처</th><th>대표 메뉴</th><th class="num">거리</th><th>핀</th><th class="num">공무원</th><th class="num">팀 방문</th><th class="act"></th></tr></thead><tbody>
    ${list.slice(0, 300).map((r) => `<tr class="${r.hidden ? "inactive" : ""}"><td><input type="checkbox" data-chk="${r.id}" ${FUI.checked.has(r.id) ? "checked" : ""}></td>
      <td><b>${esc(r.name)}</b>${r.hidden ? ' <span class="muted small">(숨김)</span>' : ""}${r.aliases.length > 1 ? `<div class="muted small" title="이 이름들은 같은 식당으로 합쳐집니다">별칭 ${r.aliases.length}개</div>` : ""}</td>
      <td>${badges(r) || `<span class="bdg gray">${esc(r.origin || "-")}</span>`}</td><td class="memo">${esc(r.menu)}</td>
      <td class="num">${r.walk ? r.walk + "분" : "-"}</td><td>${r.pos ? "✓" : ""}</td>
      <td class="num">${r.govVisits || ""}</td><td class="num">${r.teamVisits || ""}</td>
      <td class="act"><button class="icon-btn" data-redit="${r.id}" title="수정">${ICON.edit}</button><button class="icon-btn" data-rdel="${r.id}" title="삭제">${ICON.del}</button></td></tr>`).join("")}
    </tbody></table>${list.length > 300 ? `<div class="empty">300곳까지만 보입니다. 검색으로 좁혀 주세요.</div>` : ""}` : '<div class="empty">식당이 없습니다.</div>'}
  </div>`;
  $("#im-gov").onclick = () => importWizard("gov");
  $("#im-cert").onclick = () => importWizard("cert");
  $("#im-yt").onclick = () => youtubeForm(null);
  $("#im-add").onclick = () => restaurantForm(null);
  $$("[data-imdel]", el).forEach((b) => (b.onclick = async () => {
    const x = F.imports.find((i) => i.id === Number(b.dataset.imdel));
    if (!(await confirmBox(`<b>${esc(x.filename)}</b>에서 가져온 집계(${x.places}곳)를 지울까요?<br><span class="muted small">다른 출처나 평점이 없는 식당은 목록에서도 빠집니다.</span>`, "삭제"))) return;
    await api("DELETE", `food/imports/${x.id}`); toast("삭제했습니다.");
  }));
  $$("[data-chk]", el).forEach((c) => (c.onchange = () => {
    const id = Number(c.dataset.chk);
    c.checked ? FUI.checked.add(id) : FUI.checked.delete(id);
    if (FUI.checked.size > 2) { FUI.checked.delete([...FUI.checked][0]); }
    render();
  }));
  $("#merge").onclick = mergeDialog;
  const dq = $("#dq", el);
  dq.oninput = () => { FUI.dq = dq.value; clearTimeout(dq._t); dq._t = setTimeout(() => { render(); const n = $("#dq"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $$("[data-redit]", el).forEach((b) => (b.onclick = () => restaurantForm(F.byId[b.dataset.redit])));
  $$("[data-rdel]", el).forEach((b) => (b.onclick = async () => {
    const r = F.byId[b.dataset.rdel];
    if (!(await confirmBox(`<b>${esc(r.name)}</b>을(를) 삭제할까요?<br><span class="muted small">공무원 집계, 인증, 유튜브, 평점 정보가 함께 지워집니다. 식사 기록은 그대로 남습니다. 잠시 빼 두려면 '숨김'을 쓰세요.</span>`, "삭제"))) return;
    await api("DELETE", `food/restaurants/${r.id}`); toast("삭제했습니다.");
  }));
}

function mergeDialog() {
  const [a, b] = [...FUI.checked].map((id) => F.byId[id]);
  const m = modal({ title: "식당 합치기", size: "sm",
    body: `<p style="margin-top:0">두 식당을 하나로 합칩니다. 남길 이름을 고르세요.</p>
      ${[a, b].map((r, i) => `<label class="pick-row"><input type="radio" name="keep" value="${r.id}" ${i === 0 ? "checked" : ""}><div><b>${esc(r.name)}</b> ${badges(r)}<div class="muted small">${esc(r.address || r.menu || r.origin)}</div></div></label>`).join("")}
      <p class="hint" style="margin-bottom:0">출처 집계, 평점, 별칭이 모두 합쳐지고, 다음 가져오기부터 두 이름 모두 이 식당으로 들어옵니다.</p>`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">합치기</button>` });
  $("#ok", m).onclick = async () => {
    const keep = Number($("input[name=keep]:checked", m).value);
    await api("POST", "food/merge", { targetId: keep, sourceId: keep === a.id ? b.id : a.id });
    FUI.checked.clear(); closeModal(); toast("합쳤습니다.");
  };
}

function importWizard(kind) {
  const isGov = kind === "gov";
  const FIELDS = isGov
    ? [["place", "식당 이름 (필수)"], ["amount", "금액"], ["people", "인원"], ["date", "날짜"], ["address", "주소"]]
    : [["place", "업소명 (필수)"], ["address", "주소"], ["menu", "대표 메뉴"], ["lat", "위도"], ["lng", "경도"]];
  let file = null, data = null, pv = null;
  const m = modal({ title: isGov ? "공무원 맛집 가져오기 (업무추진비 CSV)" : "인증 업소 가져오기",
    body: `<div class="form" style="grid-template-columns:110px 1fr">
      <label>CSV 파일</label><input type="file" id="iw-f" accept=".csv,.txt,text/csv">
      ${isGov ? "" : `<label>인증 종류</label><select id="iw-k">${F.certKinds.map((k) => `<option>${k}</option>`).join("")}</select>`}
      <label>주소 필터</label><div><input type="text" id="iw-kw" placeholder="예: 종로구, 세종대로 (쉼표로 여러 개)" style="width:100%">
        <div class="hint">주소나 이름에 이 단어가 들어간 곳만 가져옵니다. 전국 자료라면 꼭 넣어 주세요.</div></div>
      <label>메모</label><input type="text" id="iw-l" placeholder="예: 2026년 3분기 OO구청">
    </div>
    ${isGov ? `<div class="notice">개인정보 보호: <b>식당 이름·주소·금액·인원·날짜</b> 열만 읽어 식당별 합계로 저장합니다. 사용자 이름, 집행 목적 같은 다른 열은 저장하지 않습니다.</div>` : ""}
    <div id="iw-map"></div><div id="iw-sum"></div>`,
    foot: `<span class="hint">엑셀 파일은 'CSV(쉼표로 분리)'로 저장해 주세요. UTF-8, EUC-KR 모두 됩니다.</span><span class="sp"></span>
      <button class="btn" data-close>취소</button><button class="btn" id="iw-dry" disabled>미리 확인</button><button class="btn pri" id="iw-go" disabled>가져오기</button>` });
  m.querySelector(".modal").style.width = "820px";
  const mapping = () => Object.fromEntries(FIELDS.map(([k]) => [k, $(`#iw-c-${k}`, m)?.value ?? ""]));
  const body = (dry) => ({ kind, data, filename: file.name, mapping: mapping(), keywords: $("#iw-kw", m).value,
    certKind: isGov ? undefined : $("#iw-k", m).value, label: $("#iw-l", m).value, dryRun: dry });
  $("#iw-f", m).onchange = async (e) => {
    file = e.target.files[0]; if (!file) return;
    data = await fileB64(file);
    pv = await api("POST", "food/import/preview", { kind, data });
    $("#iw-map", m).innerHTML = `<div class="t" style="margin:16px 0 8px;font-weight:700">열 연결 <span class="muted small" style="font-weight:400">(전체 ${won(pv.total)}행 · 자동으로 추정했습니다)</span></div>
      <div class="map-fields">${FIELDS.map(([k, t]) => `<label>${t}<select id="iw-c-${k}"><option value="">(없음)</option>${pv.header.map((h, i) => `<option value="${i}" ${pv.mapping[k] === i ? "selected" : ""}>${esc(h)}</option>`).join("")}</select></label>`).join("")}</div>
      <div class="sample" id="iw-sample"></div>`;
    const drawSample = () => {
      const mp = mapping();
      $("#iw-sample", m).innerHTML = `<table class="tbl small"><thead><tr>${FIELDS.map(([, t]) => `<th>${t.replace(" (필수)", "")}</th>`).join("")}</tr></thead><tbody>
        ${pv.sample.slice(0, 4).map((r) => `<tr>${FIELDS.map(([k]) => `<td>${mp[k] === "" ? "" : esc(r[Number(mp[k])] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    };
    $$("#iw-map select", m).forEach((s) => (s.onchange = () => { drawSample(); $("#iw-go", m).disabled = true; }));
    drawSample();
    $("#iw-dry", m).disabled = false; $("#iw-go", m).disabled = true; $("#iw-sum", m).innerHTML = "";
  };
  $("#iw-kw", m).oninput = () => ($("#iw-go", m).disabled = true);
  $("#iw-dry", m).onclick = async () => {
    const s = await api("POST", "food/import", body(true));
    $("#iw-sum", m).innerHTML = `<div class="notice ok">${isGov ? `${won(s.rows)}행 중 <b>${won(s.used)}건</b>을` : `${won(s.rows)}행 중`} <b>식당 ${won(s.places)}곳</b>으로 가져옵니다. 그중 <b>${s.matched}곳</b>은 이미 목록에 있는 식당과 합쳐집니다.
      ${s.sample.length ? `<div class="muted small" style="margin-top:4px">예: ${s.sample.map(esc).join(", ")}</div>` : ""}</div>`;
    $("#iw-go", m).disabled = !s.places;
  };
  $("#iw-go", m).onclick = async () => {
    const s = await api("POST", "food/import", body(false));
    closeModal(); toast(`식당 ${s.places}곳을 가져왔습니다.`); FUI.tab = "manage"; render();
  };
}

function restaurantForm(r) {
  const edit = !!r;
  const d = r || { name: "", address: "", menu: "", memo: "", walkMin: null, lat: null, lng: null, mx: null, my: null, hidden: false };
  let pin = d.mx != null ? [d.mx, d.my] : null;
  const m = modal({ title: edit ? "식당 정보 수정" : "식당 직접 등록",
    body: `<div class="form" style="grid-template-columns:100px 1fr">
      <label>이름</label><input type="text" id="r-name" value="${esc(d.name)}">
      <label>대표 메뉴</label><input type="text" id="r-menu" value="${esc(d.menu)}" placeholder="예: 순대국, 수육">
      <label>주소</label><input type="text" id="r-addr" value="${esc(d.address)}">
      <label>도보 시간</label><div style="display:flex;align-items:center;gap:8px"><input type="number" id="r-walk" value="${d.walkMin ?? ""}" min="0" max="120" style="width:100px">분
        <span class="hint">비워 두면 좌표나 지도 핀으로 계산합니다${edit && r.walk && !d.walkMin ? ` (현재 계산값 ${r.walk}분)` : ""}.</span></div>
      <label>위도 / 경도</label><div style="display:flex;gap:8px"><input type="text" id="r-lat" value="${d.lat ?? ""}" placeholder="37.57" style="width:140px"><input type="text" id="r-lng" value="${d.lng ?? ""}" placeholder="126.98" style="width:140px"><span class="hint">선택</span></div>
      <label>메모</label><input type="text" id="r-memo" value="${esc(d.memo)}">
      <label>유튜브 방송</label><div><div style="display:flex;gap:8px;align-items:center"><input type="number" id="r-ytv" min="0" value="${(r && r.ytVideos) || ""}" placeholder="0" style="width:90px">개 영상
          <input type="text" id="r-ytm" value="${esc((r && r.ytMemo) || "")}" placeholder="채널·방송 이름" style="flex:1;min-width:0"></div>
        <div class="hint">실제로 유튜브·방송에 나온 식당만 적어 주세요. 비워 두면 유튜브 표시가 없어요.</div></div>
      <label>숨김</label><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="r-hid" ${d.hidden ? "checked" : ""}>추천 목록에서 빼기 (폐업, 이전 등)</label>
    </div>
    ${F.map.hasImage ? `<div style="margin-top:16px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b>지도 핀</b><span class="hint">지도를 눌러 위치를 찍으세요.</span><span class="sp" style="flex:1"></span><button class="btn sm" id="r-pin-clear">핀 지우기</button></div>
      <div class="map picking" id="r-map"><img src="${F.map.url}" draggable="false">
      ${F.office.pos ? `<span class="pin office" style="left:${F.office.pos[0] * 100}%;top:${F.office.pos[1] * 100}%">사무실</span>` : ""}<span class="pin on" id="r-pin"></span></div></div>` : ""}`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">${edit ? "저장" : "등록"}</button>` });
  m.querySelector(".modal").style.width = "720px";
  const drawPin = () => { const p = $("#r-pin", m); if (!p) return; p.style.display = pin ? "" : "none"; if (pin) { p.style.left = pin[0] * 100 + "%"; p.style.top = pin[1] * 100 + "%"; } };
  drawPin();
  const mp = $("#r-map", m);
  if (mp) {
    mp.onclick = (e) => { const b = $("img", mp).getBoundingClientRect(); pin = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; drawPin(); };
    $("#r-pin-clear", m).onclick = () => { pin = null; drawPin(); };
  }
  $("#ok", m).onclick = async () => {
    const body = { name: $("#r-name", m).value, menu: $("#r-menu", m).value, address: $("#r-addr", m).value, memo: $("#r-memo", m).value,
      walkMin: $("#r-walk", m).value, lat: $("#r-lat", m).value, lng: $("#r-lng", m).value,
      mx: pin ? pin[0] : null, my: pin ? pin[1] : null, hidden: $("#r-hid", m).checked };
    let id = edit ? r.id : null;
    if (edit) { body.version = r.version; await api("PUT", `food/restaurants/${r.id}`, body); }
    else { const res = await api("POST", "food/restaurants", body); FUI.sel = id = res.id; }
    const ytv = Number($("#r-ytv", m).value) || 0, ytm = $("#r-ytm", m).value.trim();
    if (ytv !== ((r && r.ytVideos) || 0) || ytm !== ((r && r.ytMemo) || "")) await api("PUT", `food/youtube/${id}`, { videos: ytv || (ytm ? 1 : 0), memo: ytm });
    closeModal(); toast("저장했습니다.");
  };
}

function youtubeForm(r) {
  const m = modal({ title: "유튜브 맛집", size: "sm",
    body: `<div class="form" style="grid-template-columns:70px 1fr">
      <label>식당</label>${r ? `<b>${esc(r.name)}</b>` : `<div><input type="text" id="y-name" list="y-dl" placeholder="식당 이름 (없으면 새로 등록)" style="width:100%"><datalist id="y-dl">${F.items.map((x) => `<option value="${esc(x.name)}">`).join("")}</datalist></div>`}
      <label>영상 수</label><input type="number" id="y-v" min="0" value="${r ? r.ytVideos || 1 : 1}" style="width:100px">
      <label>메모</label><input type="text" id="y-m" value="${esc(r ? r.ytMemo : "")}" placeholder="채널명, 추천 메뉴 등"></div>
      <p class="hint" style="margin-bottom:0">영상 수를 0으로 저장하면 유튜브 표시가 빠집니다.</p>`,
    foot: `<button class="btn" data-close>취소</button><button class="btn pri" id="ok">저장</button>` });
  $("#ok", m).onclick = async () => {
    let id = r && r.id;
    if (!id) {
      const name = $("#y-name", m).value.trim();
      if (!name) return toast("식당 이름을 입력해 주세요.", true);
      const hit = F.items.find((x) => x.name === name);
      id = hit ? hit.id : (await api("POST", "food/restaurants", { name })).id;
    }
    await api("PUT", `food/youtube/${id}`, { videos: Number($("#y-v", m).value), memo: $("#y-m", m).value });
    closeModal(); toast("저장했습니다.");
  };
}

// ───────────── 지도 · 점수 설정 탭 ─────────────
function foodMapSettings(el) {
  const w = F.weights, mp = F.map, o = F.office;
  const b = mp.bounds || {};
  const nopin = F.items.filter((r) => !r.hidden && !r.pos);
  el.innerHTML = `
  <div class="grid" style="grid-template-columns:1fr 380px;align-items:start">
    <div class="card"><div class="hd"><h2>사무실 주변 지도</h2><span class="sp"></span>
      <input type="file" id="mp-f" accept="image/png,image/jpeg,image/gif,image/webp" hidden>
      <button class="btn sm" id="mp-up">${mp.hasImage ? "이미지 바꾸기" : "지도 이미지 올리기"}</button>${mp.hasImage ? '<button class="btn sm danger" id="mp-del">삭제</button>' : ""}</div>
      <div class="bd">
      ${mp.hasImage ? `
        <div class="toolbar" style="margin-bottom:10px">
          <select id="pm"><option value="">핀 찍을 대상 선택…</option><option value="office" ${FUI.pinMode === "office" ? "selected" : ""}>🏢 사무실</option>
            <optgroup label="핀 없는 식당 (${nopin.length})">${nopin.slice(0, 300).map((r) => `<option value="${r.id}" ${String(FUI.pinMode) === String(r.id) ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</optgroup>
            <optgroup label="핀 있는 식당">${F.items.filter((r) => r.pos).map((r) => `<option value="${r.id}" ${String(FUI.pinMode) === String(r.id) ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</optgroup></select>
          <span class="hint">${FUI.pinMode ? "지도를 누르면 그 위치에 핀이 찍힙니다." : "대상을 고른 뒤 지도를 누르세요."}</span>
        </div>
        ${mapBox(F.items.filter((r) => !r.hidden), { selId: Number(FUI.pinMode), interactive: !!FUI.pinMode })}`
      : `<div class="empty" style="line-height:1.8">외부 지도 API를 쓸 수 없어 <b>사무실 주변 지도 이미지</b>를 올려 씁니다.<br>
          인터넷 PC에서 지도 화면을 캡처하거나 오픈스트리트맵(OSM)에서 이미지를 내려받아 반입해 주세요.<br>
          <span class="small">OSM 이미지를 쓰면 "© OpenStreetMap contributors" 표기를 지도에 남겨 주세요. 상용 지도 캡처는 각 서비스 약관을 확인해 주세요.</span><br>
          지도가 없어도 식당마다 도보 시간을 입력하면 거리순 정렬이 됩니다.</div>`}
      </div></div>
    <div>
      <div class="card mb"><div class="hd"><h2>거리 계산</h2></div><div class="bd">
        <div class="form" style="grid-template-columns:120px 1fr">
          <label>지도 가로 길이</label><div style="display:flex;align-items:center;gap:6px"><input type="number" id="mp-w" value="${mp.widthM ?? ""}" placeholder="예: 1200" style="width:110px">m</div>
          <label>사무실 위도</label><input type="text" id="of-lat" value="${o.lat ?? ""}" placeholder="선택">
          <label>사무실 경도</label><input type="text" id="of-lng" value="${o.lng ?? ""}" placeholder="선택">
        </div>
        <details style="margin-top:10px"><summary class="muted small">지도 이미지의 위경도 경계 (선택)</summary>
          <div class="hint" style="margin:6px 0">입력하면 인증 업소 자료의 위경도로 핀이 자동으로 찍힙니다.</div>
          <div class="form" style="grid-template-columns:60px 1fr">
            <label>북(위)</label><input type="text" id="bd-n" value="${b.north ?? ""}"><label>남(아래)</label><input type="text" id="bd-s" value="${b.south ?? ""}">
            <label>서(왼쪽)</label><input type="text" id="bd-w" value="${b.west ?? ""}"><label>동(오른쪽)</label><input type="text" id="bd-e" value="${b.east ?? ""}"></div></details>
        <div class="hint" style="margin-top:10px;line-height:1.6">도보 시간 우선순위: ① 식당에 직접 입력한 분 ② 위경도 직선거리 ③ 지도 핀 거리. 직선거리 × 1.3 ÷ 분당 67m로 계산합니다.</div>
        <div style="text-align:right;margin-top:12px"><button class="btn pri" id="mp-save">저장</button></div>
      </div></div>
      <div class="card"><div class="hd"><h2>추천 점수 가중치</h2></div><div class="bd">
        <div class="form" style="grid-template-columns:1fr 90px">
          <label><span class="bdg gov">공무원</span> 맛집 (방문 많을수록)</label><input type="number" id="w-gov" value="${w.gov}">
          <label><span class="bdg cert">인증</span> 1종 70%, 2종 이상 100%</label><input type="number" id="w-cert" value="${w.cert}">
          <label><span class="bdg yt">유튜브</span> 영상 5개면 만점</label><input type="number" id="w-youtube" value="${w.youtube}">
          <label>팀 평점 (5점 +, 1점 −)</label><input type="number" id="w-rating" value="${w.rating}">
          <label>최근 방문 감점</label><input type="number" id="w-recent" value="${w.recent}">
          <label>최근 기준 (일)</label><input type="number" id="w-recentDays" value="${w.recentDays}">
        </div>
        <div style="text-align:right;margin-top:12px"><button class="btn" id="w-reset">기본값</button> <button class="btn pri" id="w-save">저장</button></div>
      </div></div>
    </div>
  </div>`;
  $("#mp-up").onclick = () => $("#mp-f").click();
  $("#mp-f").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(url);
      await api("POST", "food/map", { data: await fileB64(f), mime: f.type, aspect: img.naturalHeight / img.naturalWidth });
      toast("지도 이미지를 올렸습니다.");
    };
    img.onerror = () => toast("이미지를 읽을 수 없습니다.", true);
    img.src = url;
  };
  const del = $("#mp-del"); if (del) del.onclick = async () => { if (await confirmBox("지도 이미지를 삭제할까요? 찍어 둔 핀 위치는 남아 있습니다.", "삭제")) await api("DELETE", "food/map"); };
  const pm = $("#pm");
  if (pm) {
    pm.onchange = () => { FUI.pinMode = pm.value || null; render(); };
    $$("[data-pin]", el).forEach((p) => (p.onclick = (e) => { e.stopPropagation(); FUI.pinMode = p.dataset.pin; render(); }));
    $("#map").onclick = async (e) => {
      if (!FUI.pinMode) return;
      const r = $("#map img").getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (FUI.pinMode === "office") await api("PUT", "food/settings", { office: { mx: x, my: y } });
      else await api("PUT", `food/pin/${FUI.pinMode}`, { mx: x, my: y });
      toast("핀을 찍었습니다.");
      if (FUI.pinMode !== "office") { const next = F.items.find((it) => !it.hidden && !it.pos && String(it.id) !== String(FUI.pinMode)); FUI.pinMode = next ? next.id : null; }
      render();
    };
  }
  const nOrNull = (v) => (String(v).trim() === "" ? null : Number(v));
  $("#mp-save").onclick = async () => {
    const bd = ["n", "s", "w", "e"].map((k) => nOrNull($("#bd-" + k).value));
    const bounds = bd.every((v) => v != null) ? { north: bd[0], south: bd[1], west: bd[2], east: bd[3] } : null;
    if (bd.some((v) => v != null) && !bounds) return toast("경계는 네 값을 모두 입력해 주세요.", true);
    await api("PUT", "food/settings", { map: { widthM: nOrNull($("#mp-w").value), bounds }, office: { lat: nOrNull($("#of-lat").value), lng: nOrNull($("#of-lng").value) } });
    toast("저장했습니다.");
  };
  $("#w-save").onclick = async () => {
    const weights = Object.fromEntries(["gov", "cert", "youtube", "rating", "recent", "recentDays"].map((k) => [k, Number($("#w-" + k).value) || 0]));
    await api("PUT", "food/settings", { weights }); toast("가중치를 저장했습니다.");
  };
  $("#w-reset").onclick = async () => { await api("PUT", "food/settings", { weights: { gov: 50, cert: 30, youtube: 20, rating: 20, recent: 30, recentDays: 14 } }); toast("기본값으로 되돌렸습니다."); };
}

/* 밥반장 로컬 백엔드: 서버(server.py, logic.py, places.py, food.py)가 하던 일을 기기 안에서 합니다.
   - 데이터는 하나의 객체(db)로 메모리에 두고, local.js가 IndexedDB에 저장합니다.
   - handle(method, path, query, body) → {status, body, ctype, filename}
   - 브라우저와 Node(테스트) 양쪽에서 동작합니다. */
(function (root) {
  "use strict";

  // ───────────── 공통 ─────────────
  class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const now = () => { const d = new Date(); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  const today = () => (root.__BB_TODAY__ || ymd(new Date()));
  const won = (n) => Math.round(n).toLocaleString("en-US");
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const isInt = (v) => /^-?\d+$/.test(String(v).trim());
  const toInt = (v, msg) => { if (v === null || v === undefined || !isInt(v)) throw new ApiError(400, msg || "입력값을 확인해 주세요."); return parseInt(v, 10); };
  const validDate = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const [y, m, d] = s.split("-").map(Number); const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d; };
  const pyRound = (x) => { const f = Math.floor(x); const diff = x - f; if (Math.abs(diff - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1; return Math.round(x); };
  const round1 = (x) => Math.round(x * 10) / 10;

  const DEFAULT_WEIGHTS = { gov: 50, cert: 30, youtube: 0, rating: 20, recent: 30, recentDays: 14 };
  const DEFAULT_SETTINGS = {
    cafeteriaPrice: 7000, nextLeaderId: null, guestPolicy: "leader", bulkAmount: 100000,
    foodWeights: DEFAULT_WEIGHTS, office: { lat: null, lng: null, mx: null, my: null },
    map: { mime: null, aspect: null, widthM: null, bounds: null },
  };
  const FOOD_TABLES = ["restaurants", "aliases", "imports", "gov_stats", "certs", "youtube", "ratings", "cafeteria_menu"];
  const CERT_KINDS = ["모범음식점", "안심식당", "착한가격업소"];
  const GU_LIST = ["중구", "서구", "동구", "영도구", "부산진구", "동래구", "남구", "북구", "해운대구", "사하구", "금정구", "강서구", "연제구", "수영구", "사상구", "기장군"];
  const guOf = (a) => { const s = ` ${a || ""} `; return [...GU_LIST].sort((x, y) => y.length - x.length).find((g) => s.includes(` ${g} `)) || ""; };
  const GUEST_POLICIES = ["leader", "payer", "split"];

  function emptyDb() {
    const db = { members: [], meals: [], txns: [], settings: clone(DEFAULT_SETTINGS), logs: [], mapImage: null,
      seq: { members: 0, meals: 0, txns: 0, logs: 0, restaurants: 0, imports: 0 } };
    FOOD_TABLES.forEach((t) => (db[t] = []));
    return db;
  }

  // ───────────── 순번 (logic.py) ─────────────
  const ordered = (members) => [...members].sort((a, b) => a.ord - b.ord || a.id - b.id);
  function nextAfter(members, id) {
    const lst = ordered(members);
    if (!lst.some((m) => m.active)) return null;
    const ids = lst.map((m) => m.id);
    const i = ids.indexOf(id);
    if (i < 0) return lst.find((m) => m.active).id;
    for (let k = 1; k <= lst.length; k++) { const m = lst[(i + k) % lst.length]; if (m.active) return m.id; }
    return null;
  }
  function currentLeader(members, nid) {
    const m = members.find((x) => x.id === nid);
    if (m && m.active) return m.id;
    return nextAfter(members, nid);
  }
  function upcoming(members, nid, count = 4) {
    const cur = currentLeader(members, nid);
    if (cur === null) return [];
    const nAct = members.filter((m) => m.active).length;
    const out = []; let x = cur;
    for (let i = 0; i < Math.min(count, nAct - 1); i++) { x = nextAfter(members, x); out.push(x); }
    return out;
  }
  function nextLeaderAfterNewMeal(members, meals, meal, nid) {
    const others = meals.filter((m) => m.id !== meal.id).map((m) => m.date);
    if (others.length && meal.date < others.reduce((a, b) => (a > b ? a : b))) return nid;
    return nextAfter(members, meal.leaderId);
  }

  // ───────────── 몫 배분 / 정산 ─────────────
  function mealShares(meal, policy = "leader") {
    const amount = meal.amount;
    const att = [...new Set(meal.attendeeIds || [])];
    const guests = meal.guests || 0;
    const leader = meal.leaderId;
    const payer = meal.payMethod === "personal" ? meal.payerId : null;
    const bearer = policy === "payer" && payer ? payer : leader;
    const heads = att.length + guests;
    const sh = new Map();
    const add = (k, v) => sh.set(k, (sh.get(k) || 0) + v);
    if (heads === 0) { add(bearer, amount); return sh; }
    const base = Math.floor(amount / heads), rem = amount % heads;
    att.forEach((a) => add(a, base));
    const gt = base * guests;
    if (guests) {
      if (policy === "split" && att.length) {
        const b2 = Math.floor(gt / att.length), r2 = gt % att.length;
        att.forEach((a, i) => add(a, b2 + (i < r2 ? 1 : 0)));
      } else add(bearer, gt);
    }
    add(bearer, rem);
    return sh;
  }
  const perPerson = (m) => { const h = (m.attendeeIds || []).length + (m.guests || 0); return h ? pyRound(m.amount / h) : m.amount; };
  const inRange = (d, s, e) => (s === null || d >= s) && (e === null || d < e);
  function monthRange(month) {
    const [y, m] = month.split("-").map(Number);
    const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
    return [`${y}-${pad(m)}-01`, `${ny}-${pad(nm)}-01`];
  }
  function ledger(members, meals, txns, policy, s, e) {
    const rows = new Map();
    const row = (id) => { if (!rows.has(id)) rows.set(id, { deposit: 0, personal: 0, count: 0, share: 0 }); return rows.get(id); };
    members.forEach((m) => row(m.id));
    let dep = 0, ref = 0, common = 0, personal = 0;
    for (const t of txns) {
      if (!inRange(t.date, s, e)) continue;
      const sign = t.kind === "deposit" ? 1 : -1;
      row(t.memberId).deposit += sign * t.amount;
      if (sign > 0) dep += t.amount; else ref += t.amount;
    }
    for (const m of meals) {
      if (!inRange(m.date, s, e)) continue;
      for (const [id, v] of mealShares(m, policy)) row(id).share += v;
      for (const a of new Set(m.attendeeIds || [])) row(a).count += 1;
      if (m.payMethod === "common") common += m.amount;
      else { row(m.payerId).personal += m.amount; personal += m.amount; }
    }
    for (const r of rows.values()) r.balance = r.deposit + r.personal - r.share;
    return [rows, { deposit: dep, refund: ref, commonSpent: common, personal, fund: dep - ref - common }];
  }
  function settle(members, meals, txns, policy = "leader", month = null) {
    const [s, e] = month ? monthRange(month) : [null, null];
    const [rows, flow] = ledger(members, meals, txns, policy, s, e);
    const [prev, pflow] = month ? ledger(members, meals, txns, policy, null, s) : [new Map(), { fund: 0 }];
    const out = [];
    const ids = new Set(members.map((m) => m.id));
    for (const m of ordered(members)) {
      const r = rows.get(m.id);
      const carry = prev.has(m.id) ? prev.get(m.id).balance : 0;
      const used = r.deposit || r.personal || r.share || carry;
      if (!m.active && !used) continue;
      out.push({ memberId: m.id, name: m.name, active: m.active, carry, deposit: r.deposit, personal: r.personal,
        count: r.count, share: r.share, balance: carry + r.balance });
    }
    for (const id of prev.keys()) if (!rows.has(id)) rows.set(id, { deposit: 0, personal: 0, count: 0, share: 0, balance: 0 });
    for (const [id, r] of rows) {
      if (ids.has(id) || id === null || id === undefined) continue;
      const carry = prev.has(id) ? prev.get(id).balance : 0;
      out.push({ memberId: id, name: `(삭제된 멤버 ${id})`, active: false, carry, deposit: r.deposit, personal: r.personal,
        count: r.count, share: r.share, balance: carry + r.balance });
    }
    const fund = { carry: pflow.fund, deposit: flow.deposit, refund: flow.refund, commonSpent: flow.commonSpent,
      personal: flow.personal, balance: pflow.fund + flow.fund };
    return { month, rows: out, fund, check: out.reduce((a, r) => a + r.balance, 0) === fund.balance };
  }
  const fundBalance = (meals, txns) =>
    txns.reduce((a, t) => a + (t.kind === "deposit" ? t.amount : -t.amount), 0) - meals.filter((m) => m.payMethod === "common").reduce((a, m) => a + m.amount, 0);

  function stats(meals, year) {
    const ms = meals.filter((m) => m.date.startsWith(String(year)));
    const months = [];
    for (let i = 1; i <= 12; i++) {
      const k = `${year}-${pad(i)}`; const mm = ms.filter((m) => m.date.startsWith(k));
      months.push({ month: k, total: mm.reduce((a, m) => a + m.amount, 0), count: mm.length });
    }
    const byType = {};
    for (const t of ["cafeteria", "outside"]) { const tt = ms.filter((m) => m.type === t); byType[t] = { count: tt.length, amount: tt.reduce((a, m) => a + m.amount, 0) }; }
    const lc = new Map(); ms.forEach((m) => lc.set(m.leaderId, (lc.get(m.leaderId) || 0) + 1));
    const leaders = [...lc.entries()].sort((a, b) => b[1] - a[1]);
    const pl = new Map();
    ms.filter((m) => m.type === "outside" && m.place).forEach((m) => { const k = m.place.trim(); const p = pl.get(k) || { count: 0, amount: 0 }; p.count++; p.amount += m.amount; pl.set(k, p); });
    const places = [...pl.entries()].map(([place, v]) => ({ place, ...v }))
      .sort((a, b) => b.count - a.count || b.amount - a.amount || (a.place < b.place ? -1 : a.place > b.place ? 1 : 0)).slice(0, 10);
    return { year, months, byType, leaders, places };
  }

  // ───────────── 이름 정규화 / CSV (places.py) ─────────────
  const NOT_BRANCH = new Set(["반점", "주점", "정육점", "편의점", "음식점", "상점", "매점", "분식점", "제과점", "빵점", "중국집점"]);
  function normalize(name) {
    let s = String(name || "").normalize("NFKC").toLowerCase();
    s = s.replace(/주식회사|유한회사|\(주\)|㈜|\(유\)/g, " ");
    s = s.replace(/[(\[{（［｛【<〈].*?[)\]}）］｝】>〉]/g, " ");
    let tokens = s.trim().split(/\s+/);
    if (tokens.length > 1) {
      const last = tokens[tokens.length - 1].replace(/[^0-9a-z가-힣]/g, "");
      if (last.length >= 2 && last.endsWith("점") && !NOT_BRANCH.has(last)) tokens = tokens.slice(0, -1);
    }
    return tokens.join("").replace(/[^0-9a-z가-힣]/g, "");
  }
  function b64ToBytes(b64) {
    const bin = typeof atob === "function" ? atob(b64 || "") : Buffer.from(b64 || "", "base64").toString("binary");
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function decode(bytes) {
    for (const enc of ["utf-8", "euc-kr"]) {
      try { return new TextDecoder(enc, { fatal: true }).decode(bytes).replace(/^﻿/, ""); } catch (e) { /* 다음 인코딩 */ }
    }
    return new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
  }
  function parseCsvText(text, delim) {
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell === "") q = true;
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function readCsv(input) {
    const text = typeof input === "string" ? input : decode(input);
    const sample = text.slice(0, 4096);
    const delim = (sample.match(/\t/g) || []).length > (sample.match(/,/g) || []).length ? "\t" : ",";
    let rows = parseCsvText(text, delim).map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c));
    for (let i = 0; i < Math.min(15, rows.length); i++) {
      if (rows[i].filter((c) => c).length >= 2) {
        const header = rows[i];
        return [header, rows.slice(i + 1).map((x) => x.concat(Array(Math.max(0, header.length - x.length)).fill("")))];
      }
    }
    return [rows[0] || [], rows.slice(1)];
  }
  const GUESS = {
    gov: { place: ["집행장소", "사용장소", "사용처", "가맹점명", "가맹점", "업소명", "상호", "장소"], amount: ["집행금액", "사용금액", "결제금액", "금액"],
      people: ["대상인원", "참석인원", "인원", "집행대상", "대상자"], date: ["집행일자", "집행일시", "사용일자", "사용일시", "일자", "일시", "날짜"], address: ["가맹점주소", "주소", "소재지"] },
    cert: { place: ["업소명", "상호명", "상호", "업체명", "식당명", "가게명", "사업장명"], address: ["소재지도로명주소", "도로명주소", "소재지", "주소", "지번주소"],
      menu: ["주된음식", "대표메뉴", "메뉴", "품목", "주요"], lat: ["위도", "lat"], lng: ["경도", "lng", "lon"] },
    menu: { date: ["날짜", "일자", "date"], menu: ["메뉴", "식단", "내용", "menu"], course: ["구분", "코너", "식사", "종류"] },
  };
  function guessMapping(header, kind) {
    const out = {}, used = new Set();
    const norm = header.map((h) => h.replace(/\s/g, "").toLowerCase());
    for (const [field, keys] of Object.entries(GUESS[kind])) {
      out[field] = null;
      for (const k of keys) {
        const hit = norm.findIndex((h, i) => h.includes(k.toLowerCase()) && !used.has(i));
        if (hit >= 0) { out[field] = hit; used.add(hit); break; }
      }
    }
    return out;
  }
  const numInt = (v) => { const d = String(v || "").split(".")[0].replace(/[^\d-]/g, ""); const n = parseInt(d, 10); return isNaN(n) ? 0 : n; };
  function parsePeople(v) {
    const s = String(v || "");
    let m = s.match(/외\s*(\d+)\s*(명|인)/); if (m) return Number(m[1]) + 1;
    m = s.match(/(\d+)\s*(명|인)/); if (m) return Number(m[1]);
    return /^\d+$/.test(s.trim()) ? Number(s.trim()) : 0;
  }
  const cellAt = (r, i) => (i !== null && i !== undefined && i >= 0 && i < r.length ? r[i].trim() : "");
  const addrOk = (a, kw) => !kw.length || kw.some((k) => a.includes(k));
  function aggregateGov(rows, mp, kw = []) {
    const agg = new Map();
    for (const r of rows) {
      const name = cellAt(r, mp.place), addr = cellAt(r, mp.address);
      if (!name || !addrOk(addr + " " + name, kw)) continue;
      const key = normalize(name); if (!key) continue;
      if (!agg.has(key)) agg.set(key, { name, address: addr, visits: 0, amount: 0, people: 0, lastDate: "" });
      const a = agg.get(key);
      a.visits++; a.amount += Math.max(0, numInt(cellAt(r, mp.amount))); a.people += parsePeople(cellAt(r, mp.people));
      const d = parseDate(cellAt(r, mp.date)); if (d && d > a.lastDate) a.lastDate = d;
      if (!a.address && addr) a.address = addr;
    }
    return agg;
  }
  function collectCert(rows, mp, kw = []) {
    const out = new Map();
    for (const r of rows) {
      const name = cellAt(r, mp.place), addr = cellAt(r, mp.address);
      if (!name || !addrOk(addr + " " + name, kw)) continue;
      const key = normalize(name); if (!key) continue;
      let lat = parseFloat(cellAt(r, mp.lat)), lng = parseFloat(cellAt(r, mp.lng));
      if (!(lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132)) { lat = null; lng = null; }
      out.set(key, { name, address: addr, menu: cellAt(r, mp.menu), lat, lng });
    }
    return out;
  }

  // ───────────── 날짜 / 식단표 ─────────────
  const WEEKDAYS = "월화수목금토일";
  const mkDate = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? t : null; };
  function parseDate(s, ref) {
    s = String(s || "").trim(); if (!s) return "";
    let m = s.match(/(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    let y, mo, d;
    if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    else if (/^20\d{6}$/.test(s.slice(0, 8)) && (s.length === 8 || !/\d/.test(s[8]))) [y, mo, d] = [Number(s.slice(0, 4)), Number(s.slice(4, 6)), Number(s.slice(6, 8))];
    else {
      m = s.match(/(?<!\d)(\d{1,2})\s*[./월]\s*(\d{1,2})(?!\d)/);
      if (!m) return "";
      mo = Number(m[1]); d = Number(m[2]);
      const r = ref || new Date(today() + "T00:00:00");
      let best = null;
      for (const yy of [r.getFullYear() - 1, r.getFullYear(), r.getFullYear() + 1]) {
        const c = mkDate(yy, mo, d); if (!c) continue;
        if (!best || Math.abs(c - r) < Math.abs(best - r)) best = c;
      }
      return best ? ymd(best) : "";
    }
    const t = mkDate(y, mo, d);
    return t ? ymd(t) : "";
  }
  function weekday(s) {
    s = String(s || "").replace(/\s/g, "");
    for (let i = 0; i < 7; i++) { const ch = WEEKDAYS[i]; if (s === ch || s === ch + "요일" || s.includes(`(${ch})`) || s.includes(ch + "요일")) return i; }
    return null;
  }
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
  function parseMenu(header, rows, weekStart, ref) {
    ref = ref || new Date(today() + "T00:00:00");
    const colDate = (h) => { const d = parseDate(h, ref); if (d) return d; const w = weekday(h); return w !== null && weekStart ? addDays(weekStart, w) : null; };
    const dateCols = new Map();
    header.forEach((h, i) => { const d = colDate(h); if (d) dateCols.set(i, d); });
    const out = new Map();
    const add = (d, c, item) => { item = item.trim(); if (d && item) { const k = d + "\u0000" + c; if (!out.has(k)) out.set(k, []); out.get(k).push(item); } };
    if (dateCols.size >= 2) {
      const courseCol = dateCols.has(0) ? null : 0;
      let last = "중식";
      for (const r of rows) {
        if (courseCol !== null && cellAt(r, courseCol)) last = cellAt(r, courseCol);
        for (const [i, d] of dateCols) for (const item of cellAt(r, i).split(/[\n/]/)) add(d, courseCol !== null ? last : "중식", item);
      }
    } else {
      const mp = guessMapping(header, "menu");
      if (mp.date === null || mp.menu === null) {
        const needsWeek = header.some((h) => weekday(h) !== null) && !weekStart;
        throw new ApiError(400, needsWeek ? "요일만 있는 식단표입니다. 그 주 월요일 날짜를 입력해 주세요."
          : "날짜와 메뉴 열을 찾지 못했습니다. 머리글에 '날짜', '메뉴'가 있거나 날짜가 가로로 나열돼야 합니다.");
      }
      for (const r of rows) {
        let d = parseDate(cellAt(r, mp.date), ref);
        if (!d) { const w = weekday(cellAt(r, mp.date)); d = w !== null && weekStart ? addDays(weekStart, w) : ""; }
        for (const item of cellAt(r, mp.menu).split("\n")) add(d, cellAt(r, mp.course) || "중식", item);
      }
    }
    return [...out.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([k, items]) => { const [d, c] = k.split("\u0000"); return { date: d, course: c, items: [...new Set(items)].join(", ") }; });
  }

  // ───────────── 거리 / 점수 ─────────────
  function haversine(la1, lo1, la2, lo2) {
    const r = 6371000, rad = Math.PI / 180;
    const p1 = la1 * rad, p2 = la2 * rad, dp = p2 - p1, dl = (lo2 - lo1) * rad;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * r * Math.asin(Math.sqrt(a));
  }
  const has = (v) => v !== null && v !== undefined;
  function pinPos(o, mp) {
    if (has(o.mx) && has(o.my)) return [o.mx, o.my];
    const b = mp.bounds;
    if (b && has(o.lat) && has(o.lng)) {
      const x = (o.lng - b.west) / (b.east - b.west), y = (b.north - o.lat) / (b.north - b.south);
      if (x >= -0.05 && x <= 1.05 && y >= -0.05 && y <= 1.05) return [x, y];
    }
    return null;
  }
  function distanceM(r, office, mp) {
    if ([r.lat, r.lng, office.lat, office.lng].every(has)) return haversine(office.lat, office.lng, r.lat, r.lng);
    const a = pinPos(r, mp), b = pinPos(office, mp);
    if (a && b && mp.widthM) { const w = mp.widthM, h = w * (mp.aspect || 1); return Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h); }
    return null;
  }
  function walkMinutes(r, office, mp) {
    if (r.walkMin) return Math.trunc(r.walkMin);
    const d = distanceM(r, office, mp);
    return d === null ? null : Math.max(1, Math.ceil((d * 1.3) / 67));
  }
  function score(r, w, maxVisits, todayIso) {
    const parts = {};
    const v = r.govVisits || 0;
    parts.gov = v && maxVisits ? w.gov * (Math.log1p(v) / Math.log1p(maxVisits)) : 0;
    const nc = (r.certs || []).length;
    parts.cert = w.cert * (!nc ? 0 : nc === 1 ? 0.7 : 1);
    parts.youtube = (w.youtube * Math.min(r.ytVideos || 0, 5)) / 5;
    parts.rating = r.ratingCount ? w.rating * ((r.ratingAvg - 3) / 2) : 0;
    const days = r.lastVisit ? (new Date(todayIso + "T00:00:00") - new Date(r.lastVisit + "T00:00:00")) / 86400000 : null;
    parts.recent = days !== null && days < w.recentDays ? -w.recent : 0;
    for (const k in parts) parts[k] = round1(parts[k]);
    return [round1(Object.values(parts).reduce((a, b) => a + b, 0)), parts];
  }

  // ───────────── 저장소 (server.py Store) ─────────────
  function Store(db) {
    this.db = db || emptyDb();
  }
  const P = Store.prototype;
  P.log = function (actor, action, detail) {
    const db = this.db;
    db.logs.push({ id: ++db.seq.logs, ts: now(), actor: actor || "-", action, detail });
    if (db.logs.length > 500) db.logs.splice(0, db.logs.length - 500);
  };
  P.name = function (id) { const m = this.db.members.find((x) => x.id === id); return m ? m.name : `#${id}`; };
  P.members = function () { return ordered(this.db.members).map((m) => ({ ...m })); };
  P.meals = function () { return [...this.db.meals].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id)).map(clone); };
  P.txns = function () { return [...this.db.txns].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id)).map(clone); };
  P.settings = function () { return clone(this.db.settings); };
  P.state = function () {
    const members = this.members(), meals = this.meals(), txns = this.txns(), st = this.settings();
    return { members, meals, txns, settings: st, currentLeaderId: currentLeader(members, st.nextLeaderId),
      upcoming: upcoming(members, st.nextLeaderId, 4), fundBalance: fundBalance(meals, txns),
      stamp: this.db.seq.logs, today: today(), todayMenu: this.menuRange(today(), today()), local: true };
  };
  P.checkVersion = function (list, id, version) {
    const r = list.find((x) => x.id === id);
    if (!r) throw new ApiError(404, "이미 삭제된 항목입니다.");
    if (version !== undefined && version !== null && Number(version) !== r.version) throw new ApiError(409, "그사이 내용이 바뀌었습니다. 다시 불러온 뒤 시도해 주세요.");
    return r;
  };
  P.cleanMeal = function (b) {
    const ids = new Set(this.db.members.map((m) => m.id));
    const d = String(b.date || "");
    if (!validDate(d)) throw new ApiError(400, "입력값을 확인해 주세요.");
    const leader = toInt(b.leaderId), amount = toInt(b.amount), guests = toInt(b.guests || 0);
    const attendees = [...new Set((b.attendeeIds || []).map((x) => toInt(x)))];
    const { type, payMethod } = b;
    if (!["cafeteria", "outside"].includes(type)) throw new ApiError(400, "구분이 올바르지 않습니다.");
    if (!["common", "personal"].includes(payMethod)) throw new ApiError(400, "결제 방식이 올바르지 않습니다.");
    if (!ids.has(leader) || attendees.some((a) => !ids.has(a))) throw new ApiError(400, "존재하지 않는 멤버가 있습니다.");
    let payer = null;
    if (payMethod === "personal") { payer = b.payerId === null || b.payerId === undefined || b.payerId === "" ? leader : toInt(b.payerId); if (!ids.has(payer)) throw new ApiError(400, "결제자를 확인해 주세요."); }
    if (amount < 0 || guests < 0) throw new ApiError(400, "금액과 손님 수는 0 이상이어야 합니다.");
    if (!attendees.length && !guests) throw new ApiError(400, "참석자를 한 명 이상 선택해 주세요.");
    return { date: d, leaderId: leader, type, place: String(b.place || "").trim().slice(0, 100), attendeeIds: attendees, guests, amount,
      payMethod, payerId: payer, memo: String(b.memo || "").trim().slice(0, 500) };
  };
  P.cleanTxn = function (b) {
    const d = String(b.date || "");
    if (!validDate(d)) throw new ApiError(400, "입력값을 확인해 주세요.");
    const mid = toInt(b.memberId), amount = toInt(b.amount), kind = b.kind || "deposit";
    if (!["deposit", "refund"].includes(kind)) throw new ApiError(400, "구분이 올바르지 않습니다.");
    if (!this.db.members.some((m) => m.id === mid)) throw new ApiError(400, "존재하지 않는 멤버입니다.");
    if (amount <= 0) throw new ApiError(400, "금액은 0보다 커야 합니다.");
    return { date: d, memberId: mid, kind, amount, memo: String(b.memo || "").trim().slice(0, 500) };
  };
  P.addMeal = function (b, actor) {
    const m = this.cleanMeal(b), t = now();
    Object.assign(m, { id: ++this.db.seq.meals, createdAt: t, updatedAt: t, version: 1 });
    this.db.meals.push(m);
    const st = this.db.settings;
    const nxt = nextLeaderAfterNewMeal(this.db.members, this.db.meals, m, st.nextLeaderId);
    st.nextLeaderId = nxt;
    this.log(actor, "식사 기록", `${m.date} ${this.name(m.leaderId)} ${m.place || "구내식당"} ${won(m.amount)}원 → 다음 반장 ${nxt !== null ? this.name(nxt) : "-"}`);
    return m.id;
  };
  P.updateMeal = function (id, b, actor) {
    const r = this.checkVersion(this.db.meals, id, b.version);
    Object.assign(r, this.cleanMeal(b), { updatedAt: now(), version: r.version + 1 });
    this.log(actor, "식사 수정", `#${id} ${r.date} ${r.place || "구내식당"} ${won(r.amount)}원`);
  };
  P.deleteMeal = function (id, version, actor) {
    const r = this.checkVersion(this.db.meals, id, version);
    this.db.meals = this.db.meals.filter((x) => x.id !== id);
    this.log(actor, "식사 삭제", `#${id} ${r.date} ${r.place || "구내식당"} ${won(r.amount)}원`);
  };
  P.addTxn = function (b, actor) {
    const x = this.cleanTxn(b), t = now();
    this.db.txns.push({ id: ++this.db.seq.txns, ...x, createdAt: t, updatedAt: t, version: 1 });
    this.log(actor, `공동비 ${x.kind === "deposit" ? "입금" : "환급"}`, `${x.date} ${this.name(x.memberId)} ${won(x.amount)}원`);
  };
  P.bulkDeposit = function (b, actor) {
    const amount = toInt(b.amount), d = String(b.date || "");
    const ids = this.members().filter((m) => m.active).map((m) => m.id);
    if (!ids.length) throw new ApiError(400, "활성 멤버가 없습니다.");
    ids.forEach((mid) => this.addTxn({ date: d, memberId: mid, kind: "deposit", amount, memo: b.memo || "일괄 입금" }, actor));
    return ids.length;
  };
  P.updateTxn = function (id, b, actor) {
    const r = this.checkVersion(this.db.txns, id, b.version);
    Object.assign(r, this.cleanTxn(b), { updatedAt: now(), version: r.version + 1 });
    this.log(actor, "공동비 수정", `#${id} ${r.date} ${this.name(r.memberId)} ${won(r.amount)}원`);
  };
  P.deleteTxn = function (id, version, actor) {
    const r = this.checkVersion(this.db.txns, id, version);
    this.db.txns = this.db.txns.filter((x) => x.id !== id);
    this.log(actor, "공동비 삭제", `#${id} ${r.date} ${this.name(r.memberId)} ${won(r.amount)}원`);
  };
  P.rotation = function (b, actor) {
    const st = this.db.settings, ms = this.db.members;
    const cur = currentLeader(ms, st.nextLeaderId);
    if (b.expected !== undefined && b.expected !== null && Number(b.expected) !== cur) throw new ApiError(409, "그사이 순번이 바뀌었습니다.");
    let nxt;
    const why = b.reason ? ` (${b.reason})` : "";
    if (b.action === "skip") { nxt = nextAfter(ms, cur); this.log(actor, "순번 건너뛰기", `${this.name(cur)} → ${this.name(nxt)}${why}`); }
    else if (b.action === "set") {
      nxt = toInt(b.leaderId);
      if (!ms.some((m) => m.id === nxt && m.active)) throw new ApiError(400, "활성 멤버만 지정할 수 있습니다.");
      this.log(actor, "반장 바꾸기", `${this.name(cur)} → ${this.name(nxt)}${why}`);
    } else throw new ApiError(400, "알 수 없는 동작입니다.");
    st.nextLeaderId = nxt;
  };
  P.addMember = function (b, actor) {
    const name = String(b.name || "").trim().slice(0, 30);
    if (!name) throw new ApiError(400, "이름을 입력해 주세요.");
    const ord = this.db.members.reduce((a, m) => Math.max(a, m.ord), 0) + 1;
    const id = ++this.db.seq.members;
    this.db.members.push({ id, name, ord, active: true, version: 1 });
    if (this.db.settings.nextLeaderId === null) this.db.settings.nextLeaderId = id;
    this.log(actor, "멤버 추가", name);
  };
  P.updateMember = function (id, b, actor) {
    const m = this.checkVersion(this.db.members, id, b.version);
    const name = String(b.name || "").trim().slice(0, 30);
    if (!name) throw new ApiError(400, "이름을 입력해 주세요.");
    const active = b.active === undefined ? true : !!b.active;
    const ch = [];
    if (m.name !== name) ch.push(`이름 ${m.name}→${name}`);
    if (m.active !== active) ch.push(active ? "활성" : "비활성");
    Object.assign(m, { name, active, version: m.version + 1 });
    this.log(actor, "멤버 수정", `${name}: ${ch.join(", ") || "변경 없음"}`);
    const st = this.db.settings;
    st.nextLeaderId = currentLeader(this.db.members, st.nextLeaderId);
  };
  P.reorder = function (b, actor) {
    const ids = (b.ids || []).map((x) => toInt(x));
    const all = new Set(this.db.members.map((m) => m.id));
    if (ids.length !== all.size || new Set(ids).size !== ids.length || ids.some((i) => !all.has(i))) throw new ApiError(409, "멤버 목록이 바뀌었습니다.");
    ids.forEach((id, i) => { const m = this.db.members.find((x) => x.id === id); m.ord = i + 1; m.version++; });
    this.log(actor, "순서 변경", ids.map((i) => this.name(i)).join(" → "));
  };
  P.deleteMember = function (id, actor) {
    const used = this.db.meals.some((m) => m.leaderId === id || m.payerId === id || m.attendeeIds.includes(id)) || this.db.txns.some((t) => t.memberId === id);
    if (used) throw new ApiError(400, "기록이 있는 멤버는 삭제할 수 없습니다. 비활성으로 바꿔 주세요.");
    const n = this.name(id), st = this.db.settings;
    const nxt = st.nextLeaderId === id ? nextAfter(this.db.members, id) : st.nextLeaderId;
    this.db.members = this.db.members.filter((m) => m.id !== id);
    st.nextLeaderId = nxt === id ? null : nxt;
    this.log(actor, "멤버 삭제", n);
  };
  P.updateSettings = function (b, actor) {
    const st = this.db.settings, ch = [];
    if ("cafeteriaPrice" in b) { const v = toInt(b.cafeteriaPrice); if (v < 0) throw new ApiError(400, "단가는 0 이상이어야 합니다."); st.cafeteriaPrice = v; ch.push(`구내식당 단가 ${won(v)}원`); }
    if ("guestPolicy" in b) { if (!GUEST_POLICIES.includes(b.guestPolicy)) throw new ApiError(400, "손님 몫 처리 방식이 올바르지 않습니다."); st.guestPolicy = b.guestPolicy; ch.push(`손님 몫 ${b.guestPolicy}`); }
    if ("bulkAmount" in b) { st.bulkAmount = toInt(b.bulkAmount); ch.push(`일괄 입금 기본액 ${won(st.bulkAmount)}원`); }
    this.log(actor, "설정 변경", ch.join(", "));
  };

  // 백업: 서버 버전과 같은 형식이라 서로 옮길 수 있습니다.
  P.backup = function () {
    const food = {};
    FOOD_TABLES.forEach((t) => (food[t] = clone(this.db[t])));
    food.mapImage = this.db.mapImage;
    return { app: "babbanjang", format: 1, exportedAt: now(), members: this.members(), meals: this.meals(), txns: this.txns(), settings: this.settings(), food };
  };
  P.restore = function (data, actor) {
    if (!data || data.app !== "babbanjang") throw new ApiError(400, "밥반장 백업 파일이 아닙니다.");
    const db = this.db;
    const keepFood = data.food ? null : { tables: Object.fromEntries(FOOD_TABLES.map((t) => [t, db[t]])), mapImage: db.mapImage,
      st: { foodWeights: db.settings.foodWeights, office: db.settings.office, map: db.settings.map } };
    db.members = (data.members || []).map((m) => ({ id: m.id, name: m.name, ord: m.ord, active: !!m.active, version: 1 }));
    db.meals = (data.meals || []).map((m) => ({ id: m.id, date: m.date, leaderId: m.leaderId, type: m.type, place: m.place || "", attendeeIds: m.attendeeIds,
      guests: m.guests || 0, amount: Number(m.amount), payMethod: m.payMethod, payerId: m.payerId ?? null, memo: m.memo || "",
      createdAt: m.createdAt || now(), updatedAt: m.updatedAt || now(), version: 1 }));
    db.txns = (data.txns || []).map((t) => ({ id: t.id, date: t.date, memberId: t.memberId, kind: t.kind || "deposit", amount: Number(t.amount),
      memo: t.memo || "", createdAt: t.createdAt || now(), updatedAt: t.updatedAt || now(), version: 1 }));
    db.settings = { ...clone(DEFAULT_SETTINGS), ...(data.settings || {}) };
    delete db.settings.auth;
    if (keepFood) { FOOD_TABLES.forEach((t) => (db[t] = keepFood.tables[t])); db.mapImage = keepFood.mapImage; Object.assign(db.settings, keepFood.st); }
    else { FOOD_TABLES.forEach((t) => (db[t] = clone(data.food[t] || []))); db.mapImage = data.food.mapImage || null; delete db.presetVersion; }
    const mx = (arr, k = "id") => arr.reduce((a, r) => Math.max(a, r[k] || 0), 0);
    db.seq.members = mx(db.members); db.seq.meals = mx(db.meals); db.seq.txns = mx(db.txns);
    db.seq.restaurants = mx(db.restaurants); db.seq.imports = mx(db.imports);
    this.log(actor, "백업 복원", `멤버 ${db.members.length}명, 식사 ${db.meals.length}건, 공동비 ${db.txns.length}건`);
  };
  P.reset = function (actor) {
    const logs = this.db.logs, seqLogs = this.db.seq.logs;
    this.db = emptyDb();
    this.db.logs = logs; this.db.seq.logs = seqLogs;
    this.log(actor, "전체 초기화", "모든 데이터 삭제");
  };

  // ───────────── 맛집 (food.py) ─────────────
  P.findRestaurant = function (name) {
    const key = normalize(name); if (!key) return null;
    const a = this.db.aliases.find((x) => x.norm === key);
    return a ? a.restaurant_id : null;
  };
  P.rest = function (id) { return this.db.restaurants.find((r) => r.id === id); };
  P.ensureRestaurant = function (name, origin, f = {}) {
    let rid = this.findRestaurant(name);
    if (rid === null) {
      const t = now();
      rid = ++this.db.seq.restaurants;
      this.db.restaurants.push({ id: rid, name: name.trim().slice(0, 100), address: "", lat: null, lng: null, mx: null, my: null, walk_min: null,
        menu: "", memo: "", hidden: 0, origin, created_at: t, updated_at: t, version: 1 });
      if (!this.db.aliases.some((a) => a.norm === normalize(name))) this.db.aliases.push({ norm: normalize(name), restaurant_id: rid });
    }
    const r = this.rest(rid);
    for (const k of ["address", "menu", "lat", "lng"]) if (has(f[k]) && f[k] !== "" && (!has(r[k]) || r[k] === "")) r[k] = f[k];
    return rid;
  };
  P.syncTeamPlaces = function () {
    let n = 0;
    for (const p of new Set(this.db.meals.filter((m) => m.type === "outside" && m.place).map((m) => m.place))) {
      if (this.findRestaurant(p) === null && normalize(p)) { this.ensureRestaurant(p, "팀 기록"); n++; }
    }
    return n;
  };
  P.foodState = function (todayIso) {
    todayIso = todayIso || today();
    this.syncTeamPlaces();
    const st = this.db.settings;
    const w = { ...DEFAULT_WEIGHTS, ...(st.foodWeights || {}) };
    const office = st.office || {}, mp = st.map || {};
    const alias = new Map(this.db.aliases.map((a) => [a.norm, a.restaurant_id]));
    const gov = new Map();
    for (const g of this.db.gov_stats) {
      const x = gov.get(g.restaurant_id) || { visits: 0, amount: 0, people: 0, last: "" };
      x.visits += g.visits; x.amount += g.amount; x.people += g.people; if (g.last_date > x.last) x.last = g.last_date;
      gov.set(g.restaurant_id, x);
    }
    const certs = new Map();
    for (const c of this.db.certs) { const s = certs.get(c.restaurant_id) || new Set(); s.add(c.kind); certs.set(c.restaurant_id, s); }
    const yt = new Map(this.db.youtube.map((y) => [y.restaurant_id, y]));
    const ratings = new Map();
    for (const r of this.db.ratings) { const l = ratings.get(r.restaurant_id) || []; l.push({ memberId: r.member_id, score: r.score, comment: r.comment, updatedAt: r.updated_at }); ratings.set(r.restaurant_id, l); }
    const visits = new Map();
    for (const m of this.db.meals) {
      if (m.type !== "outside" || !m.place) continue;
      const rid = alias.get(normalize(m.place)); if (rid === undefined) continue;
      const v = visits.get(rid) || { count: 0, last: "" }; v.count++; if (m.date > v.last) v.last = m.date; visits.set(rid, v);
    }
    const maxVisits = Math.max(0, ...[...gov.values()].map((g) => g.visits));
    const items = [...this.db.restaurants].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((r) => {
      const g = gov.get(r.id), rt = ratings.get(r.id) || [], y = yt.get(r.id), v = visits.get(r.id);
      const it = { id: r.id, name: r.name, address: r.address, menu: r.menu, memo: r.memo, lat: r.lat, lng: r.lng, mx: r.mx, my: r.my,
        tel: r.tel || "", cat: r.cat || "", gu: r.gu || guOf(r.address),
        walkMin: r.walk_min, hidden: !!r.hidden, origin: r.origin, version: r.version,
        aliases: this.db.aliases.filter((a) => a.restaurant_id === r.id).map((a) => a.norm).sort(),
        govVisits: g ? g.visits : 0, govAmount: g ? g.amount : 0, govPeople: g ? g.people : 0, govLast: g ? g.last : "",
        govPerPerson: g && g.people ? pyRound(g.amount / g.people) : null,
        certs: [...(certs.get(r.id) || [])].sort(), ytVideos: y ? y.videos : 0, ytMemo: y ? y.memo : "",
        ratings: rt, ratingCount: rt.length, ratingAvg: rt.length ? Math.round((rt.reduce((a, x) => a + x.score, 0) / rt.length) * 100) / 100 : null,
        teamVisits: v ? v.count : 0, lastVisit: v ? v.last : null };
      [it.score, it.parts] = score(it, w, maxVisits, todayIso);
      it.walk = walkMinutes(it, office, mp);
      it.pos = pinPos(it, mp);
      return it;
    });
    const imports = [...this.db.imports].sort((a, b) => b.id - a.id).map(clone);
    return { items, weights: w, office: { ...office, pos: pinPos(office, mp) },
      map: { ...mp, hasImage: !!(mp.mime && this.db.mapImage), url: mp.mime && this.db.mapImage ? `data:${mp.mime};base64,${this.db.mapImage}` : null },
      imports, maxVisits, certKinds: CERT_KINDS, area: st.foodArea || "" };
  };
  P.importPreview = function (b) {
    if (!["gov", "cert"].includes(b.kind)) throw new ApiError(400, "가져오기 종류가 올바르지 않습니다.");
    const [header, rows] = readCsv(b64ToBytes(b.data));
    if (!header.length) throw new ApiError(400, "CSV 내용이 비어 있습니다. 엑셀 파일은 'CSV(쉼표로 분리)'로 저장해 주세요.");
    return { header, sample: rows.slice(0, 5), total: rows.length, mapping: guessMapping(header, b.kind) };
  };
  P.importCommit = function (b, actor) {
    const kind = b.kind;
    const [, rows] = readCsv(b64ToBytes(b.data));
    const mp = {};
    for (const [k, v] of Object.entries(b.mapping || {})) mp[k] = v === null || v === undefined || v === "" ? null : Number(v);
    if (mp.place === null || mp.place === undefined) throw new ApiError(400, "식당 이름 열을 선택해 주세요.");
    const kw = String(b.keywords || "").split(",").map((x) => x.trim()).filter(Boolean);
    this.syncTeamPlaces();
    let agg, used;
    if (kind === "gov") { agg = aggregateGov(rows, mp, kw); used = [...agg.values()].reduce((a, x) => a + x.visits, 0); }
    else if (kind === "cert") {
      if (!CERT_KINDS.includes(b.certKind)) throw new ApiError(400, "인증 종류를 선택해 주세요.");
      agg = collectCert(rows, mp, kw); used = agg.size;
    } else throw new ApiError(400, "가져오기 종류가 올바르지 않습니다.");
    const summary = { rows: rows.length, used, places: agg.size, matched: [...agg.keys()].filter((k) => this.db.aliases.some((a) => a.norm === k)).length,
      sample: [...agg.values()].slice(0, 8).map((a) => a.name) };
    if (b.dryRun) return summary;
    if (!agg.size) throw new ApiError(400, "가져올 식당이 없습니다. 열 선택이나 주소 필터를 확인해 주세요.");
    const fn = String(b.filename || "").slice(0, 200);
    const iid = ++this.db.seq.imports;
    this.db.imports.push({ id: iid, kind, cert_kind: b.certKind || "", filename: fn, label: String(b.label || "").slice(0, 100), rows: used, places: agg.size, created_at: now() });
    for (const a of agg.values()) {
      if (kind === "gov") {
        const rid = this.ensureRestaurant(a.name, "공무원", { address: a.address });
        this.db.gov_stats.push({ import_id: iid, restaurant_id: rid, visits: a.visits, amount: a.amount, people: a.people, last_date: a.lastDate });
      } else {
        const rid = this.ensureRestaurant(a.name, b.certKind, { address: a.address, menu: a.menu, lat: a.lat, lng: a.lng });
        this.db.certs.push({ import_id: iid, restaurant_id: rid, kind: b.certKind });
      }
    }
    this.log(actor, "맛집 가져오기", `${kind === "gov" ? "공무원 맛집" : b.certKind} ${fn}: 식당 ${agg.size}곳 (기존과 일치 ${summary.matched}곳)`);
    return summary;
  };
  P.deleteImport = function (iid, actor) {
    const r = this.db.imports.find((x) => x.id === iid); if (!r) return;
    this.db.gov_stats = this.db.gov_stats.filter((x) => x.import_id !== iid);
    this.db.certs = this.db.certs.filter((x) => x.import_id !== iid);
    this.db.imports = this.db.imports.filter((x) => x.id !== iid);
    this.cleanupOrphans();
    this.log(actor, "가져오기 삭제", `${r.filename} (${r.places}곳)`);
  };
  P.cleanupOrphans = function () {
    const db = this.db;
    const keep = new Set([...db.gov_stats, ...db.certs, ...db.youtube, ...db.ratings].map((x) => x.restaurant_id));
    db.restaurants = db.restaurants.filter((r) => !(["공무원", "공공데이터", ...CERT_KINDS].includes(r.origin) && !keep.has(r.id) && r.memo === "" && !has(r.walk_min) && !has(r.mx)));
    const ids = new Set(db.restaurants.map((r) => r.id));
    db.aliases = db.aliases.filter((a) => ids.has(a.restaurant_id));
  };
  P.cleanRestaurant = function (b) {
    const name = String(b.name || "").trim().slice(0, 100);
    if (!name || !normalize(name)) throw new ApiError(400, "식당 이름을 입력해 주세요.");
    const num = (k, lo, hi) => {
      const v = b[k]; if (v === null || v === undefined || v === "") return null;
      const f = Number(v); if (isNaN(f)) throw new ApiError(400, "숫자 입력을 확인해 주세요.");
      if ((has(lo) && f < lo) || (has(hi) && f > hi)) throw new ApiError(400, "숫자 범위를 확인해 주세요.");
      return f;
    };
    const wm = num("walkMin", 0, 120);
    return { name, address: String(b.address || "").trim().slice(0, 200), menu: String(b.menu || "").trim().slice(0, 200), memo: String(b.memo || "").trim().slice(0, 500),
      lat: num("lat", 33, 39), lng: num("lng", 124, 132), mx: num("mx", 0, 1), my: num("my", 0, 1), walk_min: wm ? Math.trunc(wm) : null, hidden: b.hidden ? 1 : 0 };
  };
  P.addRestaurant = function (b, actor) {
    const x = this.cleanRestaurant(b);
    if (this.findRestaurant(x.name) !== null) throw new ApiError(400, `'${x.name}'은(는) 이미 있습니다. 목록에서 찾아 수정해 주세요.`);
    const rid = this.ensureRestaurant(x.name, "직접 등록");
    Object.assign(this.rest(rid), x, { updated_at: now() });
    this.log(actor, "맛집 등록", x.name);
    return rid;
  };
  P.updateRestaurant = function (rid, b, actor) {
    const r = this.checkVersion(this.db.restaurants, rid, b.version);
    const x = this.cleanRestaurant(b);
    const other = this.findRestaurant(x.name);
    if (other !== null && other !== rid) throw new ApiError(400, "같은 이름으로 보이는 식당이 이미 있습니다. '합치기'를 써 주세요.");
    Object.assign(r, x, { updated_at: now(), version: r.version + 1 });
    if (!this.db.aliases.some((a) => a.norm === normalize(x.name))) this.db.aliases.push({ norm: normalize(x.name), restaurant_id: rid });
    this.log(actor, "맛집 수정", x.name);
  };
  P.setPin = function (rid, b, actor) {
    const r = this.rest(rid); if (!r) throw new ApiError(404, "식당을 찾을 수 없습니다.");
    const c = (v) => (has(v) ? Math.min(1, Math.max(0, Number(v))) : null);
    r.mx = c(b.mx); r.my = c(b.my); r.version++;
    this.log(actor, "지도 핀", `${r.name} ${has(r.mx) ? "지정" : "삭제"}`);
  };
  P.deleteRestaurant = function (rid, actor) {
    const r = this.rest(rid); const n = r ? r.name : `#${rid}`;
    for (const t of ["gov_stats", "certs", "youtube", "ratings", "aliases"]) this.db[t] = this.db[t].filter((x) => x.restaurant_id !== rid);
    this.db.restaurants = this.db.restaurants.filter((x) => x.id !== rid);
    this.log(actor, "맛집 삭제", n);
  };
  P.mergeRestaurants = function (b, actor) {
    const tgt = toInt(b.targetId), src = toInt(b.sourceId);
    if (tgt === src) throw new ApiError(400, "서로 다른 식당을 골라 주세요.");
    const t = this.rest(tgt), s = this.rest(src);
    if (!t || !s) throw new ApiError(404, "식당을 찾을 수 없습니다.");
    for (const c of ["address", "menu", "memo", "lat", "lng", "mx", "my", "walk_min"]) if ((!has(t[c]) || t[c] === "") && has(s[c]) && s[c] !== "") t[c] = s[c];
    for (const tb of ["gov_stats", "certs", "aliases"]) this.db[tb].forEach((x) => { if (x.restaurant_id === src) x.restaurant_id = tgt; });
    const ys = this.db.youtube.find((y) => y.restaurant_id === src), yt = this.db.youtube.find((y) => y.restaurant_id === tgt);
    if (ys) {
      if (yt) { yt.videos += ys.videos; yt.memo = [yt.memo, ys.memo].filter(Boolean).join(" / "); this.db.youtube = this.db.youtube.filter((y) => y !== ys); }
      else ys.restaurant_id = tgt;
    }
    const tgtRaters = new Set(this.db.ratings.filter((r) => r.restaurant_id === tgt).map((r) => r.member_id));
    this.db.ratings = this.db.ratings.filter((r) => !(r.restaurant_id === src && tgtRaters.has(r.member_id)));
    this.db.ratings.forEach((r) => { if (r.restaurant_id === src) r.restaurant_id = tgt; });
    this.db.restaurants = this.db.restaurants.filter((r) => r.id !== src);
    t.version++;
    this.log(actor, "맛집 합치기", `${s.name} → ${t.name}`);
  };
  P.setYoutube = function (rid, b, actor) {
    const videos = Math.max(0, Number(b.videos) || 0), memo = String(b.memo || "").trim().slice(0, 500);
    this.db.youtube = this.db.youtube.filter((y) => y.restaurant_id !== rid);
    if (videos || memo) this.db.youtube.push({ restaurant_id: rid, videos, memo, updated_at: now() });
    this.log(actor, "유튜브 맛집", `${(this.rest(rid) || {}).name}: 영상 ${videos}개`);
  };
  P.setRating = function (rid, b, actor) {
    const mid = toInt(b.memberId), sc = Number(b.score) || 0;
    if (!this.db.members.some((m) => m.id === mid)) throw new ApiError(400, "존재하지 않는 멤버입니다.");
    if (sc && !(sc >= 1 && sc <= 5)) throw new ApiError(400, "평점은 1~5점입니다.");
    this.db.ratings = this.db.ratings.filter((r) => !(r.restaurant_id === rid && r.member_id === mid));
    if (sc) this.db.ratings.push({ restaurant_id: rid, member_id: mid, score: sc, comment: String(b.comment || "").trim().slice(0, 200), updated_at: now() });
    this.log(actor, "평점", `${(this.rest(rid) || {}).name}: ${this.name(mid)} ${sc || "삭제"}`);
  };
  P.updateFoodSettings = function (b, actor) {
    const st = this.db.settings;
    if (b.weights) {
      const w = { ...DEFAULT_WEIGHTS };
      for (const k in w) if (k in b.weights) { const v = toInt(b.weights[k]); if (v < 0 || v > 1000) throw new ApiError(400, "가중치는 0~1000 사이여야 합니다."); w[k] = v; }
      st.foodWeights = w;
    }
    if (b.office) st.office = { ...st.office, ...b.office };
    if ("area" in b) st.foodArea = String(b.area || "").trim().slice(0, 40);
    if (b.map) {
      const mp = { ...st.map };
      for (const k of ["widthM", "bounds"]) if (k in b.map) mp[k] = b.map[k];
      const bd = mp.bounds;
      if (bd && !(bd.north > bd.south && bd.east > bd.west)) throw new ApiError(400, "지도 경계 좌표를 확인해 주세요. (북 > 남, 동 > 서)");
      st.map = mp;
    }
    this.log(actor, "맛집 설정", ["weights", "office", "map", "area"].filter((k) => k in b).join(", "));
  };
  P.saveMap = function (b, actor) {
    const mime = String(b.mime || "");
    if (!mime.startsWith("image/") || !b.data) throw new ApiError(400, "이미지 파일(PNG, JPG)을 올려 주세요.");
    if (b.data.length * 0.75 > 15 * 1024 * 1024) throw new ApiError(400, "지도 이미지는 15MB 이하로 올려 주세요.");
    this.db.mapImage = b.data;
    this.db.settings.map = { ...this.db.settings.map, mime, aspect: Number(b.aspect) || 1 };
    this.log(actor, "지도 이미지", `${Math.round((b.data.length * 0.75) / 1024)}KB`);
  };
  P.deleteMap = function (actor) {
    this.db.mapImage = null;
    this.db.settings.map = { ...this.db.settings.map, mime: null, aspect: null };
    this.log(actor, "지도 이미지", "삭제");
  };
  /** 앱에 들어 있는 지역 맛집 목록(busan.json) 반영.
   *  - 새 버전일 때만 반영하고, 이전 목록에서 온 인증 표시만 바꿉니다.
   *  - 평점, 방문 기록, 직접 등록·수정한 내용은 그대로 둡니다.
   *  - 체인점처럼 이름이 같은 곳은 구별로 따로 둡니다. */
  P.applyPreset = function (preset) {
    const db = this.db;
    if (!preset || !Array.isArray(preset.items) || db.presetVersion === preset.version) return false;
    db.certs = db.certs.filter((c) => c.import_id !== 0);
    const counts = new Map();
    preset.items.forEach((x) => { const k = normalize(x.name); counts.set(k, (counts.get(k) || 0) + 1); });
    const aliasOf = (k) => db.aliases.find((a) => a.norm === k);
    for (const x of preset.items) {
      const plain = normalize(x.name); if (!plain) continue;
      const keyGu = plain + "@" + x.gu;
      let a = aliasOf(keyGu) || (counts.get(plain) === 1 ? aliasOf(plain) : null);
      let r = a ? this.rest(a.restaurant_id) : null;
      if (!r) {
        const t = now();
        r = { id: ++db.seq.restaurants, name: x.name, address: "", lat: null, lng: null, mx: null, my: null, walk_min: null,
          menu: "", memo: "", hidden: 0, origin: "공공데이터", created_at: t, updated_at: t, version: 1 };
        db.restaurants.push(r);
      }
      if (!aliasOf(keyGu)) db.aliases.push({ norm: keyGu, restaurant_id: r.id });
      if (counts.get(plain) === 1 && !aliasOf(plain)) db.aliases.push({ norm: plain, restaurant_id: r.id });
      if (r.origin === "공공데이터") { // 직접 고친 식당은 덮어쓰지 않음
        r.address = r.address || x.addr; r.menu = r.menu || x.menu;
        if (!has(r.lat) && has(x.lat)) { r.lat = x.lat; r.lng = x.lng; }
      }
      r.gu = x.gu; r.tel = r.tel || x.tel; r.cat = r.cat || x.cat;
      for (const c of x.certs) db.certs.push({ import_id: 0, restaurant_id: r.id, kind: c });
    }
    this.cleanupOrphans();
    db.presetVersion = preset.version;
    this.log("앱", "맛집 목록 반영", `${preset.region} ${preset.items.length}곳 (${preset.version})`);
    return true;
  };

  P.menuImport = function (b, actor) {
    const [header, rows] = readCsv(b64ToBytes(b.data));
    const items = parseMenu(header, rows, b.weekStart || null);
    if (!items.length) throw new ApiError(400, "식단표에서 메뉴를 찾지 못했습니다.");
    if (b.dryRun) return { items };
    const dates = [...new Set(items.map((x) => x.date))].sort();
    this.db.cafeteria_menu = this.db.cafeteria_menu.filter((x) => !dates.includes(x.date)).concat(items.map(clone));
    this.log(actor, "식단표 올리기", `${dates[0]} ~ ${dates[dates.length - 1]} (${dates.length}일)`);
    return { items };
  };
  P.menuRange = function (s, e) {
    return this.db.cafeteria_menu.filter((x) => x.date >= s && x.date <= e)
      .sort((a, b) => (a.date + a.course < b.date + b.course ? -1 : 1)).map(clone);
  };
  P.menuWeek = function (day) {
    const d = new Date((day || today()) + "T00:00:00");
    const mon = ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
    return this.menuRange(mon, addDays(mon, 6));
  };

  // ───────────── CSV 내보내기 ─────────────
  const csvSafe = (v) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : v);
  const csvCell = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const toCsv = (header, rows) => "﻿" + [header, ...rows].map((r) => r.map((x) => csvCell(csvSafe(x))).join(",")).join("\r\n") + "\r\n";
  const TYPE_KO = { cafeteria: "구내식당", outside: "외식" }, PAY_KO = { common: "공동비", personal: "개인 결제" };
  P.settleCsv = function (month) {
    const r = settle(this.members(), this.meals(), this.txns(), this.db.settings.guestPolicy, month);
    const head = ["팀장", ...(month ? ["이월"] : []), "입금", "개인 결제", "참석 횟수", "내 몫", "잔액"];
    const rows = r.rows.map((x) => [x.name, ...(month ? [x.carry] : []), x.deposit, x.personal, x.count, x.share, x.balance]);
    const f = r.fund;
    rows.push([], ["공동비 잔액", f.balance], ["총 입금", f.deposit], ["환급", f.refund], ["공동비 지출", f.commonSpent], ["개인 결제", f.personal]);
    return toCsv(head, rows);
  };
  P.mealsCsv = function (month) {
    const names = new Map(this.db.members.map((m) => [m.id, m.name]));
    const meals = this.meals().filter((m) => !month || m.date.startsWith(month)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
    const rows = meals.map((m) => [m.date, names.get(m.leaderId) || "", TYPE_KO[m.type], m.place, m.attendeeIds.map((a) => names.get(a) || "").join(", "),
      m.guests, m.attendeeIds.length + m.guests, m.amount, perPerson(m), PAY_KO[m.payMethod], m.payerId ? names.get(m.payerId) || "" : "", m.memo]);
    rows.push(["합계", "", "", "", "", "", "", meals.reduce((a, m) => a + m.amount, 0)]);
    return toCsv(["날짜", "밥반장", "구분", "식당", "참석자", "손님", "인원", "금액", "1인당", "결제 방식", "결제자", "메모"], rows);
  };

  // ───────────── 라우팅 (server.py _api, food.route) ─────────────
  const ok = (body) => ({ status: 200, body });
  P.handle = function (method, path, q, b, actor) {
    q = q || {}; b = b || {};
    const p = path.split("/").filter(Boolean);
    const id = p.length > 1 && /^\d+$/.test(p[1]) ? Number(p[1]) : null;
    const key = method + " " + (p[0] || "");
    const withState = (extra) => ok({ ...(extra || {}), state: this.state() });

    // 읽기
    if (key === "GET auth") return ok({ configured: true, loggedIn: true, local: true });
    if (key === "GET state") return ok(this.state());
    if (key === "GET stamp") return ok({ stamp: this.db.seq.logs });
    if (key === "GET settle") return ok(settle(this.members(), this.meals(), this.txns(), this.db.settings.guestPolicy, q.month || null));
    if (key === "GET stats") return ok(stats(this.meals(), Number(q.year) || new Date().getFullYear()));
    if (key === "GET logs") return ok([...this.db.logs].reverse().slice(0, 200));
    if (key === "GET backup") return { status: 200, body: JSON.stringify(this.backup()), ctype: "application/json", filename: `babbanjang-backup-${today()}.json` };
    if (key === "GET export") {
      const month = q.month || null, what = p[1] || "";
      if (what === "settle.csv") return { status: 200, body: this.settleCsv(month), ctype: "text/csv;charset=utf-8", filename: `babbanjang-settle-${month || "all"}.csv` };
      if (what === "meals.csv") return { status: 200, body: this.mealsCsv(month), ctype: "text/csv;charset=utf-8", filename: `babbanjang-meals-${month || "all"}.csv` };
      throw new ApiError(404, "없는 내보내기입니다.");
    }
    if (key === "GET menu") return ok({ items: q.week ? this.menuWeek(q.date) : this.menuRange(q.from || "0000", q.to || "9999") });
    if (key === "GET food" && !p[1]) return ok(this.foodState());

    // 쓰기
    const sub = p[1] || "", rid = p.length > 2 && /^\d+$/.test(p[2]) ? Number(p[2]) : null;
    let extra = {};
    if (key === "POST meals") extra.id = this.addMeal(b, actor);
    else if (key === "PUT meals" && id) this.updateMeal(id, b, actor);
    else if (key === "DELETE meals" && id) this.deleteMeal(id, q.version, actor);
    else if (key === "POST txns" && sub === "bulk") extra.count = this.bulkDeposit(b, actor);
    else if (key === "POST txns") this.addTxn(b, actor);
    else if (key === "PUT txns" && id) this.updateTxn(id, b, actor);
    else if (key === "DELETE txns" && id) this.deleteTxn(id, q.version, actor);
    else if (key === "POST rotation") this.rotation(b, actor);
    else if (key === "POST members" && sub === "reorder") this.reorder(b, actor);
    else if (key === "POST members") this.addMember(b, actor);
    else if (key === "PUT members" && id) this.updateMember(id, b, actor);
    else if (key === "DELETE members" && id) this.deleteMember(id, actor);
    else if (key === "PUT settings") this.updateSettings(b, actor);
    else if (key === "POST restore") this.restore(b, actor);
    else if (key === "POST reset") { if (b.confirm !== "초기화") throw new ApiError(400, "확인 문구가 맞지 않습니다."); this.reset(actor); }
    else if (key === "POST menu" && sub === "import") { extra = this.menuImport(b, actor); if (b.dryRun) return ok(extra); }
    else if (key === "DELETE menu") { this.db.cafeteria_menu = this.db.cafeteria_menu.filter((x) => x.date !== q.date); this.log(actor, "식단 삭제", q.date || ""); }
    else if (key === "POST food" && sub === "import" && p[2] === "preview") return ok(this.importPreview(b));
    else if (key === "POST food" && sub === "import") { extra = this.importCommit(b, actor); if (b.dryRun) return ok(extra); }
    else if (key === "DELETE food" && sub === "imports" && rid) this.deleteImport(rid, actor);
    else if (key === "POST food" && sub === "restaurants") extra.id = this.addRestaurant(b, actor);
    else if (key === "PUT food" && sub === "restaurants" && rid) this.updateRestaurant(rid, b, actor);
    else if (key === "DELETE food" && sub === "restaurants" && rid) this.deleteRestaurant(rid, actor);
    else if (key === "PUT food" && sub === "pin" && rid) this.setPin(rid, b, actor);
    else if (key === "POST food" && sub === "merge") this.mergeRestaurants(b, actor);
    else if (key === "PUT food" && sub === "youtube" && rid) this.setYoutube(rid, b, actor);
    else if (key === "PUT food" && sub === "rating" && rid) this.setRating(rid, b, actor);
    else if (key === "PUT food" && sub === "settings") this.updateFoodSettings(b, actor);
    else if (key === "POST food" && sub === "map") this.saveMap(b, actor);
    else if (key === "DELETE food" && sub === "map") this.deleteMap(actor);
    else throw new ApiError(404, "없는 기능입니다.");
    return { ...withState(extra), changed: true };
  };

  /** 실패하면 데이터를 원래대로 되돌리는 안전한 호출 */
  P.call = function (method, path, q, b, actor) {
    const snapshot = method === "GET" && path !== "food" ? null : JSON.stringify(this.db);
    try {
      return this.handle(method, path, q, b, actor);
    } catch (e) {
      if (snapshot) this.db = JSON.parse(snapshot);
      if (e instanceof ApiError) return { status: e.status, body: { error: e.message } };
      return { status: 500, body: { error: "오류가 발생했습니다: " + e.message } };
    }
  };

  const api = { GU_LIST, Store, ApiError, emptyDb, normalize, readCsv, parseMenu, parseDate, settle, mealShares, nextAfter, currentLeader,
    upcoming, nextLeaderAfterNewMeal, stats, score, walkMinutes, pinPos, aggregateGov, collectCert, guessMapping, fundBalance };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BB = api;
})(typeof window !== "undefined" ? window : globalThis);

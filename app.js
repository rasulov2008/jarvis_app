/* Jarvis · Учёба — Telegram Mini App v4 (Deep Graphite Dark UI + Single-Request Dashboard + ZIP Download) */
"use strict";

// ---------------------------------------------------------------- utilities
const tg = typeof window !== "undefined" ? window.Telegram && window.Telegram.WebApp : null;
const params = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
const API = (typeof window !== "undefined" && typeof window.resolveApiUrl === "function") ? window.resolveApiUrl(params.get("api")) : "";
const DEMO = params.has("demo") || !(tg && tg.initData);

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const WD = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const WD_FULL = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const MON_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parseISO = (s) => { const [y, m, d] = String(s || "2026-12-11").slice(0, 10).split("-").map(Number); return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1)); };
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
const dm = (s) => `${String(s || "").slice(8, 10)}.${String(s || "").slice(5, 7)}`;
const dayMonth = (s) => { const d = parseISO(s); return `${d.getUTCDate()} ${MON_GEN[d.getUTCMonth()]}`; };
const fullDate = (s) => { const d = parseISO(s); return `${d.getUTCDate()} ${MON_GEN[d.getUTCMonth()]} ${d.getUTCFullYear()} г.`; };
const toMin = (t) => { const [h, m] = String(t || "0:0").split(":"); return Number(h) * 60 + Number(m); };
const num = (x) => (x == null ? "—" : Number.isInteger(+x) ? String(+x) : (+x).toFixed(1).replace(/\.0$/, ""));
const money = (x) => (x == null ? "—" : Math.round(+x).toLocaleString("ru-RU").replace(/\u00a0/g, " "));
const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
const pairsWord = (n) => `${n} ${plural(n, "пара", "пары", "пар")}`;
const hoursWord = (n) => `${num(n)} ${plural(Math.round(Number(n) || 0), "час", "часа", "часов")}`;
const semNo = (code) => Number(code) - 10;
const sizeKb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`);

const ALL_SEM_CODES = ["11", "12", "13", "14", "15", "16", "17", "18"];
function normalizeSemesters(sems) {
  const cur = String((sems && sems.current) || S.curSem || "13");
  const raw = (sems && Array.isArray(sems.codes) ? sems.codes : []).map(String);
  const codes = Array.from(new Set([...ALL_SEM_CODES, ...raw]))
    .filter((c) => Number(c) >= 11 && Number(c) <= 18)
    .sort((a, b) => Number(a) - Number(b));
  return { codes, current: cur };
}

function nowTk() {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const g = (t) => Number(p.find((x) => x.type === t).value);
  return { iso: `${g("year")}-${pad(g("month"))}-${pad(g("day"))}`, min: (g("hour") % 24) * 60 + g("minute") };
}
// Подпись «обновлено» сверху справа: время, когда бот в последний раз реально получил данные от HEMIS
// (updated_at с сервера); если сервер его не прислал — время последней загрузки этого экрана в приложении.
function updatedLabel(data, path) {
  let ms = null;
  if (data && data.updated_at) { const t = Date.parse(data.updated_at); if (!Number.isNaN(t)) ms = t; }
  if (ms == null && path) { const e = cget(path); if (e && e.t) ms = e.t; }
  if (ms == null) return "";
  const fmt = (d) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
    const g = (t) => p.find((x) => x.type === t).value;
    return { dm: `${g("day")}.${g("month")}`, hm: `${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}` };
  };
  const a = fmt(new Date(ms)), n = fmt(new Date());
  return a.dm === n.dm ? a.hm : `${a.dm} ${a.hm}`;
}
const mondayOf = (offset) => { const b = parseISO(nowTk().iso); return iso(addDays(b, -((b.getUTCDay() + 6) % 7) + 7 * offset)); };

function minutesLeft(deadline) {
  if (!deadline) return null;
  const now = nowTk(), dayDiff = Math.round((parseISO(deadline.slice(0, 10)) - parseISO(now.iso)) / 864e5);
  return dayDiff * 1440 + toMin(deadline.slice(11)) - now.min;
}
function leftLabel(m) {
  const a = Math.abs(m), t = a < 60 ? `${a} мин` : a < 2880 ? `${Math.floor(a / 60)} ч` : `${Math.floor(a / 1440)} дн.`;
  return m < 0 ? `просрочено ${t}` : `через ${t}`;
}

function liveBar(l, now) {
  const a = toMin(l.start), b = toMin(l.end), m = Math.max(a, Math.min(b, now));
  const p = Math.round(((m - a) / Math.max(b - a, 1)) * 100);
  return `<div class="live-track" role="progressbar" aria-valuenow="${p}"><i style="width:${p}%"></i><em style="left:${p}%"></em></div><div class="live-labels"><span>Прошло ${m - a} мин</span><span>Осталось ${b - m} мин</span></div>`;
}

// ---------------------------------------------------------------- SVG Icons
const ICON = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  study: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>',
  cabinet: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.2-4 4.5-6 8-6s6.8 2 8 6"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-3.5 3.8-5.5 7-5.5s6 2 7 5.5"/>',
  coffee: '<g transform="translate(0 -2.5)"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/></g>',
  award: '<circle cx="12" cy="8" r="5"/><path d="M8.5 12.5 7 21l5-2.5L17 21l-1.5-8.5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m9 12 2 2 4-4"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 7h6"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  zip: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  wallet: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 9h18M16 14h2"/>',
  bell: '<g transform="translate(0 -1)"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/></g>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2h6v4H9zM9 11h6M9 15h4"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2 2 9.3l6.9-1z"/>',
  flag: '<path d="M4 21V4m0 0h12l-2 5 2 5H4"/>',
  pin: '<path d="M12 17v5M8 3h8l-1 6 3 4v2H6v-2l3-4z"/>',
  cloud: '<path d="M17.5 19H7a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 9a4 4 0 0 1-.5 10z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-4 4-2-2-7 7"/>',
  video: '<rect x="3" y="6" width="14" height="12" rx="2.5"/><path d="m17 10 4-2.5v9L17 14"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.8 12.2 8.7-8.7M16 7l2.5 2.5M18.5 4.5 21 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8.2 8 9.5 4.6-1.3 8-4.5 8-9.5V6z"/>',
};
const ico = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name] || ICON.home}</svg>`;

// ---------------------------------------------------------------- state & cache
const TABS = [
  { id: "home", label: "Главная", icon: "home" },
  { id: "schedule", label: "Расписание", icon: "calendar" },
  { id: "study", label: "Учёба", icon: "study" },
  { id: "cloud", label: "Облако", icon: "cloud" },
  { id: "cabinet", label: "Кабинет", icon: "cabinet" },
];

const S = {
  tab: "home",       // home | schedule | study | cabinet
  sub: null,         // null | gpa | nb | grades | exams | tasks | resources | subject_detail | settings
  curSem: "13",
  sem: {},           // per-screen selected semester code
  week: 0,
  day: null,
  nbSubj: "all",
  examTab: null,
  taskTab: "issued",
  taskSubj: "all",
  taskSoon: false,
  taskItem: null,
  resKind: "all",
  notifBranch: "bot",
  subj: null,        // { id, name, credit, load, kind }
  cloudFilter: "all",
  linkKind: "all",
  cloudQuery: "",
  open: new Set(),
};

// RAM-only state for Защищённая папка (NEVER persisted in localStorage / cset)
const VAULT = { space: "main", token: null, configured: false, unlocked: false, items: [], q: "", loaded: false };
const thumbUrls = new Map();
const SKELETON = '<div class="skel" style="height:82px"></div><div class="skel" style="height:124px"></div><div class="skel" style="height:90px"></div>';

const TTL = {
  dashboard: 10 * 60e3,
  schedule: 10 * 60e3,
  nb: 30 * 60e3,
  exams: 3 * 3600e3,
  grades: 60 * 60e3,
  tasks: 30 * 60e3,
  resources: 3 * 3600e3,
  contract: 6 * 3600e3,
  cloud: 60e3,
  settings: 0,
};
const LS = "jv3:";
try { localStorage.removeItem(LS + "cloud"); } catch (e) {}
const mem = new Map();
const inflight = new Map();

const DEFAULT_NOTIF_PREFS = {
  bot_morning_time: "06:00",
  bot_evening_time: "23:00",
  bot_quiet_hours: "23:30-05:50",
  hemis_morning_time: "06:30",
  hemis_prep_time: "16:00",
  hemis_before_min: "10",
  hemis_poll_freq: "20m_540_2300",
  hemis_deadline_freq: "standard",
  hemis_poll_paused: "0",
  hemis_poll_schedule: "1",
  hemis_poll_nb: "1",
  hemis_poll_tasks: "1",
  hemis_poll_grades: "1",
  hemis_poll_exams: "1",
};

function getNotifPrefs(serverPrefs) {
  let saved = {};
  try { saved = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(LS + "notif_prefs")) || "{}") || {}; } catch (e) {}
  return { ...DEFAULT_NOTIF_PREFS, ...saved, ...(serverPrefs || {}) };
}
function saveNotifPref(key, val) {
  let saved = {};
  try { saved = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(LS + "notif_prefs")) || "{}") || {}; } catch (e) {}
  saved[key] = String(val);
  const c = cget("settings");
  if (c && c.data && c.data.prefs) c.data.prefs[key] = String(val);
  try { if (typeof localStorage !== "undefined") localStorage.setItem(LS + "notif_prefs", JSON.stringify(saved)); } catch (e) {}
}

function cget(key) {
  let e = mem.get(key);
  if (!e) {
    try {
      const raw = typeof localStorage !== "undefined" && localStorage.getItem(LS + key);
      if (raw) { e = JSON.parse(raw); mem.set(key, e); }
    } catch (err) {}
  }
  return e;
}
function cset(key, data) {
  const e = { t: Date.now(), data };
  mem.set(key, e);
  if (key === "cloud") return;
  const write = () => localStorage.setItem(LS + key, JSON.stringify(e));
  try { write(); } catch (err) {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(LS) && !["jv3:theme", "jv3:notif_prefs"].includes(k))
        .forEach((k) => localStorage.removeItem(k));
      write();
    } catch (err2) {}
  }
}

let reqId = 0;

// ---------------------------------------------------------------- network
async function request(method, path, body, force, timeoutMs = 18000) {
  if (DEMO) return demoApi(path, method, body);
  if (!API) throw { kind: "noapi" };

  if (method === "GET" && !force && path === "dashboard" && typeof window !== "undefined" && window.__BOOT_DASH__) {
    const boot = window.__BOOT_DASH__;
    window.__BOOT_DASH__ = null;
    const pre = await boot;
    if (pre) return pre;
  }

  const dedupKey = method === "GET" && !force ? path : null;
  if (dedupKey && inflight.has(dedupKey)) return inflight.get(dedupKey);

  const url = `${API}/api/${path}${force ? (path.includes("?") ? "&" : "?") + "r=1" : ""}`;
  const headers = { "X-Telegram-Init-Data": tg.initData };
  if (path.startsWith("vault/") && VAULT.token) headers["X-Vault-Token"] = VAULT.token;
  if (path.startsWith("vault/")) headers["X-Vault-Space"] = VAULT.space;
  if (body) headers["Content-Type"] = "application/json";

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  const p = (async () => {
    let res;
    try {
      res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal });
    } catch (e) {
      throw { kind: "network" };
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw { kind: res.status === 401 ? "unauthorized" : res.status === 404 ? "not_found" : (j.error || "http"), message: j.message, status: res.status };
    }
    return res.json();
  })();

  if (dedupKey) {
    inflight.set(dedupKey, p);
    p.finally(() => inflight.delete(dedupKey));
  }
  return p;
}
const api = (path, force) => request("GET", path, null, force);
const post = (path, body, timeoutMs) => request("POST", path, body, false, timeoutMs);

function hydrateDashboard(d) {
  if (!d) return;
  if (d.semesters && d.semesters.current) S.curSem = String(d.semesters.current);
  for (const k of ["schedule", "tasks", "nb", "grades", "exams"]) {
    if (d[k] && typeof d[k] === "object" && d.updated_at && !d[k].updated_at) d[k].updated_at = d.updated_at;
  }
  cset("dashboard", d);
  if (d.schedule) cset(`schedule?week=0&m=${mondayOf(0)}`, d.schedule);
  if (d.tasks) cset("tasks", d.tasks);
  if (d.nb) cset("nb", d.nb);
  if (d.grades) cset("grades", d.grades);
  if (d.exams) cset("exams", d.exams);
  if (d.contract) cset("contract", d.contract);
}

// ---------------------------------------------------------------- routing helpers
const activeScreen = () => S.sub || S.tab;
const activeSemFor = () => String(S.sem.all || S.curSem || "13");

function pathFor(id) {
  const sem = S.sem.all;
  const sq = sem && sem !== S.curSem ? `?semester=${sem}` : "";
  switch (id) {
    case "home": return "dashboard";
    case "schedule": return `schedule?week=${S.week}&m=${mondayOf(S.week)}`;
    case "study": case "gpa": case "grades": return `grades${sq}`;
    case "nb": return `nb${sq}`;
    case "exams": return `exams${sq}`;
    case "tasks": return `tasks${sq}`;
    case "task_detail": return null;
    case "resources": return `resources${sq}`;
    case "subject_detail": return S.subj ? `resources?semester=${activeSemFor("study")}&subject=${S.subj.id}` : "resources";
    case "cloud": return "cloud";
    case "vault": return null;
    case "cabinet": return "contract";
    case "settings": return "settings";
    default: return null;
  }
}

const ttlOf = (id) => {
  if (id === "home") return TTL.dashboard;
  if (id === "study" || id === "gpa") return TTL.grades;
  if (id === "subject_detail") return TTL.resources;
  if (id === "cabinet") return TTL.contract;
  return TTL[id] ?? 0;
};

// ---------------------------------------------------------------- shared UI helpers
const emptyBox = (iconName, title, text, ctaHtml = "") =>
  `<div class="card empty-box"><div class="empty-ico">${ico(iconName)}</div><b>${esc(title)}</b>${text ? `<p>${esc(text)}</p>` : ""}${ctaHtml}</div>`;

const seg = (items, active, action) =>
  `<div class="seg">${items.map(([k, t, sub]) =>
    `<button class="${k === active ? "on" : ""}" data-a="${esc(action)}" data-k="${esc(k)}">${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ""}</button>`
  ).join("")}</div>`;

const fileList = (files) => files && files.length
  ? `<div class="files">${files.map((f) => `<div class="file">${ico("file")}<span>${esc(f.name)}</span><small>${sizeKb(f.size)}</small></div>`).join("")}</div>`
  : "";

const typeBadgeClass = (t) => {
  const x = (t || "").toLowerCase();
  if (x.includes("лек") || x.includes("lec") || x.includes("ma'ruza")) return "badge-lec";
  if (x.includes("сем") || x.includes("sem")) return "badge-sem";
  if (x.includes("лаб") || x.includes("lab")) return "badge-lab";
  return "badge-prac";
};

const isIssued = (t) => (t.issued != null ? t.issued : t.status_code ? t.status_code === "11" : !t.graded && !t.sent_at);
const TASK_TABS_ORDER = ["issued", "submitted", "graded"];
const taskGroup = (t) => (t.graded ? "graded" : t.submitted || (!t.issued && t.sent_at) ? "submitted" : "issued");
const grade5 = (pct) => (pct == null ? null : pct >= 86 ? 5 : pct >= 71 ? 4 : pct >= 55 ? 3 : 2);

function userProfile() {
  const u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
  const first = (u && u.first_name) || (DEMO ? "ABDURASUL" : "");
  const initial = first ? first.trim().slice(0, 1).toUpperCase() : "J";
  return { name: first, photo: u && u.photo_url ? u.photo_url : "", initial };
}

const picker = (key, names, val) => names.length > 1
  ? `<select class="picker" data-sel="${key}" aria-label="Предмет"><option value="all">Все предметы</option>${names.map((n) => `<option value="${esc(n)}"${n === val ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`
  : "";

// ---------------------------------------------------------------- Screen 1: Главная (Home)
function renderHome(d) {
  const sched = (d && d.schedule) || (cget(`schedule?week=0&m=${mondayOf(0)}`) || {}).data;
  const tasks = (d && d.tasks) || (cget("tasks") || {}).data;
  const nb = (d && d.nb) || (cget("nb") || {}).data;
  const grades = (d && d.grades) || (cget("grades") || {}).data;
  const exams = (d && d.exams) || (cget("exams") || {}).data;
  const contract = (d && d.contract) || (cget("contract") || {}).data;

  // 1. 3 Metrics Strip: GPA | Пропуски | Контракт
  const gpaVal = (contract && contract.gpa != null && contract.gpa !== "")
    ? contract.gpa
    : (grades && grades.perf && grades.perf.gpa_calc != null ? grades.perf.gpa_calc : "—");

  const nbRep = (nb && nb.report) || {};
  const nbUnexc = Number(nbRep.total_hours || 0);
  const nbExc = Number(nbRep.excused_total || 0);
  const nbTotal = nbUnexc + nbExc;
  const nbRows = Array.isArray(nbRep.rows) ? nbRep.rows : [];
  const nbTone = nbRows.some((r) => r.status === "fail") ? "bad" : nbRows.some((r) => r.status === "warn") ? "warn" : "";

  const paidPct = contract && contract.paid_pct != null ? Math.min(100, Math.round(contract.paid_pct)) : null;

  const metricsHtml = `<div class="metrics-bar">
    <button class="metric-cell" data-a="open" data-sub="gpa">
      <span class="metric-lbl">${ico("award")}GPA</span>
      <span class="metric-val">${esc(gpaVal)}</span>
    </button>
    <button class="metric-cell" data-a="open" data-sub="nb">
      <span class="metric-lbl">${ico("clock")}Пропуски</span>
      <span class="metric-val ${nbTone}">${nb ? esc(hoursWord(nbTotal)) : "—"}</span>
    </button>
    <button class="metric-cell" data-a="tab" data-tab="cabinet">
      <span class="metric-lbl">${ico("wallet")}Контракт</span>
      <span class="metric-val ok">${paidPct != null ? `${paidPct}%` : "—"}</span>
      ${paidPct != null ? `<span class="metric-prog"><i style="width:${paidPct}%"></i></span>` : ""}
    </button>
  </div>`;

  // 2. Следующая пара
  const now = nowTk(), today = now.iso;
  const nextWk = (cget(`schedule?week=1&m=${mondayOf(1)}`) || {}).data;
  const lessons = [...((sched && sched.lessons) || []), ...((nextWk && nextWk.lessons) || [])].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const todayLessons = lessons.filter((l) => l.date === today);
  const live = todayLessons.find((l) => now.min >= toMin(l.start) && now.min < toMin(l.end));
  const nextToday = todayLessons.find((l) => toMin(l.start) > now.min);
  const nextFuture = !live && !nextToday ? lessons.find((l) => l.date > today) : null;

  let nextHtml = `<div class="section-hd"><h2>${live ? "Идёт сейчас" : "Следующая пара"}</h2></div>`;
  const target = live || nextToday || nextFuture;
  if (target) {
    const isLive = Boolean(live);
    const dObj = parseISO(target.date);
    const dayLbl = target.date === today ? "Сегодня" : WD_FULL[(dObj.getUTCDay() + 6) % 7];
    const metaBits = [target.room, target.building, target.type].filter(Boolean).join(" · ");
    const prog = isLive ? liveBar(target, now.min) : "";
    nextHtml += `<div class="next-card ${isLive ? "live" : ""}" data-a="tab" data-tab="schedule" role="button">
      <div class="next-top">
        <span class="next-top-l">${isLive ? '<span class="live-dot"></span>' : ico("clock")}<span>${esc(dayLbl)}, ${esc(target.start)}</span></span>
        <span class="tnum">${esc(target.start)}–${esc(target.end)}</span>
      </div>
      <div class="next-subject">${esc(target.subject)}</div>
      ${metaBits ? `<div class="next-meta">${ico("pin")}<span>${esc(metaBits)}</span></div>` : ""}
      ${prog}
    </div>`;
  } else {
    nextHtml += `<div class="event-card" data-a="tab" data-tab="schedule" role="button">
      <div class="ico-box blue">${ico("calendar")}</div>
      <div class="grow"><span class="event-title">На этой неделе пар больше нет</span><span class="event-sub">Откройте расписание, чтобы посмотреть следующую неделю</span></div>
    </div>`;
  }

  // 3. Сегодня (дедлайны)
  const activeTasks = ((tasks && tasks.tasks) || [])
    .filter((t) => isIssued(t) && !t.overdue)
    .map((t) => ({ ...t, mLeft: minutesLeft(t.deadline) }))
    .filter((t) => t.mLeft == null || t.mLeft >= 0)
    .sort((a, b) => (a.mLeft ?? 9e9) - (b.mLeft ?? 9e9));

  let todayHtml = `<div class="section-hd"><h2>Дедлайны</h2><span class="small muted">${esc(dayMonth(today))}</span></div>`;
  if (!activeTasks.length) {
    todayHtml += `<button class="event-card" data-a="open" data-sub="tasks">
      <div class="ico-box ok">${ico("check")}</div>
      <div class="grow">
        <span class="event-title">Ближайших сроков нет</span>
        <span class="event-sub">Можете отдохнуть — все задания в порядке</span>
      </div>
    </button>`;
  } else {
    todayHtml += activeTasks.slice(0, 2).map((t) => {
      const urgent = t.mLeft != null && t.mLeft < 2880;
      return `<button class="event-card" data-a="open" data-sub="tasks">
        <div class="ico-box ${urgent ? "warn" : "blue"}">${ico("clipboard")}</div>
        <div class="grow" style="min-width:0">
          <span class="event-title trunc">${esc(t.title)}</span>
          <span class="event-sub trunc">${esc(t.subject)}</span>
        </div>
        <div class="event-right">
          <span class="pill ${urgent ? "warn" : "blue"}">${t.mLeft != null ? esc(leftLabel(t.mLeft)) : "Выдано"}</span>
        </div>
      </button>`;
    }).join("");
  }

  // 4. Новое (свежие пропуски, оценки или ближайший экзамен)
  const freshItems = [];
  const allAbs = [];
  nbRows.forEach((row) => {
    (row.records || []).forEach((rec) => {
      allAbs.push({ subject: row.subject, date: rec.date, hours: rec.unexcused_h || 2, type: rec.type, excused: false });
    });
  });
  allAbs.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  allAbs.slice(0, 1).forEach((a) => {
    const dateLbl = a.date === today ? "Сегодня" : dayMonth(a.date);
    freshItems.push(`<button class="event-card" data-a="open" data-sub="nb">
      <div class="ico-box bad">${ico("alert")}</div>
      <div class="grow" style="min-width:0">
        <span class="event-title trunc">${esc(a.subject)}</span>
        <span class="event-sub">Пропуск · без причины</span>
      </div>
      <div class="event-right">
        <b>${esc(hoursWord(a.hours))}</b>
        <span>${esc(dateLbl)}</span>
      </div>
    </button>`);
  });

  const upExams = ((exams && exams.exams) || []).filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  if (upExams.length) {
    const ex = upExams[0];
    const diff = Math.round((parseISO(ex.date) - parseISO(today)) / 864e5);
    if (diff <= 14) {
      freshItems.push(`<button class="event-card" data-a="open" data-sub="exams">
        <div class="ico-box warn">${ico("calendar")}</div>
        <div class="grow" style="min-width:0">
          <span class="event-title trunc">${esc(ex.subject)}</span>
          <span class="event-sub">${esc(ex.kind || "Контроль")}${ex.room ? ` · ауд. ${esc(ex.room)}` : ""}</span>
        </div>
        <div class="event-right">
          <b>${diff === 0 ? "Сегодня" : diff === 1 ? "Завтра" : `через ${diff} дн.`}</b>
          <span>${esc(ex.start)}</span>
        </div>
      </button>`);
    }
  }

  let newHtml = "";
  if (freshItems.length) {
    newHtml = `<div class="section-hd"><h2>Новое</h2></div>` + freshItems.join("");
  }

  return nextHtml + metricsHtml + todayHtml + newHtml;
}

// ---------------------------------------------------------------- Screen 2: Расписание (Schedule)
function lessonState(l, isToday, nowMin) {
  if (!isToday) return { state: "future", pct: 0 };
  const a = toMin(l.start), b = toMin(l.end);
  if (nowMin >= b) return { state: "past", pct: 100 };
  if (nowMin >= a) return { state: "now", pct: Math.max(3, Math.min(100, Math.round(((nowMin - a) / Math.max(b - a, 1)) * 100))) };
  return { state: "future", pct: 0 };
}

function renderSchedule(d) {
  const mon = parseISO((d && d.monday) || mondayOf(S.week));
  const now = nowTk(), today = now.iso;
  const allLessons = (d && d.lessons) || [];
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dayIso = iso(addDays(mon, i));
    days.push({
      iso: dayIso,
      i,
      lessons: allLessons.filter((l) => l.date === dayIso).sort((a, b) => toMin(a.start) - toMin(b.start)),
    });
  }

  const showSunday = days[6].lessons.length > 0;
  const visibleDays = showSunday ? days : days.slice(0, 6);

  if (!S.day || !days.some((x) => x.iso === S.day)) {
    const todayInWeek = days.find((x) => x.iso === today);
    S.day = todayInWeek ? todayInWeek.iso : (visibleDays.find((x) => x.lessons.length) || visibleDays[0]).iso;
  }

  const stripHtml = `<div class="day-strip ${showSunday ? "seven" : ""}">${visibleDays.map((x) => {
    const dotCount = Math.min(4, x.lessons.length);
    const dots = dotCount ? "<i></i>".repeat(dotCount) : "";
    return `<button class="day-pill ${x.iso === S.day ? "sel" : ""} ${x.iso === today ? "today" : ""}" data-a="day" data-day="${x.iso}">
      <span class="wd">${WD[x.i]}</span>
      <span class="dn">${Number(x.iso.slice(8))}</span>
      <span class="day-dots">${dots}</span>
    </button>`;
  }).join("")}</div>`;

  const satIso = days[5].iso;
  const weekBar = `<div class="week-bar">
    <button class="week-nav" data-a="week" data-dir="-1" ${S.week > -8 ? "" : "disabled"} aria-label="Предыдущая неделя">${ico("left")}</button>
    <button class="week-label" data-a="weekreset">${esc(dayMonth(days[0].iso))} – ${esc(dayMonth(satIso))}</button>
    <button class="week-nav" data-a="week" data-dir="1" ${S.week < 8 ? "" : "disabled"} aria-label="Следующая неделя">${ico("right")}</button>
  </div>`;

  if (d && d.published === false) {
    return weekBar + stripHtml + emptyBox("calendar", "Неделя не опубликована", "Университет пока не выложил расписание на эту неделю.");
  }

  const cur = days.find((x) => x.iso === S.day) || days[0];
  const lessons = cur.lessons;
  const isToday = cur.iso === today;
  const dayHeader = `<div class="day-head">
    <div>
      <h2>${WD_FULL[cur.i]}</h2>
      <div class="sub">${esc(dayMonth(cur.iso))}${lessons.length ? ` · ${pairsWord(lessons.length)}` : " · Выходной"}</div>
    </div>
  </div>`;

  if (!lessons.length) {
    const isSun = cur.i === 6;
    const jumpBtn = isSun
      ? `<button class="btn sm tonal" data-a="week" data-dir="1">Расписание на понедельник →</button>`
      : "";
    return weekBar + stripHtml + dayHeader + emptyBox("coffee", isSun ? "Воскресенье — выходной" : "В этот день пар нет", "Можно отдохнуть, закрыть задания или подготовиться к семинарам.", jumpBtn);
  }

  let bodyHtml = "";
  lessons.forEach((l, idx) => {
    // Break pill between consecutive lessons
    if (idx > 0) {
      const prev = lessons[idx - 1];
      const gap = toMin(l.start) - toMin(prev.end);
      if (gap > 0) {
        bodyHtml += `<div class="break-pill">${ico("coffee")}<span>Перерыв ${gap} мин (${esc(prev.end)} — ${esc(l.start)})</span></div>`;
      }
    }

    const st = lessonState(l, isToday, now.min);
    const key = `l_${l.date}_${l.start}_${idx}`;
    const open = S.open.has(key);
    const pairNo = (String(l.pair || "").match(/\d+/) || [String(idx + 1)])[0];
    const place = [l.room, l.building].filter(Boolean).join(" · ");
    const dur = toMin(l.end) - toMin(l.start);
    const extraRows = [
      ["Длительность", dur > 0 ? `${dur} мин` : ""],
      ["Группа", l.group],
      ["Корпус", l.building],
    ].filter(([, v]) => v);

    bodyHtml += `<div class="lesson-card ${st.state}" data-a="toggle" data-key="${esc(key)}" role="button">
      <div class="lesson-top">
        <span>${esc(pairNo)} пара${st.state === "now" ? ' · <b style="color:var(--blue)">Идёт сейчас</b>' : ""}</span>
        <span class="lesson-time">${ico("clock")}${esc(l.start)} – ${esc(l.end)}</span>
      </div>
      <div class="lesson-title">${esc(l.subject)}</div>
      <div class="lesson-meta">
        ${l.type ? `<span class="pill ${typeBadgeClass(l.type)}">${esc(l.type)}</span>` : ""}
        ${l.teacher ? `<span class="lesson-meta-item trunc">${ico("user")}<span class="trunc">${esc(l.teacher)}</span></span>` : ""}
      </div>
      ${place ? `<div class="lesson-room">${ico("pin")}<span>${esc(place)}</span></div>` : ""}
      ${st.state === "now" ? liveBar(l, now.min) : ""}
      ${extraRows.length ? `<dl class="lesson-extra detail" ${open ? "" : "hidden"}>${extraRows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
    </div>`;
  });

  return weekBar + stripHtml + dayHeader + bodyHtml;
}

// ---------------------------------------------------------------- Screen 3: Учёба (Study Hub + Subjects)
const STUDY_TILES = [
  { sub: "gpa", title: "GPA", desc: "Средний балл и рейтинг", icon: "award", color: "c-amber" },
  { sub: "nb", title: "Посещаемость", desc: "Пропуски (НБ) и лимиты", icon: "clock", color: "c-blue" },
  { sub: "grades", title: "Успеваемость", desc: "Баллы по предметам", icon: "chart", color: "c-ok" },
  { sub: "exams", title: "Контроль", desc: "Промежуточный и сессия", icon: "calendar", color: "c-cyan" },
  { sub: "tasks", title: "Задания", desc: "Сроки сдачи и оценки", icon: "clipboard", color: "c-violet" },
  { sub: "resources", title: "Материалы", desc: "Лекции, файлы и ZIP", icon: "book", color: "c-rose" },
];

function renderStudy(d) {
  const p = (d && d.perf) || { subjects: [] };
  const subjects = p.subjects || [];

  const gridHtml = `<div class="study-grid">${STUDY_TILES.map((t) =>
    `<button class="study-tile" data-a="open" data-sub="${t.sub}">
      <div><b>${t.title}</b><span>${t.desc}</span></div>
      <span class="tile-ico ${t.color}">${ico(t.icon)}</span>
    </button>`
  ).join("")}</div>`;

  let subjHtml = `<div class="section-hd"><h2>Предметы</h2><span class="small muted">${subjects.length} ${plural(subjects.length, "предмет", "предмета", "предметов")}</span></div>`;
  if (!subjects.length) {
    subjHtml += emptyBox("book", "Предметов пока нет", "Выберите другой семестр или обновите данные.");
  } else {
    subjHtml += subjects.map((s) => `<button class="subj-card" data-a="opensubj" data-id="${esc(s.id)}" data-name="${esc(s.name)}" data-credit="${s.credit || 0}" data-load="${s.load || 0}" data-kind="${esc(s.kind || "")}">
      <div class="grow" style="min-width:0">
        <div class="subj-name">${esc(s.name)}</div>
        <div class="chips">
          ${s.kind ? `<span class="pill">${esc(s.kind)}</span>` : ""}
          <span class="pill">${s.credit || 0} ${plural(s.credit || 0, "кредит", "кредита", "кредитов")}</span>
        </div>
        ${s.load ? `<div class="subj-hours">${s.load} ${plural(s.load, "час", "часа", "часов")}</div>` : ""}
      </div>
      <span class="muted">${ico("right")}</span>
    </button>`).join("");
  }

  return gridHtml + subjHtml;
}

// ---------------------------------------------------------------- Sub-screen: Subject Detail + ZIP Download
function renderSubjectDetail(d) {
  const subj = S.subj || { id: "", name: "Предмет", credit: 0, load: 0, kind: "" };
  const sem = activeSemFor("study");
  const list = (d && d.resources) || [];
  const totalFiles = list.reduce((acc, r) => acc + (r.files_count || 0), 0);

  const infoBits = [
    subj.kind,
    subj.credit ? `${subj.credit} ${plural(subj.credit, "кредит", "кредита", "кредитов")}` : "",
    subj.load ? `${subj.load} ч` : "",
  ].filter(Boolean);

  const headerCard = `<div class="card">
    <div class="between" style="align-items:flex-start">
      <div class="grow">
        <b style="font-size:17px;display:block;line-height:1.25">${esc(subj.name)}</b>
        ${infoBits.length ? `<div class="small muted" style="margin-top:4px">${esc(infoBits.join(" · "))}</div>` : ""}
      </div>
      <span class="pill blue">${totalFiles} ${plural(totalFiles, "файл", "файла", "файлов")}</span>
    </div>
    ${totalFiles > 0 ? `<div class="btn-row" style="margin-top:14px">
      <button class="btn" data-a="zipdl" data-id="${esc(subj.id)}" data-sem="${esc(sem)}">${ico("zip")}Скачать все (.zip)</button>
      <button class="btn tonal" style="flex:0 0 auto;padding:0 14px" data-a="zipsend" data-id="${esc(subj.id)}" data-sem="${esc(sem)}" aria-label="Отправить ZIP в чат">${ico("send")}В чат</button>
    </div>` : ""}
  </div>`;

  if (!list.length) {
    return headerCard + emptyBox("book", "Материалов пока нет", "Преподаватель ещё не загрузил файлы по этому предмету в HEMIS.");
  }

  const kinds = [...new Set(list.map((r) => r.kind).filter(Boolean))];
  if (S.resKind !== "all" && !kinds.includes(S.resKind)) S.resKind = "all";
  const filterHtml = kinds.length > 1
    ? seg([["all", "Все", String(list.length)], ...kinds.map((k) => [k, k, String(list.filter((r) => r.kind === k).length)])], S.resKind, "reskind")
    : "";

  const shown = S.resKind === "all" ? list : list.filter((r) => r.kind === S.resKind);
  const itemsHtml = shown.map((r) => {
    const key = `r_${r.id}`, open = S.open.has(key);
    const subItems = (r.items || []).map((it) =>
      `${it.url ? `<div class="file">${ico("link")}<span><a class="link" data-a="link" data-url="${esc(it.url)}">${esc(it.comment || it.type || it.url)}</a></span></div>` : ""}${fileList(it.files)}`
    ).join("");
    return `<div class="card tap" data-a="toggle" data-key="${esc(key)}">
      <div class="between" style="align-items:flex-start">
        <b class="grow" style="font-size:15px">${esc(r.title)}</b>
        ${r.files_count ? `<span class="pill">${r.files_count} ф.</span>` : ""}
      </div>
      <div class="chips" style="margin-top:8px">
        ${r.kind ? `<span class="pill ${typeBadgeClass(r.kind)}">${esc(r.kind)}</span>` : ""}
        ${(r.languages || []).map((lg) => `<span class="pill">${esc(lg)}</span>`).join("")}
      </div>
      <div class="detail" ${open ? "" : "hidden"}>
        ${r.teacher ? `<div class="lesson-meta-item muted small" style="margin-bottom:8px">${ico("user")}<span>${esc(r.teacher)}</span></div>` : ""}
        ${r.comment && r.comment.length > 3 ? `<p>${esc(r.comment)}</p>` : ""}
        ${subItems}
        ${r.files_count ? `<button class="btn sm tonal block" data-a="send" data-type="resource" data-id="${esc(r.id)}" data-subject="${esc(subj.id)}" data-semester="${esc(sem)}">${ico("send")}Прислать тему в чат</button>` : ""}
      </div>
    </div>`;
  }).join("");

  return headerCard + filterHtml + itemsHtml;
}

// ---------------------------------------------------------------- Sub-screen: GPA
function renderGpa(d) {
  const p = (d && d.perf) || { subjects: [], credits: 0 };
  const contract = (cget("contract") || {}).data;
  const gpa = p.gpa_calc != null ? Number(p.gpa_calc).toFixed(2) : (activeSemFor() === S.curSem && contract && contract.gpa != null ? Number(contract.gpa).toFixed(2) : "—");
  const ok = gpa !== "—" && Number(gpa) >= 2.4;

  const summary = `<div class="card">
    <div class="between">
      <div>
        <div class="big-num">${esc(gpa)} <span class="muted" style="font-size:18px;font-weight:500">/ 5</span></div>
        <div class="small muted" style="margin-top:4px">${semNo(activeSemFor("gpa"))}-й семестр${p.period ? ` · ${esc(p.period)}` : ""}</div>
      </div>
      <span class="pill ${ok ? "ok" : ""}">${ok ? "В норме" : "Порог 2.4"}</span>
    </div>
    <div class="stat-3" style="margin-top:14px;margin-bottom:0">
      <div class="stat-box"><b>${p.credits || 0}</b><span>Кредиты</span></div>
      <div class="stat-box"><b>${(p.subjects || []).length}</b><span>Предметы</span></div>
      <div class="stat-box"><b>${p.avg_pct != null ? `${num(p.avg_pct)}%` : "—"}</b><span>Средний</span></div>
    </div>
  </div>`;

  const rated = (p.subjects || []).filter((s) => s.overall && s.overall.pct != null && s.overall.ball);
  if (!rated.length) {
    return summary + emptyBox("award", "Итоговых оценок пока нет", "GPA пересчитается автоматически, как только преподаватели выставят баллы.");
  }

  return summary + `<div class="section-hd"><h2>Вклад предметов</h2></div>` + rated.map((s) => {
    const g = s.grade5 || grade5(s.overall.pct);
    const tone = g >= 5 ? "ok" : g === 4 ? "blue" : g === 3 ? "warn" : "bad";
    return `<div class="card between">
      <div class="grow" style="min-width:0">
        <b class="trunc" style="display:block">${esc(s.name)}</b>
        <span class="small muted">${s.credit} кр. · ${num(s.overall.ball)} / ${num(s.overall.max)} б. (${num(s.overall.pct)}%)</span>
      </div>
      <span class="pill ${tone}" style="font-size:14px;padding:5px 11px">${g}</span>
    </div>`;
  }).join("");
}

// ---------------------------------------------------------------- Sub-screen: Посещаемость (NB)
function renderNb(d) {
  const r = (d && d.report) || {};
  const rows = Array.isArray(r.rows) ? r.rows : [];
  const subjNames = rows.map((x) => x.subject);
  if (S.nbSubj !== "all" && !subjNames.includes(S.nbSubj)) S.nbSubj = "all";

  const pillsHtml = picker("nbSubj", subjNames, S.nbSubj);

  const targetRows = S.nbSubj === "all" ? rows : rows.filter((x) => x.subject === S.nbSubj);
  const unexcH = targetRows.reduce((a, x) => a + Number(x.hours || 0), 0);
  const excH = targetRows.reduce((a, x) => a + Number(x.excused_h || 0), 0);
  const totalH = unexcH + excH;
  const limH = S.nbSubj === "all"
    ? 74
    : (targetRows[0] && targetRows[0].limit_hours ? targetRows[0].limit_hours : null);

  const ratio = limH ? Math.min(100, Math.round((unexcH / limH) * 100)) : 0;
  const tone = limH && unexcH > limH ? "bad" : limH && unexcH >= limH * 0.8 ? "warn" : "ok";
  const statusLbl = tone === "bad" ? "Лимит превышен" : tone === "warn" ? "Близко к лимиту" : "Всё в порядке";

  const mainCard = `<div class="card">
    <div class="between">
      <b style="font-size:15px">Без уважительной причины</b>
      <span class="pill ${tone}">${statusLbl}</span>
    </div>
    <div style="margin-top:10px">
      <span class="big-num ${tone}">${num(unexcH)}</span>
      <span class="muted" style="font-size:19px;font-weight:600">${limH ? ` / ${num(limH)} ч.` : " ч."}</span>
    </div>
    ${limH ? `<div class="prog-bar ${tone}" style="height:6px;margin-top:10px"><i style="width:${ratio}%"></i></div>` : ""}
    <div class="info-note">${ico("info")}<span>Пропуски по уважительной причине (со справкой) не учитываются в лимите ${num(r.limit_pct ?? 25)}%.</span></div>
  </div>`;

  // Breakdown by training type
  const recs = [];
  targetRows.forEach((row) => {
    (row.records || []).forEach((rec) => recs.push({ ...rec, subject: row.subject }));
  });
  recs.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const statCard = `<div class="card">
    <div class="between"><span class="muted">Всего пропущено</span><b>${pairsWord(Math.round(totalH / 2))} · ${hoursWord(totalH)}</b></div>
    <div class="stat-2">
      <div class="stat-box ok"><b>${pairsWord(Math.round(excH / 2))} · ${num(excH)} ч</b><span>По уважительной</span></div>
      <div class="stat-box bad"><b>${pairsWord(Math.round(unexcH / 2))} · ${num(unexcH)} ч</b><span>Без уважительной</span></div>
    </div>
  </div>`;

  if (!recs.length && totalH === 0) {
    return pillsHtml + mainCard + emptyBox("award", "Пропусков нет", "Отлично идёте, так держать!");
  }

  const listHtml = `<div class="section-hd"><h2>Пропущенные пары</h2><span class="small muted">${recs.length}</span></div>`
    + recs.map((a) => `<div class="card">
      <div class="between" style="margin-bottom:6px">
        <span class="pill bad">Без уважительной · ${num(a.unexcused_h)} ч</span>
        <span class="small muted tnum">${esc(a.start || `${a.pair} пара`)}</span>
      </div>
      <b style="display:block;font-size:16px;margin-bottom:6px">${esc(dayMonth(a.date))}</b>
      <div class="chips">
        ${S.nbSubj === "all" ? `<span class="pill blue">${esc(a.subject)}</span>` : ""}
        ${a.type ? `<span class="pill ${typeBadgeClass(a.type)}">${esc(a.type)}</span>` : ""}
        ${a.teacher ? `<span class="small muted">${esc(a.teacher)}</span>` : ""}
      </div>
    </div>`).join("");

  return pillsHtml + mainCard + statCard + listHtml;
}

// ---------------------------------------------------------------- Sub-screen: Успеваемость (Grades)
function renderGrades(d) {
  const p = (d && d.perf) || { subjects: [], credits: 0 };
  const avg = p.avg_pct != null ? num(p.avg_pct) : "0";
  const tone = p.avg_pct == null ? "" : p.avg_pct >= 71 ? "ok" : p.avg_pct >= 55 ? "warn" : "bad";

  const summary = `<div class="card">
    <div class="between">
      <div>
        <div class="small muted">Средняя успеваемость</div>
        <div class="big-num ${tone}" style="margin-top:4px">${avg}%</div>
      </div>
      <span class="pill ${tone || "blue"}">${p.gpa_calc != null ? `GPA ${p.gpa_calc}` : "Проходной: 55%"}</span>
    </div>
    <div class="chips" style="margin-top:12px">
      <span class="pill">${(p.subjects || []).length} предметов</span>
      <span class="pill">${p.credits || 0} кредитов</span>
    </div>
  </div>`;

  if (!(p.subjects && p.subjects.length)) {
    return summary + emptyBox("chart", "Оценок пока нет", "Результаты появятся, как только преподаватели выставят баллы.");
  }

  return summary + `<div class="section-hd"><h2>Результаты предметов</h2></div>` + p.subjects.map((s) => {
    const o = s.overall;
    const has = o && o.ball != null && o.ball !== 0;
    const pct = has ? Math.min(100, o.pct || 0) : 0;
    const g = s.grade5 || (has ? grade5(pct) : null);
    const gTone = !has ? "" : g >= 5 ? "ok" : g === 4 ? "blue" : g === 3 ? "warn" : "bad";
    const parts = [["Текущий (Joriy)", s.current], ["Промежуточный (Oraliq)", s.mid], ["Итоговый (Yakuniy)", s.final], ...(s.extra || []).map((x) => [x.name, x])].filter(([, v]) => v && v.ball != null);

    return `<div class="card">
      <div class="between" style="align-items:flex-start">
        <div class="grow" style="min-width:0">
          <b style="font-size:16px;display:block">${esc(s.name)}</b>
          <div class="small muted" style="margin-top:3px">${s.credit} кр.${s.load ? ` · ${s.load} ч` : ""}${has ? ` · ${num(o.ball)}/${num(o.max)}` : ""}</div>
        </div>
        <span class="pill ${gTone}" style="font-size:14px;padding:4px 10px">${has ? `${num(pct)}%` : "—"}</span>
      </div>
      ${parts.length ? `<div class="parts">${parts.map(([label, v]) => {
        const vp = Math.min(100, v.pct ?? (v.max ? (v.ball / v.max) * 100 : 0));
        return `<div>
          <div class="part-top"><span>${esc(label)}</span><b>${num(v.ball)}${v.max ? ` / ${num(v.max)}` : ""} · ${Math.round(vp)}%</b></div>
          <div class="prog-bar" style="margin-top:0"><i style="width:${vp}%"></i></div>
        </div>`;
      }).join("")}</div>` : `<div class="small muted" style="margin-top:10px">Результатов пока нет</div>`}
    </div>`;
  }).join("");
}

// ---------------------------------------------------------------- Sub-screen: Расписание контроля (Exams)
const EXAM_TABS = [["1", "1-ON"], ["2", "2-ON"], ["c", "Текущ."], ["s", "Сессия"]];
function renderExams(d) {
  const today = nowTk().iso;
  const by = { 1: [], 2: [], c: [], s: [] };
  ((d && d.exams) || []).forEach((e) => { if (by[e.group]) by[e.group].push(e); });

  if (!S.examTab || !by[S.examTab]) {
    const up = Object.entries(by).map(([k, v]) => [k, v.filter((e) => e.date >= today)]).filter(([, v]) => v.length).map(([k, v]) => [k, v[0].date]);
    S.examTab = up.length ? up.sort((a, b) => a[1].localeCompare(b[1]))[0][0] : ["s", "c", "2", "1"].find((k) => by[k].length) || "s";
  }

  const tabs = EXAM_TABS.map(([k, t]) => [k, t, by[k].length ? String(by[k].length) : ""]);
  const head = seg(tabs, S.examTab, "examtab");
  const items = by[S.examTab];

  if (!(d && d.exams && d.exams.length)) {
    return head + emptyBox("clipboard", "Все контрольные позади", "Предстоящих контрольных нет или расписание ещё не опубликовано.");
  }
  if (!items.length) {
    return head + emptyBox("calendar", "В этой категории пусто", "Выберите другую вкладку контроля.");
  }

  return head + items.map((e) => {
    const day = parseISO(e.date), left = Math.round((day - parseISO(today)) / 864e5);
    const pill = left < 0 ? ["прошёл", ""] : left === 0 ? ["сегодня", "bad"] : left === 1 ? ["завтра", "warn"] : [`через ${left} дн.`, left <= 3 ? "warn" : "blue"];
    return `<div class="card" style="${left < 0 ? "opacity:.6" : ""}">
      <div class="between" style="margin-bottom:6px">
        <span class="small muted">${esc(dayMonth(e.date))} · ${esc(e.start)}${e.end ? `–${esc(e.end)}` : ""}</span>
        <span class="pill ${pill[1]}">${pill[0]}</span>
      </div>
      <b style="display:block;font-size:16px;margin-bottom:6px">${esc(e.subject)}</b>
      <div class="chips">
        ${e.room ? `<span class="pill">${esc(e.room)}</span>` : ""}
        ${e.sheet !== 1 ? `<span class="pill warn">Пересдача</span>` : ""}
        ${e.teacher ? `<span class="small muted">${esc(e.teacher)}</span>` : ""}
      </div>
    </div>`;
  }).join("");
}

// ---------------------------------------------------------------- Sub-screen: Задания (Tasks — Talabaman style, 3 categories)
function renderTasks(d) {
  const all = (d && d.tasks) || [];
  const subjNames = [...new Set(all.map((t) => t.subject).filter(Boolean))];
  if (S.taskSubj !== "all" && !subjNames.includes(S.taskSubj)) S.taskSubj = "all";
  if (!TASK_TABS_ORDER.includes(S.taskTab)) S.taskTab = "issued";

  const pillsHtml = `<div class="filters">${picker("taskSubj", subjNames, S.taskSubj)}<button class="h-pill soon ${S.taskSoon ? "on" : ""}" data-a="tasksoon">Скоро срок</button></div>`;

  let base = S.taskSubj === "all" ? all : all.filter((t) => t.subject === S.taskSubj);
  if (S.taskSoon) {
    base = base.filter((t) => {
      const m = minutesLeft(t.deadline);
      return !t.graded && m != null && m >= -1440 && m <= 7 * 1440;
    });
  }

  const groups = { issued: [], submitted: [], graded: [] };
  base.forEach((t) => groups[taskGroup(t)].push(t));

  const tabs = [
    ["issued", "Выдано", groups.issued.length ? String(groups.issued.length) : ""],
    ["submitted", "Сдано", groups.submitted.length ? String(groups.submitted.length) : ""],
    ["graded", "Оценено", groups.graded.length ? String(groups.graded.length) : ""],
  ];
  const head = pillsHtml + seg(tabs, S.taskTab, "tasktab");
  const list = groups[S.taskTab];

  if (!list.length) {
    const emptyTitles = { issued: "Выданных заданий нет", submitted: "Сданных заданий нет", graded: "Оценённых заданий нет" };
    return head + emptyBox("check", emptyTitles[S.taskTab] || "Пусто", "Свайпните влево или вправо для переключения категории.");
  }

  // Group tasks by deadline date (YYYY-MM-DD)
  const byDate = new Map();
  list.forEach((t) => {
    const key = t.deadline ? t.deadline.slice(0, 10) : "nodate";
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(t);
  });

  let html = head;
  byDate.forEach((items, dateKey) => {
    if (dateKey !== "nodate") {
      const dObj = parseISO(dateKey);
      html += `<div class="task-date-hd"><b>${esc(fullDate(dateKey))}</b><span>${WD_FULL[(dObj.getUTCDay() + 6) % 7]}</span></div>`;
    } else {
      html += `<div class="task-date-hd"><b>Без срока</b><span></span></div>`;
    }
    html += items.map((t) => {
      const grp = taskGroup(t);
      const pillTone = grp === "graded" ? "ok" : grp === "submitted" ? "violet" : t.overdue ? "bad" : "blue";
      const pillLbl = grp === "graded" ? "Оценено" : grp === "submitted" ? "Сдано" : "Выдано";
      const dlClass = grp === "graded" ? "done" : t.overdue ? "over" : "";
      const timeStr = t.deadline ? t.deadline.slice(11, 16) : "";
      const scoreVal = t.graded && t.mark != null ? num(t.mark) : "–";
      const maxVal = t.max_ball != null ? num(t.max_ball) : "—";

      return `<button class="task-card" data-a="opentask" data-id="${esc(t.id)}">
        <div class="task-top">
          <div class="task-top-l">
            <span class="pill ${pillTone}">${pillLbl}</span>
            ${timeStr ? `<span class="task-dl ${dlClass}">${ico("flag")}${esc(timeStr)}</span>` : ""}
          </div>
          <span class="task-score ${t.graded ? "gold" : ""}">${ico("star")}${esc(scoreVal)} / ${esc(maxVal)}</span>
        </div>
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          <span class="task-meta-it">${ico("book")}<span class="trunc">${esc(t.subject)}</span></span>
          ${t.kind ? `<span class="task-meta-it">${ico("clipboard")}<span>${esc(t.kind)}</span></span>` : ""}
          ${t.teacher ? `<span class="task-meta-it">${ico("user")}<span class="trunc">${esc(t.teacher)}</span></span>` : ""}
        </div>
      </button>`;
    }).join("");
  });

  return html;
}

function renderTaskDetail() {
  const t = S.taskItem;
  if (!t) return emptyBox("clipboard", "Задание не найдено", "Вернитесь к списку заданий.");
  const grp = taskGroup(t);
  const pillTone = grp === "graded" ? "ok" : grp === "submitted" ? "violet" : t.overdue ? "bad" : "blue";
  const pillLbl = grp === "graded" ? "Оценено" : grp === "submitted" ? "Сдано" : "Выдано";
  const scoreVal = t.graded && t.mark != null ? num(t.mark) : "–";
  const maxVal = t.max_ball != null ? num(t.max_ball) : "—";

  const topCard = `<div class="card">
    <div class="task-top" style="margin-bottom:10px">
      <div class="task-top-l">
        <span class="pill ${pillTone}">${pillLbl}</span>
        ${t.deadline ? `<span class="task-dl ${t.overdue ? "over" : ""}">${ico("flag")}${esc(dayMonth(t.deadline))} в ${esc(t.deadline.slice(11, 16))}</span>` : ""}
      </div>
      <span class="task-score ${t.graded ? "gold" : ""}">${ico("star")}${esc(scoreVal)} / ${esc(maxVal)}</span>
    </div>
    <div style="font-size:18px;font-weight:750;line-height:1.25;margin-bottom:10px">${esc(t.title)}</div>
    <div class="chips">
      <span class="pill">${esc(t.subject)}</span>
      ${t.kind ? `<span class="pill">${esc(t.kind)}</span>` : ""}
      ${t.lesson_type ? `<span class="pill ${typeBadgeClass(t.lesson_type)}">${esc(t.lesson_type)}</span>` : ""}
    </div>
  </div>`;

  const filesCard = t.files && t.files.length
    ? `<div class="section-hd"><h2>Прикреплённые файлы</h2></div><div class="card">${fileList(t.files)}</div>`
    : "";

  const teacherCard = (t.teacher || t.description || t.teacher_comment) ? `<div class="card">
    ${t.teacher ? `<div class="row"><span class="ico-box blue" style="width:38px;height:38px">${ico("user")}</span><div class="grow"><b style="display:block;font-size:15px">${esc(t.teacher)}</b><span class="tiny muted">Преподаватель</span></div></div>` : ""}
    ${t.description ? `<div class="td-box"><div class="td-box-lbl">Комментарий</div><div class="td-box-txt">${esc(t.description)}</div></div>` : ""}
    ${t.teacher_comment ? `<div class="td-box"><div class="td-box-lbl">Комментарий к оценке</div><div class="td-box-txt">${esc(t.teacher_comment)}</div></div>` : ""}
  </div>` : "";

  const statusText = grp === "graded"
    ? ["ok", "check", "Данное задание уже оценено"]
    : grp === "submitted"
      ? ["violet", "send", "Задание отправлено на проверку"]
      : t.overdue
        ? ["bad", "alert", "Срок сдачи истёк"]
        : ["ok", "check", "Задание можно выполнять"];

  const attemptsCard = `<div class="section-hd"><h2>Мои попытки</h2></div>
  <div class="card">
    <div class="td-status-row">
      <span class="ico-box ${statusText[0]}" style="width:36px;height:36px">${ico(statusText[1])}</span>
      <div class="grow">
        <b style="display:block;font-size:14px">${statusText[2]}</b>
        <span class="tiny muted">Попытки: ${esc(t.attempts || "0")}</span>
      </div>
    </div>
    ${t.sent_at ? `<div class="td-box"><div class="between small"><b style="color:var(--text)">Отправлено</b><span class="muted">${esc(dayMonth(t.sent_at))} в ${esc(t.sent_at.slice(11, 16))}</span></div>${t.my_comment ? `<div class="td-box-txt" style="margin-top:6px">${esc(t.my_comment)}</div>` : ""}${fileList(t.my_files)}</div>` : ""}
  </div>`;

  const actionBtn = `<button class="btn block" style="margin-top:4px" data-a="send" data-type="task" data-id="${esc(t.id)}">${ico("send")}Карточка и ИИ-разбор в боте</button>`;

  return topCard + filesCard + teacherCard + attemptsCard + actionBtn;
}

// ---------------------------------------------------------------- Sub-screen: Материалы (Resources list)
function renderResources(d) {
  const list = ((d && d.subjects) || []).filter((x) => x.resources > 0);
  if (!list.length) {
    return emptyBox("book", "Материалов пока нет", "Ресурсы появятся после загрузки преподавателями в HEMIS.");
  }
  return list.map((x) => `<button class="subj-card" data-a="opensubj" data-id="${esc(x.id)}" data-name="${esc(x.name)}" data-credit="${x.credit || 0}" data-load="0" data-kind="">
    <div class="grow" style="min-width:0">
      <div class="subj-name">${esc(x.name)}</div>
      <div class="chips">
        <span class="pill blue">${x.resources} ${plural(x.resources, "материал", "материала", "материалов")}</span>
        ${x.credit ? `<span class="pill">${x.credit} кр.</span>` : ""}
      </div>
    </div>
    <span class="muted">${ico("right")}</span>
  </button>`).join("");
}

// ---------------------------------------------------------------- Screen 4: Кабинет (Contract + Settings + Theme)
function renderCabinet(c) {
  const pct = c && c.paid_pct != null ? Math.min(100, c.paid_pct) : null;
  const rem = c && c.remaining != null ? c.remaining : null;
  const monthlyRec = rem && rem > 0 ? Math.round(rem / 7) : 0;
  const info = c ? [["Специальность", c.speciality], ["Курс", c.course], ["Форма", c.form], ["Учебный год", c.year], ["GPA", c.gpa]].filter(([, v]) => v != null && v !== "") : [];
  const isLight = typeof document !== "undefined" && document.documentElement.dataset.theme === "light";

  const contractCard = c ? `<div class="card">
    <div class="between">
      <b style="font-size:16px">Контракт на обучение</b>
      <span class="pill ${rem > 0 ? "warn" : "ok"}">${rem > 0 ? "есть остаток" : "оплачено"}</span>
    </div>
    <div class="prog-bar ok" style="height:7px;margin:12px 0 8px"><i style="width:${pct ?? 0}%"></i></div>
    <div class="between small muted">
      <span>${pct != null ? `Оплачено ${num(pct)}%` : ""}</span>
      ${monthlyRec > 0 ? `<span>План: <b style="color:var(--text)">${money(monthlyRec)}</b> / мес.</span>` : ""}
    </div>
    <div class="stat-3" style="margin-top:12px;margin-bottom:0">
      <div class="stat-box"><b>${money(c.total)}</b><span>Всего</span></div>
      <div class="stat-box ok"><b>${money(c.paid)}</b><span>Оплачено</span></div>
      <div class="stat-box"><b>${money(c.remaining)}</b><span>Остаток</span></div>
    </div>
    ${rem > 0 ? `<button class="btn sm tonal block" style="margin-top:12px" data-a="copy" data-text="${Math.round(rem)}">${ico("copy")}Скопировать остаток</button>` : ""}
  </div>` : `<div class="card small muted">Данные контракта временно недоступны</div>`;

  const profileCard = info.length
    ? `<div class="card">${info.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>`).join("")}</div>`
    : "";

  const actionsCard = `<div class="card flush">
    <button class="menu-row" data-a="open" data-sub="settings">
      <span class="ico-box blue" style="width:38px;height:38px">${ico("bell")}</span>
      <span class="grow"><b>Уведомления</b><span class="menu-sub">Бот и HEMIS</span></span>
      <span class="muted">${ico("right")}</span>
    </button>
    <button class="menu-row" data-a="theme">
      <span class="ico-box violet" style="width:38px;height:38px">${ico(isLight ? "sun" : "moon")}</span>
      <span class="grow"><b>Тема оформления</b><span class="menu-sub">${isLight ? "Светлая" : "Тёмная"}</span></span>
      <span class="switch ${isLight ? "" : "on"}"></span>
    </button>
  </div>`;

  return contractCard + profileCard + actionsCard;
}

// ---------------------------------------------------------------- Sub-screen: Уведомления (Settings)
const BOT_TOGGLE_META = [
  ["bot_briefing_on", "Утренний ИИ-брифинг", "План дня, задачи, погода и приоритеты"],
  ["bot_finance_on", "Вечерний итог дня", "Выполненные дела и напоминания на завтра"],
  ["bot_model_footer", "Подпись модели ИИ", "Указывать название модели под ответом"],
];
const HEMIS_POLL_META = [
  ["hemis_poll_schedule", "Расписание и пары", "Изменения пар, утренняя сводка, семинары, пуши до звонка"],
  ["hemis_poll_nb", "Пропуски (НБ)", "Новые пропуски и предупреждения по лимиту 25%"],
  ["hemis_poll_tasks", "Задания и дедлайны", "Новые работы и напоминания о сроках сдачи"],
  ["hemis_poll_grades", "Оценки и баллы", "Текущие, промежуточные и итоговые баллы"],
  ["hemis_poll_exams", "Экзамены и ведомости", "Новые даты сессии, переносы и напоминания"],
];
const HEMIS_TOGGLE_META = [
  ["morning_on", "Утренняя сводка пар", "Список пар, корпусов и аудиторий на сегодня"],
  ["lesson_alert_on", "Перед началом пары", "Пуш с аудиторией до звонка"],
  ["prep_on", "Подготовка к семинарам", "Вечернее напоминание о практиках на завтра"],
  ["changes_on", "Изменения расписания", "Мгновенно при переносе или смене кабинета"],
  ["nb_on", "Новые пропуски (НБ)", "Уведомление и расчёт остатка до 25%"],
  ["grades_on", "Новые оценки и баллы", "Текущие, промежуточные и итоговые баллы"],
  ["tasks_on", "Новые задания", "Когда в HEMIS добавлена новая работа"],
  ["deadlines_on", "Дедлайны", "Контроль сроков сдачи работ"],
  ["exams_on", "Экзамены и ведомости", "Новые даты сессии и напоминания"],
];

function renderFreqRow(title, sub, prefKey, curVal, options) {
  return `<div class="notif-row">
    <div><b>${esc(title)}</b>${sub ? `<span class="menu-sub">${esc(sub)}</span>` : ""}</div>
    <div class="freq-pills">${options.map(([val, label]) => `<button class="freq-pill ${curVal === val ? "on" : ""}" data-a="notiffreq" data-key="${esc(prefKey)}" data-val="${esc(val)}">${esc(label)}</button>`).join("")}</div>
  </div>`;
}
function renderTimeRow(title, sub, prefKey, curVal, presets) {
  return `<div class="notif-row">
    <div class="notif-head">
      <div><b>${esc(title)}</b>${sub ? `<span class="menu-sub">${esc(sub)}</span>` : ""}</div>
      <input type="time" class="time-inp" value="${esc(curVal)}" data-a="notiftime" data-key="${esc(prefKey)}">
    </div>
    <div class="freq-pills">${presets.map((t) => `<button class="freq-pill ${curVal === t ? "on" : ""}" data-a="notiffreq" data-key="${esc(prefKey)}" data-val="${esc(t)}">${esc(t)}</button>`).join("")}</div>
  </div>`;
}

function renderSettings(d) {
  const prefs = getNotifPrefs(d && d.prefs);
  const toggleMap = {};
  ((d && d.toggles) || []).forEach((t) => { toggleMap[t.key] = Boolean(t.on); });
  const isOn = (key) => (key in toggleMap ? toggleMap[key] : true);

  const branchTabs = seg([["bot", "Бот Джарвис"], ["hemis", "Helper / HEMIS"]], S.notifBranch, "notifbranch");
  if (S.notifBranch === "bot") {
    return branchTabs
      + `<div class="section-hd"><h2>Время и тихий час</h2></div>
        <div class="card">
          ${renderTimeRow("Утренний брифинг", "План дня и курс валют", "bot_morning_time", prefs.bot_morning_time, ["06:00", "07:00", "07:30", "08:00"])}
          ${renderTimeRow("Вечерний итог", "Дела и план на завтра", "bot_evening_time", prefs.bot_evening_time, ["20:00", "21:00", "22:00", "23:00"])}
          ${renderFreqRow("Тихий час (Ташкент)", "Без звуковых уведомлений ночью", "bot_quiet_hours", prefs.bot_quiet_hours, [["23:30-05:50", "23:30–05:50"], ["00:00-06:00", "00:00–06:00"], ["off", "Выкл"]])}
        </div>
        <div class="section-hd"><h2>Категории · Бот</h2></div>
        <div class="card flush">${BOT_TOGGLE_META.map(([key, label, sub]) => `<button class="menu-row" data-a="setting" data-key="${esc(key)}"><span class="grow"><b>${esc(label)}</b><span class="menu-sub">${esc(sub)}</span></span><span class="switch ${isOn(key) ? "on" : ""}"></span></button>`).join("")}</div>`;
  }

  const warn = d && d.auth_failed ? `<div class="card between"><b style="color:var(--bad)">HEMIS не принял пароль</b><span class="tiny muted">Обновите в боте</span></div>` : "";
  const paused = prefs.hemis_poll_paused === "1";
  const activeBlocks = HEMIS_POLL_META.filter(([k]) => prefs[k] !== "0").length;
  const allOff = activeBlocks === 0;
  const pauseBanner = paused
    ? `<div class="pause-banner"><span><b>Режим каникул активен</b> · фоновые запросы к HEMIS остановлены</span></div>`
    : (allOff ? `<div class="pause-banner"><span><b>Все блоки выключены</b> · фоновые запросы к HEMIS не идут</span></div>` : "");
  const dimCls = paused ? " paused-dim" : "";
  const last = d && d.last_ok_at ? `<p class="muted tiny" style="text-align:center;margin:8px 0 0">Синхронизация: ${esc(String(d.last_ok_at).replace("T", " ").slice(0, 16))}</p>` : "";
  return branchTabs + warn + pauseBanner
    + `<div class="section-hd"><h2>Режим каникул и блоки опроса</h2><span class="poll-pill-count">${paused ? "Пауза" : `${activeBlocks}/${HEMIS_POLL_META.length}`}</span></div>
      <div class="card flush">
        <button class="menu-row" data-a="prefswitch" data-key="hemis_poll_paused">
          <span class="grow"><b>Режим каникул (пауза)</b><span class="menu-sub">Полностью отключить фоновые запросы к HEMIS</span></span>
          <span class="switch ${paused ? "on" : ""}"></span>
        </button>
      </div>
      <div class="card flush${dimCls}" style="margin-top:8px">${HEMIS_POLL_META.map(([key, label, sub]) => `<button class="menu-row" data-a="prefswitch" data-key="${esc(key)}" ${paused ? "disabled" : ""}><span class="grow"><b>${esc(label)}</b><span class="menu-sub">${esc(sub)}</span></span><span class="switch ${prefs[key] !== "0" ? "on" : ""}"></span></button>`).join("")}</div>
      <div class="section-hd"><h2>Расписание опроса</h2></div>
      <div class="card${dimCls}">
        ${renderFreqRow("Опрос HEMIS", "Частота проверки обновлений", "hemis_poll_freq", prefs.hemis_poll_freq, [["20m_540_2300", "20 мин"], ["15m", "15 мин"], ["30m", "30 мин"], ["1h", "1 ч"]])}
        ${renderTimeRow("Утренняя сводка пар", "Расписание на сегодня", "hemis_morning_time", prefs.hemis_morning_time, ["06:30", "07:00", "07:30", "08:00"])}
        ${renderTimeRow("Напоминание о семинарах", "Вечерняя проверка на завтра", "hemis_prep_time", prefs.hemis_prep_time, ["16:00", "18:00", "19:00", "20:00"])}
        ${renderFreqRow("Перед началом пары", "За сколько минут до звонка", "hemis_before_min", prefs.hemis_before_min, [["5", "5 мин"], ["10", "10 мин"], ["15", "15 мин"], ["30", "30 мин"]])}
        ${renderFreqRow("Напоминания о дедлайнах", "График предупреждений", "hemis_deadline_freq", prefs.hemis_deadline_freq, [["intensive", "7д/3д/1д/3ч"], ["standard", "3д/1д/12ч/1ч"], ["minimal", "24ч"]])}
      </div>
      <div class="section-hd"><h2>Категории уведомлений</h2></div>
      <div class="card flush${dimCls}">${HEMIS_TOGGLE_META.map(([key, label, sub]) => `<button class="menu-row" data-a="setting" data-key="${esc(key)}"><span class="grow"><b>${esc(label)}</b><span class="menu-sub">${esc(sub)}</span></span><span class="switch ${isOn(key) ? "on" : ""}"></span></button>`).join("")}</div>` + last;
}


// ---------------------------------------------------------------- Облако и Защищённая папка
const CLOUD_FILTERS = [
  ["all", "Все"],
  ["media", "Медиа"],
  ["links", "Ссылки"],
  ["files", "Файлы"],
  ["notes", "Заметки"],
  ["important", "Важное"],
];

function cloudKindIcon(kind) {
  if (kind === "photo") return "image";
  if (kind === "video") return "video";
  if (kind === "link") return "link";
  if (kind === "file") return "file";
  return "clipboard";
}

function cloudItemDomain(item) {
  if (item.kind === "link" && item.content) {
    try { return new URL(item.content).hostname.replace(/^www\./, ""); } catch (e) {}
  }
  return item.file_name || item.summary || "";
}

const VIDEO_RE = /(youtube\.com\/(watch|shorts|live)|youtu\.be\/|tiktok\.com|instagram\.com\/(reel|tv)|vimeo\.com|rutube\.ru|vk(video)?\.(com|ru)\/(video|clip)|\.(mp4|webm|mov)(\?|$))/i;

function renderCloud(data) {
  const all = (data && Array.isArray(data.items)) ? data.items : [];
  const f = S.cloudFilter || "all";
  const q = (S.cloudQuery || "").trim().toLowerCase();

  const filtered = all.filter((it) => {
    if (f === "media" && it.kind !== "photo" && it.kind !== "video") return false;
    if (f === "links" && it.kind !== "link" && it.category !== "links") return false;
    if (f === "links" && S.linkKind !== "all" && VIDEO_RE.test(it.content || "") !== (S.linkKind === "video")) return false;
    if (f === "files" && it.kind !== "file" && it.category !== "files") return false;
    if (f === "notes" && it.kind !== "text" && it.category !== "notes") return false;
    if (f === "important" && !it.pinned && it.category !== "important") return false;
    if (q) {
      const hay = `${it.title || ""} ${it.summary || ""} ${it.content || ""} ${it.file_name || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const mediaItems = filtered.filter((it) => it.kind === "photo" || it.kind === "video");
  const listItems = filtered.filter((it) => it.kind !== "photo" && it.kind !== "video");

  const searchHtml = `<div class="cloud-bar">
    <div class="cloud-search">
      ${ico("search")}
      <input id="cloudSearchInput" type="search" value="${esc(S.cloudQuery || "")}" placeholder="Поиск по Облаку…" autocomplete="off">
      ${S.cloudQuery ? '<button class="cloud-clear" data-a="cloudclear" aria-label="Очистить">×</button>' : ""}
    </div>
  </div>`;

  const pillsHtml = `<div class="cloud-pills">${CLOUD_FILTERS.map(([k, lbl]) =>
    `<button class="cloud-pill ${f === k ? "on" : ""}" data-a="cloudfilter" data-k="${k}">${lbl}</button>`
  ).join("")}</div>`;

  const subHtml = f === "links" ? `<div class="seg">${[["all", "Все"], ["video", "Видео"], ["other", "Остальные"]].map(([k, l]) => `<button class="${S.linkKind === k ? "on" : ""}" data-a="linkkind" data-k="${k}">${l}</button>`).join("")}</div>` : "";
  const metaHtml = `<div class="cloud-meta-row">
    <span>${filtered.length} ${plural(filtered.length, "запись", "записи", "записей")}</span>
    <button class="cloud-mini-btn" data-a="cloudbackup">${ico("cloud")}<span>Бэкап на Диск</span></button>
  </div>`;

  let bodyHtml = "";
  if (!filtered.length) {
    bodyHtml = emptyBox(
      "cloud",
      all.length ? "Ничего не найдено" : "Облако пока пусто",
      all.length ? "Попробуй другой фильтр или запрос." : "Пересылай сообщения, кидай ссылки, фото, файлы или пиши «+ заметка» боту."
    );
  } else {
    if (mediaItems.length) {
      bodyHtml += `<div class="cloud-grid">${mediaItems.map((it) => {
        const cachedUrl = thumbUrls.get(it.id);
        const mediaEl = cachedUrl
          ? `<img src="${esc(cachedUrl)}" alt="" loading="lazy">`
          : `<div class="cloud-tile-ph" ${it.has_thumb ? `data-thumb-id="${it.id}"` : ""}>${ico(cloudKindIcon(it.kind))}</div>`;
        const badges = `${it.pinned ? `<span class="cloud-dot">${ico("pin")}</span>` : ""}${it.backed_up ? `<span class="cloud-dot">${ico("cloud")}</span>` : ""}${it.kind === "video" ? '<span class="cloud-dot">▶</span>' : ""}`;
        return `<button class="cloud-tile" data-a="cloudopen" data-id="${it.id}">
          ${mediaEl}
          ${badges ? `<div class="cloud-tile-badges">${badges}</div>` : ""}
          <div class="cloud-tile-cap">${esc(it.title || (it.kind === "video" ? "Видео" : "Фото"))}</div>
        </button>`;
      }).join("")}</div>`;
    }
    if (listItems.length) {
      bodyHtml += `<div class="cloud-list">${listItems.map((it) => {
        const sub = cloudItemDomain(it);
        const dateStr = it.created_at ? dm(it.created_at.slice(0, 10)) : "";
        return `<button class="cloud-item" data-a="cloudopen" data-id="${it.id}">
          <div class="cloud-item-ico">${ico(cloudKindIcon(it.kind))}</div>
          <div class="cloud-item-body">
            <div class="cloud-item-title">${it.pinned ? ico("pin") : ""}${esc(it.title || "Запись")}</div>
            ${sub ? `<div class="cloud-item-sub">${esc(sub)}</div>` : ""}
          </div>
          <div class="cloud-item-meta">
            <span>${esc(dateStr)}</span>
            ${it.backed_up ? ico("cloud") : ""}
          </div>
        </button>`;
      }).join("")}</div>`;
    }
  }

  const vaultRow = `<button class="vault-entry" data-a="openvault">
    <div class="vault-entry-ico">${ico("lock")}</div>
    <div class="vault-entry-body">
      <b>Защищённая папка</b>
      <small>Открывается только мастер-ключом</small>
    </div>
    ${ico("right")}
  </button>`;

  return vaultRow + searchHtml + pillsHtml + subHtml + metaHtml + bodyHtml;
}

function renderVault() {
  const tabs = `<div class="seg">${[["main", "Документы"], ["secret", "Секретное"]].map(([k, l]) => `<button class="${VAULT.space === k ? "on" : ""}" data-a="vaultspace" data-k="${k}">${l}</button>`).join("")}</div>`;
  if (!VAULT.loaded) {
    return tabs + SKELETON;
  }
  if (!VAULT.configured) {
    return tabs + `<div class="vault-lock-card">
      <div class="vault-lock-ico">${ico("shield")}</div>
      <h2>Придумай мастер-ключ</h2>
      <p>Лучше фраза из нескольких слов, от 8 символов. Ключ нигде не хранится: если забудешь его, записи не восстановить.</p>
      <input id="vaultPass1" class="vault-input" type="password" placeholder="Мастер-ключ (мин. 8 символов)" autocomplete="new-password">
      <input id="vaultPass2" class="vault-input" type="password" placeholder="Повтори мастер-ключ" autocomplete="new-password">
      <button class="vault-primary-btn" data-a="vaultsetup">Создать и открыть</button>
    </div>`;
  }
  if (!VAULT.unlocked) {
    return tabs + `<div class="vault-lock-card">
      <div class="vault-lock-ico">${ico("lock")}</div>
      <h2>Папка закрыта</h2>
      <p>Введи мастер-ключ. Папка закроется сама, когда свернёшь приложение.</p>
      <input id="vaultPass" class="vault-input" type="password" placeholder="Мастер-ключ" autocomplete="off">
      <button class="vault-primary-btn" data-a="vaultunlock">Открыть</button>
    </div>`;
  }

  const q = (VAULT.q || "").trim().toLowerCase();
  const items = (VAULT.items || []).filter((it) => {
    if (!q) return true;
    return `${it.title || ""} ${it.content || ""} ${it.file_name || ""}`.toLowerCase().includes(q);
  });

  const toolbar = `<div class="vault-toolbar">
    <button class="cloud-mini-btn" data-a="vaultaddsheet">${ico("plus")}<span>Запись</span></button>
    <button class="cloud-mini-btn" data-a="vaultbackup" ${VAULT.space === "secret" ? "hidden" : ""}>${ico("cloud")}<span>Бэкап</span></button>
    <button class="cloud-mini-btn" data-a="vaultpasswdsheet">${ico("key")}<span>Ключ</span></button>
    <button class="cloud-mini-btn" data-a="vaultlock">${ico("lock")}<span>Закрыть</span></button>
  </div>`;

  const search = `<div class="cloud-bar">
    <div class="cloud-search">
      ${ico("search")}
      <input id="vaultSearchInput" type="search" value="${esc(VAULT.q || "")}" placeholder="Поиск в Защищённой папке…" autocomplete="off">
    </div>
  </div>`;

  const list = items.length
    ? `<div class="cloud-list">${items.map((it) => {
        const hide = VAULT.space === "secret";
        const sub = hide ? "••••••••" : it.file_name || (it.content ? "••••••••" : "");
        const dateStr = it.created_at ? dm(it.created_at.slice(0, 10)) : "";
        return `<div class="cloud-item" style="gap:8px">
          <button style="flex:1;display:flex;align-items:center;gap:11px;min-width:0;text-align:left" data-a="vaultopen" data-id="${it.id}">
            <div class="cloud-item-ico">${ico(cloudKindIcon(it.kind))}</div>
            <div class="cloud-item-body">
              <div class="cloud-item-title">${it.pinned ? ico("pin") : ""}${hide ? "Скрытая запись" : esc(it.title || "Запись")}</div>
              ${sub ? `<div class="cloud-item-sub">${esc(sub)}</div>` : ""}
            </div>
          </button>
          <div class="cloud-item-meta">
            <span>${esc(dateStr)}${it.backed_up ? ico("cloud") : ""}</span>
            ${it.content ? `<button class="cloud-mini-btn" style="padding:4px 7px" data-a="copy" data-text="${esc(it.content)}" aria-label="Копировать">${ico("copy")}</button>` : ""}
          </div>
        </div>`;
      }).join("")}</div>`
    : emptyBox("shield", "Защищённая папка пуста", "Добавь запись кнопкой выше или отправь боту сообщение с префиксом «! ».");

  return tabs + toolbar + search + list;
}

const RENDER = {
  home: renderHome,
  schedule: renderSchedule,
  study: renderStudy,
  cloud: renderCloud,
  vault: renderVault,
  cabinet: renderCabinet,
  gpa: renderGpa,
  nb: renderNb,
  grades: renderGrades,
  exams: renderExams,
  tasks: renderTasks,
  task_detail: renderTaskDetail,
  resources: renderResources,
  subject_detail: renderSubjectDetail,
  settings: renderSettings,
};

function errorView(e) {
  const kinds = {
    not_connected: ["HEMIS не подключён", "Откройте бота: Меню → Hemis → «Войти»."],
    unauthorized: ["Нет доступа", "Откройте приложение кнопкой из бота."],
    network: ["Нет связи с сервером", "Проверьте интернет и повторите попытку."],
    noapi: ["Не указан адрес сервера", "Откройте приложение кнопкой из бота или задайте API_URL в config.js."],
    hemis: ["HEMIS не отвечает", (e && e.message) || "Попробуйте через минуту."],
  };
  const [title, text] = kinds[e && e.kind] || ["Ошибка загрузки", (e && e.message) || "Попробуйте ещё раз."];
  return emptyBox("alert", title, text, '<button class="btn sm" data-a="retry">Повторить</button>');
}

// ---------------------------------------------------------------- DOM Runtime
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const view = $("view"), loadbar = $("loadbar"), topbarIn = $("topbarIn"), sheetBg = $("sheetBg"), sheet = $("sheet");
  let toastTimer = 0, lastHtml = "";

  function applyInsets() {
    if (!tg) return;
    const cs = getComputedStyle(document.documentElement), v = (n) => parseFloat(cs.getPropertyValue(n)) || 0;
    const sa = tg.safeAreaInset || {}, ca = tg.contentSafeAreaInset || {};
    let top = Math.max(sa.top || 0, v("--tg-safe-area-inset-top")) + Math.max(ca.top || 0, v("--tg-content-safe-area-inset-top"));
    if (tg.isFullscreen && top < 56) top = Math.max(top, 88);
    const bot = Math.max(sa.bottom || 0, v("--tg-safe-area-inset-bottom"));
    const st = document.documentElement.style;
    st.setProperty("--top-inset", top + "px");
    st.setProperty("--bottom-inset", bot + "px");
  }
  applyInsets();
  try { ["safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged", "viewportChanged"].forEach((e) => tg && tg.onEvent(e, applyInsets)); } catch (e) {}

  function renderDock() {
    $("tabsIn").innerHTML = TABS.map((t) =>
      `<button class="tab ${S.tab === t.id ? "on" : ""}" data-a="tab" data-tab="${t.id}">${ico(t.icon)}<span>${t.label}</span></button>`
    ).join("");
  }

  function renderTopbar(id, data) {
    const upd = (id === "cloud" || id === "vault") ? "" : updatedLabel(data, pathFor(id));
    const updHtml = upd ? `<div class="upd" title="Когда данные в последний раз обновились из HEMIS"><span>обновлено</span><b>${esc(upd)}</b></div>` : "";
    const semScreens = new Set(["study", "gpa", "nb", "grades", "exams", "tasks", "resources"]);
    if (id === "home") {
      const u = userProfile();
      const greet = u.name ? `Привет, ${esc(u.name)}!` : "Привет!";
      topbarIn.innerHTML = `<div class="greet-row">
        <div class="avatar">${u.photo ? `<img src="${esc(u.photo)}" alt="">` : esc(u.initial)}</div>
        <div class="greet-text">${greet}</div>
      </div>
      ${updHtml}
      <button class="icon-btn" id="refreshBtn" data-a="refresh" aria-label="Обновить">${ico("refresh")}</button>`;
      return;
    }

    const titles = {
      schedule: "Расписание",
      study: "Учёба",
      cloud: "Облако",
      vault: "Защищённая папка",
      cabinet: "Кабинет",
      gpa: "GPA",
      nb: "Посещаемость",
      grades: "Успеваемость",
      exams: "Контроль",
      tasks: "Задания",
      task_detail: "Детали задания",
      resources: "Материалы",
      subject_detail: (S.subj && S.subj.name) || "Предмет",
      settings: "Уведомления",
    };

    const backBtn = S.sub ? `<button class="icon-btn" data-a="back" aria-label="Назад">${ico("left")}</button>` : "";
    const semPill = semScreens.has(id)
      ? `<button class="sem-btn" data-a="sempicker">${semNo(activeSemFor(id))} семестр${ico("down")}</button>`
      : id === "schedule"
        ? `<span class="sem-btn" style="pointer-events:none">${semNo(S.curSem)} семестр</span>`
        : "";
    const refBtn = `<button class="icon-btn" id="refreshBtn" data-a="refresh" aria-label="Обновить">${ico("refresh")}</button>`;

    topbarIn.innerHTML = `${backBtn}<div class="topbar-title"><h1>${esc(titles[id] || "Jarvis")}</h1></div>${semPill}${updHtml}${refBtn}`;
  }

  function toast(text) {
    const el = $("toast"); el.textContent = text; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  const haptic = (kind) => {
    try {
      if (!tg || !tg.HapticFeedback) return;
      if (kind) tg.HapticFeedback.notificationOccurred(kind);
      else tg.HapticFeedback.selectionChanged();
    } catch (e) {}
  };

  function applyTheme(light) {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    const bgHex = light ? "#f2f4f8" : "#0e1014";
    const barHex = light ? "#ffffff" : "#181b22";
    try {
      tg && tg.setHeaderColor && tg.setHeaderColor(bgHex);
      tg && tg.setBackgroundColor && tg.setBackgroundColor(bgHex);
      tg && tg.setBottomBarColor && tg.setBottomBarColor(barHex);
    } catch (e) {}
  }

  function setBusy(on) {
    loadbar.classList.toggle("on", on);
    const rb = $("refreshBtn");
    if (rb) rb.classList.toggle("spin", on);
  }

  function show(html, anim) {
    if (html === lastHtml && !anim) return;
    view.innerHTML = html;
    lastHtml = html;
        if (anim) {
      const cls = anim === "left" ? "enter-left" : anim === "right" ? "enter-right" : "enter-fade";
      view.classList.remove("enter-fade", "enter-left", "enter-right");
      void view.offsetWidth;
      view.classList.add(cls);
    }
  }

  function paint(id, data, opts = {}) {
    if (opts.token != null && opts.token !== reqId) return;
    renderTopbar(id, data);
    renderDock();
    try { if (tg && tg.BackButton) S.sub ? tg.BackButton.show() : tg.BackButton.hide(); } catch (e) {}
    if (!data && id !== "home" && id !== "task_detail" && id !== "vault") {
      show(SKELETON, opts.anim);
      return;
    }
    const fn = RENDER[id];
    if (typeof fn !== "function") {
      show(errorView({ message: `Экран «${id}» недоступен` }), opts.anim);
      return;
    }
    show(fn(data), opts.anim);
    if (id === "cloud") loadCloudThumbs();
  }

  function loadCloudThumbs() {
    if (DEMO || !API || !tg || !tg.initData) return;
    view.querySelectorAll("[data-thumb-id]").forEach((ph) => {
      const id = Number(ph.dataset.thumbId);
      if (!id || thumbUrls.has(id)) return;
      fetch(`${API}/api/cloud/thumb/${id}`, { headers: { "X-Telegram-Init-Data": tg.initData } })
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          thumbUrls.set(id, url);
          const img = document.createElement("img");
          img.src = url;
          img.alt = "";
          if (ph.parentNode) ph.replaceWith(img);
        })
        .catch(() => {});
    });
  }

  function handleVaultError(err, fallbackMsg) {
    if (err && err.kind === "vault_locked") {
      VAULT.token = null;
      VAULT.unlocked = false;
      VAULT.items = [];
      closeSheet();
      sheet.innerHTML = "";
      toast("Сессия истекла — введи мастер-ключ");
      haptic("error");
      if (activeScreen() === "vault") paint("vault", null, { anim: false });
      return true;
    }
    toast((err && err.message) || fallbackMsg || "Ошибка");
    haptic("error");
    return false;
  }

  let viewUrl = "";
  function lockVaultSilent() {
    if (!VAULT.token && !VAULT.unlocked) return;
    const tok = VAULT.token;
    closeSheet();
    sheet.innerHTML = "";
    if (viewUrl) { URL.revokeObjectURL(viewUrl); viewUrl = ""; }
    if (activeScreen() === "vault") { view.innerHTML = ""; lastHtml = ""; }
    VAULT.token = null;
    VAULT.unlocked = false;
    VAULT.items = [];
    VAULT.q = "";
    if (!DEMO && API && tg && tg.initData && tok) {
      fetch(`${API}/api/vault/lock`, {
        method: "POST",
        keepalive: true,
        headers: { "X-Telegram-Init-Data": tg.initData, "X-Vault-Token": tok, "X-Vault-Space": VAULT.space },
      }).catch(() => {});
    }
  }

  async function loadVaultItems() {
    const tok = VAULT.token;
    const res = await api("vault/items", true);
    if (tok && VAULT.token === tok) VAULT.items = (res && res.items) || [];
  }

  async function refreshVaultStatus() {
    setBusy(true);
    try {
      const st = await api("vault/status", true);
      VAULT.configured = Boolean(st && st.configured);
      VAULT.unlocked = Boolean(st && st.unlocked && VAULT.token);
      VAULT.loaded = true;
      if (VAULT.unlocked) {
        await loadVaultItems();
      } else {
        VAULT.items = [];
      }
      if (activeScreen() === "vault") paint("vault", null, { anim: false });
    } catch (err) {
      VAULT.loaded = true;
      if (activeScreen() === "vault") show(errorView(err));
    } finally {
      setBusy(false);
    }
  }

  function openCloudSheet(item) {
    const isLink = item.kind === "link" && item.content;
    sheet.innerHTML = `<div class="sheet-handle"></div>
      <div class="sheet-title">${esc(item.title || "Запись")}</div>
      <div style="font-size:12px;color:var(--muted)">${esc((item.created_at || "").slice(0, 16).replace("T", " "))}${item.backed_up ? " · на Диске" : ""}</div>
      ${item.content ? `<div class="sheet-body-text">${esc(item.content)}</div>` : item.file_name ? `<div class="sheet-body-text">📎 ${esc(item.file_name)}</div>` : ""}
      <div class="sheet-actions">
        <button class="sheet-act-btn primary" data-a="cloudact" data-act="send" data-id="${item.id}">${ico("send")}<span>В чат</span></button>
        ${isLink ? `<button class="sheet-act-btn" data-a="openlink" data-url="${esc(item.content)}">${ico("link")}<span>Открыть</span></button>` : item.has_file ? `<button class="sheet-act-btn" data-a="cloudact" data-act="backup_item" data-id="${item.id}" ${item.backed_up ? "disabled" : ""}>${ico("cloud")}<span>${item.backed_up ? "На Диске" : "На Диск"}</span></button>` : `<button class="sheet-act-btn" data-a="copy" data-text="${esc(item.content || item.title)}">${ico("copy")}<span>Копировать</span></button>`}
        <button class="sheet-act-btn" data-a="cloudact" data-act="${item.pinned ? "unpin" : "pin"}" data-id="${item.id}">${ico("pin")}<span>${item.pinned ? "Открепить" : "Закрепить"}</span></button>
        <button class="sheet-act-btn" data-a="cloudact" data-act="protect" data-id="${item.id}">${ico("lock")}<span>В защищённую</span></button>
        <button class="sheet-act-btn danger" style="grid-column:1/-1" data-a="cloudact" data-act="delete" data-id="${item.id}">${ico("trash")}<span>Удалить</span></button>
      </div>`;
    sheetBg.hidden = false;
  }

  function openVaultItemSheet(item) {
    sheet.innerHTML = `<div class="sheet-handle"></div>
      <div class="sheet-title">${esc(item.title || "Запись")}</div>
      <div style="font-size:12px;color:var(--muted)">Защищённая папка${item.backed_up ? " · зашифрованная копия на Диске" : ""}</div>
      ${item.content ? `<div class="sheet-body-text">${esc(item.content)}</div>` : item.file_name ? `<div class="sheet-body-text">📎 ${esc(item.file_name)}</div>` : ""}
      <div class="sheet-actions">
        ${item.content ? `<button class="sheet-act-btn primary" data-a="copy" data-text="${esc(item.content)}">${ico("copy")}<span>Копировать</span></button>` : ""}
        ${item.has_file ? `<button class="sheet-act-btn" data-a="vaultview" data-id="${item.id}"><span>Смотреть</span></button>` : ""}
        ${VAULT.space === "secret" ? "" : `<button class="sheet-act-btn" data-a="vaultact" data-act="send" data-id="${item.id}">${ico("send")}<span>В чат (30с)</span></button>`}
        <button class="sheet-act-btn" data-a="vaultact" data-act="${item.pinned ? "unpin" : "pin"}" data-id="${item.id}">${ico("pin")}<span>${item.pinned ? "Открепить" : "Закрепить"}</span></button>
        <button class="sheet-act-btn danger" data-a="vaultact" data-act="delete" data-id="${item.id}">${ico("trash")}<span>Удалить</span></button>
      </div>`;
    sheetBg.hidden = false;
  }

  function openSemSheet() {
    const id = activeScreen();
    const cur = activeSemFor(id);
    const norm = normalizeSemesters({ current: S.curSem });
    sheet.innerHTML = `<div class="sheet-handle"></div>
      <div class="sheet-title">Выберите семестр</div>
      <div class="sem-grid">${norm.codes.map((c) => {
        const n = semNo(c), course = Math.ceil(n / 2);
        return `<button class="sem-item ${c === cur ? "on" : ""} ${c === norm.current ? "cur" : ""}" data-a="sempick" data-code="${c}">
          <b>${n}-сем.</b><span>${course}-й курс</span>
        </button>`;
      }).join("")}</div>`;
    sheetBg.hidden = false;
  }
  const closeSheet = () => { sheetBg.hidden = true; };

  async function loadDashboardFallback(force) {
    const pSched = `schedule?week=0&m=${mondayOf(0)}`;
    const [schedule, tasks, nb, grades, exams, contract] = await Promise.allSettled([
      api(pSched, force), api("tasks", force), api("nb", force), api("grades", force), api("exams", force), api("contract", force),
    ]);
    const val = (r) => (r.status === "fulfilled" ? r.value : null);
    const sems = (val(grades) && val(grades).semesters) || (val(nb) && val(nb).semesters) || { codes: ALL_SEM_CODES, current: S.curSem };
    return { today: nowTk().iso, semesters: sems, schedule: val(schedule), tasks: val(tasks), nb: val(nb), grades: val(grades), exams: val(exams), contract: val(contract) };
  }

  const prefetchNext = () => {
    const p = `schedule?week=1&m=${mondayOf(1)}`, c = cget(p);
    if (c && Date.now() - c.t < TTL.schedule) return;
    api(p).then((x) => { cset(p, x); if (activeScreen() === "home") repaint(); }).catch(() => {});
  };

  async function load(opts = {}) {
    const { force = false, anim = true } = opts;
    const my = ++reqId, id = activeScreen();
    const path = pathFor(id);
    if (!path) { paint(id, null, { anim, token: my }); setBusy(false); return; }

    const cached = cget(path);
    if (cached && cached.data) paint(id, cached.data, { anim, token: my });
    else paint(id, id === "home" ? {} : null, { anim, token: my });

    if (id === "home") prefetchNext();
    if (cached && !force && Date.now() - cached.t < ttlOf(id)) { setBusy(false); return; }

    setBusy(true);
    try {
      let data;
      if (id === "home") {
        try { data = await api("dashboard", force); }
        catch (err) {
          if (err && err.kind === "not_found") data = await loadDashboardFallback(force);
          else throw err;
        }
        hydrateDashboard(data);
      } else {
        data = await api(path, force);
        if (data && data.semesters && data.semesters.current) S.curSem = String(data.semesters.current);
        cset(path, data);
      }
      paint(id, data, { anim: false, token: my });
    } catch (err) {
      if (my !== reqId) return;
      if (cached && cached.data) toast("Нет связи — показаны кэшированные данные");
      else show(errorView(err));
    } finally {
      if (my === reqId) setBusy(false);
    }
  }

  const repaint = (anim = false) => {
    const id = activeScreen();
    const e = pathFor(id) ? cget(pathFor(id)) : null;
    paint(id, (e && e.data) || (id === "home" ? {} : null), { anim });
  };

  const stack = [];
  const go = (sub) => { stack.push({ sub: S.sub, y: window.scrollY, subj: S.subj, task: S.taskItem }); S.sub = sub; S.open.clear(); window.scrollTo(0, 0); };
  const goBack = () => {
    if (!sheetBg.hidden) { closeSheet(); return; }
    if (S.sub === "vault") lockVaultSilent();
    const p = stack.pop() || { sub: null, y: 0 };
    S.sub = p.sub; S.subj = p.subj || S.subj; S.taskItem = p.task; S.open.clear();
    load({ anim: true });
    window.scrollTo(0, p.y);
  };

  async function handleZip(el, sendToChat) {
    const subjId = el.dataset.id, sem = el.dataset.sem;
    const orig = el.innerHTML;
    el.disabled = true;
    el.textContent = sendToChat ? "Отправляю…" : "Собираю ZIP…";
    try {
      const res = await post("resources/zip", { subject: subjId, semester: sem, send_to_chat: sendToChat }, 90000);
      if (sendToChat && res.sent_to_chat) {
        toast(`ZIP отправлен в чат (${res.files_count} ф.) ✅`);
        haptic("success");
      } else if (res.download_url) {
        toast(`Архив готов: ${res.files_count} ф. (${sizeKb(res.total_size)})`);
        haptic("success");
        if (tg && typeof tg.downloadFile === "function") {
          tg.downloadFile({ url: res.download_url, file_name: res.filename || "materials.zip" });
        } else if (tg && typeof tg.openLink === "function") {
          tg.openLink(res.download_url);
        } else {
          window.open(res.download_url, "_blank", "noopener");
        }
      }
    } catch (err) {
      toast((err && err.message) || "Не удалось собрать архив");
      haptic("error");
    } finally {
      el.disabled = false;
      el.innerHTML = orig;
    }
  }

  function copyFallback(text) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }

  function confirmTap(el) {
    if (el.dataset.sure) return true;
    el.dataset.sure = "1";
    el.lastElementChild.textContent = "Нажми ещё раз, чтобы удалить";
    return false;
  }

  const actions = {
    tab: (el) => { const t = el.dataset.tab; if (S.sub === "vault") lockVaultSilent(); if (S.tab !== t || S.sub) { S.tab = t; S.sub = null; stack.length = 0; S.open.clear(); window.scrollTo(0, 0); load(); } },
    open: (el) => { go(el.dataset.sub); load(); },
    opensubj: (el) => {
      S.subj = { id: el.dataset.id, name: el.dataset.name, credit: Number(el.dataset.credit || 0), load: Number(el.dataset.load || 0), kind: el.dataset.kind || "" };
      S.resKind = "all"; go("subject_detail"); load();
    },
    back: goBack,
    refresh: () => (activeScreen() === "vault" ? refreshVaultStatus() : load({ force: true, anim: false })),
    retry: () => load({ force: true }),
    week: (el) => { S.week += Number(el.dataset.dir); S.day = null; load(); },
    weekreset: () => { S.week = 0; S.day = null; load(); },
    day: (el) => { S.day = el.dataset.day; repaint(); },
    sempicker: openSemSheet,
    sempick: (el) => {
      const id = activeScreen(), code = el.dataset.code;
      closeSheet();
      if (!code || code === activeSemFor(id)) return;
      S.sem.all = code;
      if (id === "exams") S.examTab = null;
      S.open.clear();
      load();
    },
    nbsubj: (el) => { S.nbSubj = el.dataset.k; repaint(); },
    examtab: (el) => { S.examTab = el.dataset.k; repaint(); },
    tasktab: (el) => { const prev = TASK_TABS_ORDER.indexOf(S.taskTab), next = TASK_TABS_ORDER.indexOf(el.dataset.k); S.taskTab = el.dataset.k; repaint(next > prev ? "left" : next < prev ? "right" : false); },
    tasksubj: (el) => { S.taskSubj = el.dataset.k; if (el.dataset.k === "all") S.taskSoon = false; repaint(); },
    tasksoon: () => { S.taskSoon = !S.taskSoon; repaint(); },
    opentask: (el) => {
      const e = cget(pathFor("tasks"));
      const found = ((e && e.data && e.data.tasks) || []).find((x) => String(x.id) === String(el.dataset.id));
      if (!found) return;
      go("task_detail"); S.taskItem = found; repaint("left");
    },
    reskind: (el) => { S.resKind = el.dataset.k; repaint(); },
    notifbranch: (el) => { S.notifBranch = el.dataset.k; repaint(); },
    toggle: (el, ev) => {
      if (ev.target.closest("[data-a='send'], [data-a='link'], [data-a='zipdl'], [data-a='zipsend']")) return;
      const key = el.dataset.key;
      S.open.has(key) ? S.open.delete(key) : S.open.add(key);
      el.querySelectorAll(".detail").forEach((n) => { n.hidden = !S.open.has(key); });
    },
    link: (el, ev) => {
      ev.preventDefault();
      const u = el.dataset.url || "";
      if (!/^https?:\/\//i.test(u)) return;
      tg && tg.openLink ? tg.openLink(u) : window.open(u, "_blank", "noopener,noreferrer");
    },
    zipdl: (el) => handleZip(el, false),
    zipsend: (el) => handleZip(el, true),
    copy: async (el) => {
      const txt = el.dataset.text || "";
      try { navigator.clipboard ? await navigator.clipboard.writeText(txt) : copyFallback(txt); toast("Скопировано ✅"); haptic("success"); }
      catch (e) { copyFallback(txt); toast("Скопировано ✅"); }
    },
    send: async (el) => {
      const d = el.dataset, label = el.innerHTML;
      el.disabled = true; el.textContent = "Отправляю…";
      try { await post("send", { type: d.type, id: d.id, subject: d.subject, semester: d.semester }); toast("Отправлено в чат ✅"); haptic("success"); }
      catch (err) { toast((err && err.message) || "Ошибка отправки"); haptic("error"); }
      el.disabled = false; el.innerHTML = label;
    },
    theme: () => {
      const nextLight = document.documentElement.dataset.theme !== "light";
      try { localStorage.setItem("jv3:theme", nextLight ? "light" : "dark"); } catch (e) {}
      applyTheme(nextLight);
      repaint();
    },
    notiffreq: async (el) => {
      const key = el.dataset.key, val = el.dataset.val;
      if (!key || val == null) return;
      const prev = getNotifPrefs()[key];
      saveNotifPref(key, val); repaint();
      try { await post("settings", { pref_key: key, pref_value: val }); toast("Сохранено ✅"); haptic("success"); }
      catch (e) { if (prev != null) saveNotifPref(key, prev); repaint(); toast((e && e.message) || "Ошибка сохранения"); haptic("error"); }
    },
    prefswitch: async (el) => {
      const key = el.dataset.key;
      if (!key) return;
      const prev = getNotifPrefs()[key];
      const next = prev === "1" ? "0" : "1";
      saveNotifPref(key, next); repaint();
      try {
        await post("settings", { pref_key: key, pref_value: next });
        if (key === "hemis_poll_paused") toast(next === "1" ? "Режим каникул включён ⏸" : "Опросы HEMIS возобновлены ▶️");
        else toast("Сохранено ✅");
        haptic("success");
      } catch (e) {
        if (prev != null) saveNotifPref(key, prev);
        repaint();
        toast((e && e.message) || "Не удалось сохранить");
        haptic("error");
      }
    },

    cloudfilter: (el) => { S.cloudFilter = el.dataset.k || "all"; repaint(); },
    cloudclear: () => { S.cloudQuery = ""; repaint(); },
    cloudopen: (el) => {
      const id = Number(el.dataset.id);
      const cached = cget("cloud");
      const item = cached && cached.data && (cached.data.items || []).find((x) => x.id === id);
      if (item) openCloudSheet(item);
    },
    openlink: (el) => {
      const u = el.dataset.url;
      if (!u) return;
      if (tg && tg.openLink) tg.openLink(u); else window.open(u, "_blank", "noopener");
    },
    cloudact: async (el) => {
      const act = el.dataset.act, id = Number(el.dataset.id);
      if (act === "delete" && !confirmTap(el)) return;
      el.disabled = true;
      try {
        const res = await post("cloud/action", { action: act, id }, 45000);
        if ((act === "delete" || act === "protect") && thumbUrls.has(id)) { URL.revokeObjectURL(thumbUrls.get(id)); thumbUrls.delete(id); }
        closeSheet();
        if (act === "send") toast("Отправлено в чат ✅");
        else if (act === "backup_item") toast("Загружено в Jarvis Cloud ☁️");
        else if (act === "protect") toast(res.manifest_ok === false ? "Перенесено. Проверь cloud_manifest.json на Диске" : res.original_left ? "Перенесено. Оригинал в чате удали вручную" : "Перенесено в Защищённую папку 🔒");
        else if (act === "delete") toast("Удалено");
        else toast("Готово");
        haptic("success");
        if (act !== "send") load({ force: true, anim: false });
      } catch (err) {
        el.disabled = false;
        handleVaultError(err, "Ошибка");
      }
    },
    cloudbackup: async (el) => {
      el.disabled = true;
      toast("Бэкап Облака на Диск…");
      try {
        const res = await post("cloud/backup", {}, 90000);
        toast(`Jarvis Cloud: ${res.items_total || 0} зап., +${res.files_uploaded || 0} ф. ☁️`);
        haptic("success");
        load({ force: true, anim: false });
      } catch (err) {
        handleVaultError(err, "Не удалось сделать бэкап");
      } finally { el.disabled = false; }
    },
    openvault: () => {
      go("vault");
      VAULT.loaded = false;
      paint("vault", null, { anim: true });
      refreshVaultStatus();
    },
    vaultsetup: async (el) => {
      const p1 = ($("vaultPass1") && $("vaultPass1").value || "").trim();
      const p2 = ($("vaultPass2") && $("vaultPass2").value || "").trim();
      if (p1.length < 8) { toast("Минимум 8 символов"); return; }
      if (p1 !== p2) { toast("Ключи не совпадают"); return; }
      el.disabled = true;
      try {
        const res = await post("vault/setup", { password: p1 }, 30000);
        VAULT.token = res.token;
        VAULT.configured = true;
        VAULT.unlocked = true;
        VAULT.loaded = true;
        VAULT.items = [];
        toast("Защищённая папка создана 🔒");
        haptic("success");
        paint("vault", null, { anim: true });
      } catch (err) {
        el.disabled = false;
        toast((err && err.message) || "Ошибка настройки");
        haptic("error");
      }
    },
    vaultunlock: async (el) => {
      const pw = ($("vaultPass") && $("vaultPass").value || "").trim();
      if (!pw) { toast("Введи мастер-ключ"); return; }
      el.disabled = true;
      try {
        const res = await post("vault/unlock", { password: pw }, 30000);
        VAULT.token = res.token;
        VAULT.unlocked = true;
        if (activeScreen() !== "vault" || document.hidden) { lockVaultSilent(); return; }
        await loadVaultItems();
        haptic("success");
        paint("vault", null, { anim: true });
      } catch (err) {
        el.disabled = false;
        toast((err && err.message) || "Неверный мастер-ключ");
        haptic("error");
      }
    },
    vaultlock: () => {
      lockVaultSilent();
      toast("Защищённая папка закрыта 🔒");
      paint("vault", null, { anim: true });
    },
    vaultaddsheet: () => {
      sheet.innerHTML = `<div class="sheet-handle"></div>
        <div class="sheet-title">Новая защищённая запись</div>
        <input id="vAddTitle" class="vault-input" type="text" placeholder="Название (например, Паспорт)" autocomplete="off">
        <textarea id="vAddContent" class="vault-textarea" placeholder="Содержимое, реквизиты, код…"></textarea>
        <button class="vault-primary-btn" data-a="vaultaddsave">Зашифровать и сохранить</button>`;
      sheetBg.hidden = false;
    },
    vaultaddsave: async (el) => {
      const title = ($("vAddTitle") && $("vAddTitle").value || "").trim();
      const content = ($("vAddContent") && $("vAddContent").value || "").trim();
      if (!title && !content) { toast("Заполни хотя бы одно поле"); return; }
      el.disabled = true;
      try {
        await post("vault/add", { title, content, kind: "text" });
        closeSheet();
        await loadVaultItems();
        toast("Зашифровано 🔒");
        haptic("success");
        paint("vault", null, { anim: false });
      } catch (err) {
        el.disabled = false;
        handleVaultError(err, "Не удалось сохранить");
      }
    },
    linkkind: (el) => { S.linkKind = el.dataset.k; repaint(); },
    vaultspace: (el) => {
      if (VAULT.space === el.dataset.k) return;
      lockVaultSilent();
      VAULT.space = el.dataset.k; VAULT.loaded = false;
      paint("vault", null, { anim: false });
      refreshVaultStatus();
    },
    vaultview: async (el) => {
      const tok = VAULT.token;
      el.disabled = true;
      try {
        const r = await fetch(`${API}/api/vault/file/${el.dataset.id}`, { cache: "no-store", headers: { "X-Telegram-Init-Data": tg.initData, "X-Vault-Token": tok, "X-Vault-Space": VAULT.space } });
        if (!r.ok) throw await r.json();
        const blob = await r.blob();
        if (VAULT.token !== tok) return;
        if (viewUrl) URL.revokeObjectURL(viewUrl);
        viewUrl = URL.createObjectURL(blob);
        const tag = blob.type.startsWith("image/") ? "img" : blob.type.startsWith("video/") ? "video" : blob.type.startsWith("audio/") ? "audio" : "";
        if (!tag) { toast("Этот тип файла здесь не открывается"); return; }
        const node = document.createElement(tag);
        node.src = viewUrl; node.controls = true; node.playsInline = true;
        node.style.cssText = "width:100%;max-height:60vh;object-fit:contain;margin-bottom:12px";
        el.parentNode.before(node);
      } catch (e) { toast(e.message || "Не удалось открыть"); el.disabled = false; }
    },
    vaultopen: (el) => {
      const id = Number(el.dataset.id);
      const item = (VAULT.items || []).find((x) => x.id === id);
      if (item) openVaultItemSheet(item);
    },
    vaultact: async (el) => {
      const act = el.dataset.act, id = Number(el.dataset.id);
      if (act === "delete" && !confirmTap(el)) return;
      el.disabled = true;
      try {
        await post("vault/action", { action: act, id }, 45000);
        closeSheet();
        if (act === "send") toast("Отправлено в чат (удалится через 30с) ⏱");
        else {
          await loadVaultItems();
          toast(act === "delete" ? "Удалено" : "Готово");
          paint("vault", null, { anim: false });
        }
        haptic("success");
      } catch (err) {
        el.disabled = false;
        handleVaultError(err, "Ошибка");
      }
    },
    vaultbackup: async (el) => {
      el.disabled = true;
      toast("Шифрую и выгружаю в Jarvis Protected…");
      try {
        const res = await post("vault/backup", {}, 90000);
        toast(`Jarvis Protected: ${res.items_total || 0} зап., +${res.files_uploaded || 0} .enc${res.files_skipped ? `, не выгружено: ${res.files_skipped}` : ""}`);
        haptic("success");
        await loadVaultItems();
        paint("vault", null, { anim: false });
      } catch (err) {
        handleVaultError(err, "Не удалось сделать бэкап");
      } finally { el.disabled = false; }
    },
    vaultpasswdsheet: () => {
      sheet.innerHTML = `<div class="sheet-handle"></div>
        <div class="sheet-title">Сменить мастер-ключ</div>
        <input id="vOldPw" class="vault-input" type="password" placeholder="Текущий мастер-ключ" autocomplete="off">
        <input id="vNewPw" class="vault-input" type="password" placeholder="Новый ключ (мин. 8 символов)" autocomplete="new-password">
        <button class="vault-primary-btn" data-a="vaultpasswdsave">Обновить ключ</button>`;
      sheetBg.hidden = false;
    },
    vaultpasswdsave: async (el) => {
      const old_password = ($("vOldPw") && $("vOldPw").value || "").trim();
      const new_password = ($("vNewPw") && $("vNewPw").value || "").trim();
      if (new_password.length < 8) { toast("Минимум 8 символов"); return; }
      el.disabled = true;
      try {
        const res = await post("vault/passwd", { old_password, new_password }, 30000);
        VAULT.token = res.token;
        closeSheet();
        toast("Мастер-ключ обновлён 🔑");
        haptic("success");
      } catch (err) {
        el.disabled = false;
        handleVaultError(err, "Не удалось сменить ключ");
      }
    },
    setting: async (el) => {
      const key = el.dataset.key, sw = el.querySelector(".switch"), on = !sw.classList.contains("on");
      sw.classList.toggle("on", on);
      try {
        await post("settings", { key, value: on });
        const path = pathFor("settings"), e = cget(path);
        if (e) {
          const t = (e.data.toggles || []).find((x) => x.key === key);
          if (t) t.on = on;
          cset(path, e.data);
        }
      } catch (err) { sw.classList.toggle("on", !on); toast("Не удалось сохранить"); }
    },
  };

  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || !ev.target) return;
    if (ev.target.id === "vaultPass") {
      const btn = view.querySelector("[data-a='vaultunlock']");
      if (btn && !btn.disabled) btn.click();
    } else if (ev.target.id === "vaultPass2") {
      const btn = view.querySelector("[data-a='vaultsetup']");
      if (btn && !btn.disabled) btn.click();
    }
  });

  document.addEventListener("click", (ev) => {
    if (ev.target === sheetBg) { closeSheet(); return; }
    const el = ev.target.closest("[data-a]");
    if (!el || el.disabled || (el.tagName === "INPUT" && el.type === "time")) return;
    if (!["refresh", "send", "copy", "setting", "zipdl", "zipsend"].includes(el.dataset.a)) haptic();
    if (actions[el.dataset.a]) actions[el.dataset.a](el, ev);
  });

  document.addEventListener("change", async (ev) => {
    const el = ev.target.closest("input[data-a='notiftime']");
    if (!el || !el.dataset.key || !el.value) return;
    try { await post("settings", { pref_key: el.dataset.key, pref_value: el.value }); }
    catch (e) { toast((e && e.message) || "Не удалось сохранить"); haptic("error"); return; }
    saveNotifPref(el.dataset.key, el.value); repaint();
    toast(`Время: ${el.value} ⏰`); haptic("success");
  });


  let searchDebounce = null;
  document.addEventListener("input", (ev) => {
    if (ev.target && ev.target.id === "cloudSearchInput") {
      S.cloudQuery = ev.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        const pos = ev.target.selectionStart;
        repaint();
        const inp = $("cloudSearchInput");
        if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) {} }
      }, 140);
    } else if (ev.target && ev.target.id === "vaultSearchInput") {
      VAULT.q = ev.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        const pos = ev.target.selectionStart;
        paint("vault", null, { anim: false });
        const inp = $("vaultSearchInput");
        if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) {} }
      }, 140);
    }
  });

  document.addEventListener("change", (ev) => {
    const el = ev.target.closest("select[data-sel]");
    if (el) { S[el.dataset.sel] = el.value; repaint(); }
  });

  let swX = 0, swY = 0, swOn = false;
  document.addEventListener("touchstart", (ev) => {
    swOn = ev.touches.length === 1 && sheetBg.hidden && !ev.target.closest("input, select, .dock, .topbar");
    if (swOn) { swX = ev.touches[0].clientX; swY = ev.touches[0].clientY; }
  }, { passive: true });
  document.addEventListener("touchcancel", () => { swOn = false; }, { passive: true });
  document.addEventListener("touchend", (ev) => {
    if (!swOn || !ev.changedTouches.length) return;
    swOn = false;
    const dx = ev.changedTouches[0].clientX - swX, dy = ev.changedTouches[0].clientY - swY;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    const dir = dx < 0 ? 1 : -1, side = dir > 0 ? "left" : "right";
    if (S.sub && dir < 0 && swX < 32) { goBack(); return; }

    if (activeScreen() === "schedule") {
      const d = (cget(pathFor("schedule")) || {}).data;
      const mon = parseISO(mondayOf(S.week));
      const maxIdx = ((d && d.lessons) || []).some((l) => l.date === iso(addDays(mon, 6))) ? 6 : 5;
      const next = Math.round((parseISO(S.day || iso(mon)) - mon) / 864e5) + dir;
      if (next >= 0 && next <= maxIdx) { haptic(); S.day = iso(addDays(mon, next)); repaint(side); }
      else if (Math.abs(S.week + dir) <= 8) {
        haptic(); S.week += dir;
        S.day = iso(addDays(parseISO(mondayOf(S.week)), dir > 0 ? 0 : 5));
        load({ anim: side });
      }
      return;
    }

    const btns = [...view.querySelectorAll(".seg button")];
    const n = btns[btns.findIndex((b) => b.classList.contains("on")) + dir];
    if (!n || !btns.some((b) => b.classList.contains("on"))) return;
    haptic();
    actions[n.dataset.a](n, ev);
    view.classList.remove("enter-fade", "enter-left", "enter-right");
    void view.offsetWidth;
    view.classList.add(`enter-${side}`);
  }, { passive: true });

  // живое обновление ползунка пары
  setInterval(() => {
    if (!document.hidden && sheetBg.hidden && /^(home|schedule)$/.test(activeScreen())) repaint();
  }, 20000);

  if (tg) {
    try { tg.BackButton && tg.BackButton.onClick(goBack); } catch (e) {}
  }
  let idleTimer = 0;
  const lockAndRepaint = () => {
    if (!VAULT.unlocked && !VAULT.token) return;
    lockVaultSilent();
    if (activeScreen() === "vault") paint("vault", null, { anim: false });
  };
  const armIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(lockAndRepaint, 5 * 60e3); };
  ["click", "input", "touchstart"].forEach((e) => document.addEventListener(e, armIdle, { passive: true }));
  try { tg && tg.onEvent("deactivated", lockAndRepaint); } catch (e) {}

  load();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (VAULT.unlocked || VAULT.token) {
        lockVaultSilent();
        if (activeScreen() === "vault") paint("vault", null, { anim: false });
      }
    } else if (activeScreen() !== "vault") {
      load({ anim: false });
    }
  });
}

// ---------------------------------------------------------------- Demo API (for instant preview without Telegram)
const demoCloudItems = [
  { id: 101, kind: "photo", category: "study", title: "Доска по эконометрике", summary: "", content: "", has_file: true, has_thumb: false, file_name: "", mime_type: "image/jpeg", backed_up: true, pinned: true, created_at: "2026-12-26T10:15:00" },
  { id: 102, kind: "link", category: "links", title: "Telegram Mini Apps Docs", summary: "", content: "https://core.telegram.org/bots/webapps", has_file: false, has_thumb: false, file_name: "", mime_type: "", backed_up: false, pinned: false, created_at: "2026-12-25T18:40:00" },
  { id: 103, kind: "text", category: "notes", title: "Список книг на каникулы", summary: "", content: "1. Думай медленно… решай быстро\n2. Чёрный лебедь", has_file: false, has_thumb: false, file_name: "", mime_type: "", backed_up: false, pinned: false, created_at: "2026-12-24T14:20:00" },
];
const demoVaultState = { configured: true, password: "demo-password", items: [
  { id: 201, kind: "text", title: "Резервные коды", content: "ABCD-1234-EFGH-5678", file_name: "", has_file: false, backed_up: true, pinned: true, created_at: "2026-12-20T09:00:00" },
]};
const demoToggleState = { bot_briefing_on: true, bot_finance_on: true, bot_model_footer: true, morning_on: true, lesson_alert_on: true, prep_on: true, changes_on: true, nb_on: true, tasks_on: true, grades_on: true, deadlines_on: true, exams_on: true };

function demoApi(path, method, body) {
  const today = nowTk().iso, base = parseISO(today);
  const q = new URLSearchParams(path.split("?")[1] || ""), kind = path.split("?")[0];
  const sems = { codes: ALL_SEM_CODES, current: "13" };
  const sem = sems.codes.includes(q.get("semester")) ? q.get("semester") : "13";
  const wait = (v) => new Promise((r) => setTimeout(() => r(v), 25));
  const d = (n) => iso(addDays(base, n));
  const sc = (name, ball, max) => ({ name, ball, max, pct: max ? Math.round((ball / max) * 1000) / 10 : null });

  const makeSched = (off) => {
    const mon = addDays(parseISO(mondayOf(0)), off * 7);
    const plan = [
      ["1", "08:00", "09:20", "Философия", "Лекция", "3-101", "3-korpus", "KOCHKORKOVA G. D."],
      ["2", "09:30", "10:50", "Iqtisodiy siyosat", "Лекция", "5-406", "5-korpus", "ABDULLAYEV A. M."],
      ["3", "11:00", "12:20", "Statistika", "Практика", "1-Galereya", "Galereya o'quv binolari", "SAVINOVA G. A."],
    ];
    const lessons = [];
    [0, 1, 2, 3, 4, 5].forEach((i) => plan.forEach((p, j) => {
      if ((i + j) % 4 !== 3) lessons.push({ date: iso(addDays(mon, i)), pair: `${p[0]} пара`, start: p[1], end: p[2], subject: p[3], type: p[4], room: p[5], building: p[6], teacher: p[7], group: "89-25" });
    }));
    return { today, monday: iso(mon), sunday: iso(addDays(mon, 6)), published: Math.abs(off) < 3, lessons: Math.abs(off) < 3 ? lessons : [] };
  };
  const makeGrades = () => {
    const subjects = [
      { id: "149", name: "Философия", kind: "Обязательные", load: 120, credit: 4, overall: sc("Umumiy", 18, 20), grade5: 5, current: sc("Joriy", 0, 30), mid: sc("Oraliq", 18, 20), final: sc("Yakuniy", 0, 50), extra: [] },
      { id: "151", name: "Statistika", kind: "Обязательные", load: 180, credit: 6, overall: sc("Umumiy", 41, 50), grade5: 4, current: sc("Joriy", 24, 30), mid: sc("Oraliq", 17, 20), final: sc("Yakuniy", 0, 50), extra: [] },
      { id: "152", name: "Iqtisodiy siyosat", kind: "Обязательные", load: 150, credit: 5, overall: sc("Umumiy", 44, 50), grade5: 5, current: sc("Joriy", 26, 30), mid: sc("Oraliq", 18, 20), final: sc("Yakuniy", 0, 50), extra: [] },
      { id: "153", name: "Ekonometrikaga kirish", kind: "Обязательные", load: 150, credit: 5, overall: sc("Umumiy", 40, 50), grade5: 4, current: sc("Joriy", 23, 30), mid: sc("Oraliq", 17, 20), final: sc("Yakuniy", 0, 50), extra: [] },
    ];
    return { semesters: sems, perf: { semester: sem, semester_no: semNo(sem), period: "09.2026 – 01.2027", subjects, credits: 20, avg_pct: 84.5, gpa_calc: 4.4 } };
  };
  const makeNb = () => ({
    semesters: sems,
    report: {
      semester: sem, semester_no: semNo(sem), limit_pct: 25, total_hours: 16, excused_total: 20,
      rows: [
        { subject: "Iqtisodiy siyosat", hours: 4, pairs: 2, excused_h: 2, limit_hours: 18, status: "ok", left_pairs: 7, records: [{ date: today, pair: "2", start: "09:30", type: "Лекция", teacher: "ABDULLAYEV A. M.", unexcused_h: 2 }] },
        { subject: "Statistika", hours: 12, pairs: 6, excused_h: 18, limit_hours: 15, status: "warn", left_pairs: 1, records: [{ date: d(-4), pair: "3", start: "11:00", type: "Практика", teacher: "SAVINOVA G. A.", unexcused_h: 2 }] },
      ],
    },
  });
  const makeTasks = () => ({
    semesters: sems, semester: sem, semester_no: semNo(sem), count: 2,
    tasks: [
      { id: "1", title: "Самостоятельная работа №3", subject: "Ekonometrikaga kirish", description: "Решите задачи и прикрепите отчёт в Excel.", kind: "Задача", lesson_type: "Практика", teacher: "OXUNOV D. M.", max_ball: 5, mark: null, status_code: "11", issued: true, submitted: false, graded: false, overdue: false, deadline: `${d(4)} 19:00`, attempts: "0/3", files: [{ name: "task3.xlsx", size: 184000, ext: "xlsx" }], my_files: [], sent_at: null },
      { id: "2", title: "1-mustaqil ish", subject: "Iqtisodiy siyosat", description: "Подготовить презентацию по теме.", kind: "Задача", lesson_type: "Лекция", teacher: "ABDULLAYEV A. M.", max_ball: 10, mark: 10, status_code: "13", issued: false, submitted: false, graded: true, overdue: false, deadline: `${d(-2)} 09:50`, attempts: "1/2", files: [], my_files: [], sent_at: `${d(-3)} 12:52`, teacher_comment: "10" },
    ],
  });
  const makeExams = () => ({ semesters: sems, semester: sem, semester_no: semNo(sem), today, exams: [{ id: "1", subject: "Statistika", kind: "2-ON", group: "2", sheet: 1, date: d(5), start: "10:00", end: "11:20", room: "1-309", teacher: "SAVINOVA G. A." }] });
  const makeContract = () => ({ gpa: 4.4, speciality: "Iqtisodiyot (Экономика)", course: "2-курс", form: "Очная", year: "2026-2027", total: 12000000, paid: 3360000, remaining: 8640000, paid_pct: 28.0 });

  if (method === "POST") {
    if (kind === "cloud/action" && body) {
      const idx = demoCloudItems.findIndex((x) => x.id === Number(body.id));
      if (idx >= 0) {
        if (body.action === "delete") demoCloudItems.splice(idx, 1);
        if (body.action === "pin") demoCloudItems[idx].pinned = true;
        if (body.action === "unpin") demoCloudItems[idx].pinned = false;
        if (body.action === "backup_item") demoCloudItems[idx].backed_up = true;
        if (body.action === "protect") {
          const [mv] = demoCloudItems.splice(idx, 1);
          demoVaultState.items.unshift({ ...mv, backed_up: false });
        }
      }
      return wait({ ok: true });
    }
    if (kind === "cloud/backup") return wait({ ok: true, folder: "Jarvis Cloud", items_total: demoCloudItems.length, files_uploaded: 1, files_skipped: 0 });
    if (kind === "vault/setup") { demoVaultState.configured = true; demoVaultState.password = body.password; return wait({ ok: true, token: "demo-tok" }); }
    if (kind === "vault/unlock") {
      if (body.password !== demoVaultState.password) return Promise.reject({ kind: "vault_auth", message: "Неверный мастер-ключ (демо: demo-password)" });
      return wait({ ok: true, token: "demo-tok" });
    }
    if (kind === "vault/lock") return wait({ ok: true });
    if (kind === "vault/passwd") { demoVaultState.password = body.new_password; return wait({ ok: true, token: "demo-tok-2" }); }
    if (kind === "vault/add") {
      const nid = Date.now();
      demoVaultState.items.unshift({ id: nid, kind: "text", title: body.title || "Запись", content: body.content || "", file_name: "", has_file: false, backed_up: false, pinned: false, created_at: new Date().toISOString().slice(0, 19) });
      return wait({ ok: true, id: nid });
    }
    if (kind === "vault/action" && body) {
      const idx = demoVaultState.items.findIndex((x) => x.id === Number(body.id));
      if (idx >= 0) {
        if (body.action === "delete") demoVaultState.items.splice(idx, 1);
        if (body.action === "pin") demoVaultState.items[idx].pinned = true;
        if (body.action === "unpin") demoVaultState.items[idx].pinned = false;
      }
      return wait({ ok: true });
    }
    if (kind === "vault/backup") return wait({ ok: true, folder: "Jarvis Protected", items_total: demoVaultState.items.length, files_uploaded: 0, files_skipped: 0 });
    if (kind === "resources/zip") return wait({ ok: true, filename: "Statistika_sem3.zip", files_count: 5, skipped_count: 0, total_size: 4200000, sent_to_chat: Boolean(body && body.send_to_chat), download_url: "" });
    if (kind === "settings" && body) {
      if (body.key) demoToggleState[body.key] = Boolean(body.value);
      if (body.pref_key) saveNotifPref(body.pref_key, body.pref_value);
    }
    return wait({ ok: true });
  }
  if (kind === "dashboard") return wait({ today, semesters: sems, schedule: makeSched(0), tasks: makeTasks(), nb: makeNb(), grades: makeGrades(), exams: makeExams(), contract: makeContract() });
  if (kind === "schedule") return wait(makeSched(Number(q.get("week") || 0)));
  if (kind === "nb") return wait(makeNb());
  if (kind === "grades") return wait(makeGrades());
  if (kind === "tasks") return wait(makeTasks());
  if (kind === "exams") return wait(makeExams());
  if (kind === "contract") return wait(makeContract());
  if (kind === "resources") {
    if (q.get("subject")) return wait({ semesters: sems, semester: sem, subject_id: q.get("subject"), resources: [{ id: "1", title: "Тема 1. Введение и основные понятия", comment: "Конспект лекции и презентация.", kind: "Лекция", languages: ["Русский"], teacher: "SAVINOVA G. A.", items: [{ type: "Презентация", url: "", files: [{ name: "lecture_01.pptx", size: 1850000, ext: "pptx" }, { name: "summary_01.pdf", size: 420000, ext: "pdf" }] }], files_count: 2 }] });
    return wait({ semesters: sems, semester: sem, subjects: [{ id: "149", name: "Философия", credit: 4, resources: 12 }, { id: "151", name: "Statistika", credit: 6, resources: 18 }] });
  }
  if (kind === "cloud") return wait({ items: demoCloudItems, vault_configured: demoVaultState.configured });
  if (kind === "vault/status") return wait({ configured: demoVaultState.configured, unlocked: Boolean(VAULT.token) });
  if (kind === "vault/items") return wait({ items: demoVaultState.items });
  if (kind === "settings") {
    const allKeys = [...BOT_TOGGLE_META, ...HEMIS_TOGGLE_META];
    return wait({ auth_failed: false, last_ok_at: new Date().toISOString(), prefs: getNotifPrefs(), toggles: allKeys.map(([key, label]) => ({ key, label, on: key in demoToggleState ? demoToggleState[key] : true })) });
  }
  return wait({});
}

if (typeof module !== "undefined") {
  module.exports = { renderHome, renderSchedule, renderStudy, renderSubjectDetail, renderGpa, renderNb, renderGrades, renderExams, renderTasks, renderTaskDetail, renderResources, RENDER, TABS, renderCloud, renderVault, VAULT, renderCabinet, renderSettings, demoApi, S, esc, pathFor };
}

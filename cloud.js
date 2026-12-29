// ---------------------------------------------------------------- Облако: лента, кэш превью, загрузка
// Всё кэшируемое здесь — только открытое «Облако». Защищённая папка сюда не попадает никогда (см. VAULT в app.js).
(function () {
  "use strict";
  const CACHE_NAME = "jv-thumbs";
  const DB_NAME = "jv-cloud";
  const LIMIT = 50 * 1024 * 1024;
  const POOL = 5; // одновременно не больше 5 запросов превью
  const FILTERS = [["all", "Все"], ["media", "Медиа"], ["links", "Ссылки"], ["files", "Файлы"], ["notes", "Заметки"], ["important", "Важное"]];
  const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

  // ------------------------------------------------------------ чистые функции
  const localDay = (isoStamp) => new Date(Date.parse(isoStamp) + 5 * 3600e3).toISOString().slice(0, 10); // UTC+5
  function dayLabel(day, today) {
    if (day === today) return "Сегодня";
    if (day === new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10)) return "Вчера";
    const [y, m, d] = day.split("-").map(Number);
    return `${d} ${MONTHS_GEN[m - 1]}${String(y) === today.slice(0, 4) ? "" : ` ${y}`}`;
  }
  const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;

  // ------------------------------------------------------------ кэш (Cache API + IndexedDB)
  let dbPromise = null;
  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore("thumbs", { keyPath: "uuid" });
          req.result.createObjectStore("meta", { keyPath: "key" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return dbPromise;
  }
  async function idb(store, mode, fn) {
    const d = await db();
    if (!d) return undefined;
    return new Promise((resolve) => {
      try {
        const tx = d.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req && req.result);
        tx.onerror = tx.onabort = () => resolve(undefined);
      } catch (e) { resolve(undefined); }
    });
  }
  const cacheKey = (uuid) => `${location.origin}/__thumb__/${uuid}`;
  async function cachedBlob(uuid) {
    try {
      const hit = await (await caches.open(CACHE_NAME)).match(cacheKey(uuid));
      if (!hit) return null;
      idb("thumbs", "readwrite", (s) => { const g = s.get(uuid); g.onsuccess = () => g.result && s.put({ ...g.result, used: Date.now() }); });
      return await hit.blob();
    } catch (e) { return null; }
  }
  async function stats() {
    const rows = (await idb("thumbs", "readonly", (s) => s.getAll())) || [];
    return { count: rows.length, size: rows.reduce((a, r) => a + r.size, 0), rows };
  }
  async function evict(uuid) {
    try { await (await caches.open(CACHE_NAME)).delete(cacheKey(uuid)); } catch (e) {}
    await idb("thumbs", "readwrite", (s) => s.delete(uuid));
  }
  async function storeBlob(uuid, blob) {
    try {
      await (await caches.open(CACHE_NAME)).put(cacheKey(uuid), new Response(blob));
      await idb("thumbs", "readwrite", (s) => s.put({ uuid, size: blob.size, used: Date.now() }));
      const all = await stats();
      if (all.size <= LIMIT) return;
      let size = all.size;
      for (const row of all.rows.sort((a, b) => a.used - b.used)) { // LRU
        if (size <= LIMIT) break;
        await evict(row.uuid);
        size -= row.size;
      }
    } catch (e) {}
  }

  // ------------------------------------------------------------ модуль
  function create(ctx) {
    const { $, view, sheet, sheetBg, api, apiBase, initData, demo, esc, ico, toast, haptic, repaint, plural, sizeKb, isActive, closeSheet, confirmTap, handleError } = ctx;
    const C = {
      filter: "all", linkKind: "all", query: "", month: null, trash: false, pinnedOpen: true,
      items: [], pinned: [], cursor: null, total: 0, meta: {}, loaded: false, loading: false, error: "", seq: 0,
    };
    const urls = new Map();     // uuid -> objectURL
    const queue = [];           // uuid, ждущие загрузки
    const running = new Map();  // uuid -> AbortController
    const missing = new Set();
    let observer = null, moreObserver = null, searchTimer = 0;

    // ---------- лента
    const params = (cursor) => {
      const p = new URLSearchParams({ limit: "25" });
      if (C.filter !== "all") p.set("kind", C.filter);
      if (C.filter === "links" && C.linkKind !== "all") p.set("link_kind", C.linkKind);
      if (C.query.trim()) p.set("q", C.query.trim());
      if (C.month) p.set("month", C.month);
      if (C.trash) p.set("trash", "1");
      if (cursor) p.set("cursor", cursor);
      return `cloud?${p}`;
    };
    const apply = (data) => {
      C.items = data.items || [];
      C.pinned = data.pinned || [];
      C.cursor = data.next_cursor || null;
      C.total = data.total || 0;
      C.meta = data;
      C.loaded = true;
    };
    const paintIfActive = () => { if (isActive()) repaint(); };

    async function fetchFirst(path, etag) {
      if (demo) return { data: await api(path) };
      const headers = { "X-Telegram-Init-Data": initData };
      if (etag) headers["If-None-Match"] = etag;
      let res;
      try { res = await fetch(`${apiBase}/api/${path}`, { headers, cache: "no-store" }); }
      catch (e) { throw { kind: "network" }; }
      if (res.status === 304) return { same: true };
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw { message: body.message || "Не удалось загрузить Облако" };
      return { data: body, etag: res.headers.get("ETag") };
    }

    async function refresh() {
      const my = ++C.seq, path = params();
      C.error = "";
      const cached = demo ? null : await idb("meta", "readonly", (s) => s.get(path)); // stale-while-revalidate
      if (my !== C.seq) return;
      if (cached) { apply(cached.data); paintIfActive(); }
      C.loading = true;
      try {
        const res = await fetchFirst(path, cached && cached.etag);
        if (my !== C.seq) return;
        if (!res.same) {
          apply(res.data);
          if (!demo && !C.query) idb("meta", "readwrite", (s) => s.put({ key: path, data: res.data, etag: res.etag }));
        }
      } catch (e) {
        if (my !== C.seq) return;
        if (!C.loaded) C.error = e.message || "Нет связи с сервером";
        else toast("Нет связи — показаны кэшированные данные");
      }
      C.loading = false;
      paintIfActive();
    }

    async function loadMore() {
      if (C.loading || !C.cursor) return;
      const my = C.seq;
      C.loading = true;
      try {
        const data = await api(params(C.cursor));
        if (my !== C.seq) return;
        const seen = new Set(C.items.map((x) => x.uuid));
        C.items = C.items.concat((data.items || []).filter((x) => !seen.has(x.uuid)));
        C.cursor = data.next_cursor || null;
      } catch (e) { toast("Не удалось подгрузить ещё"); }
      finally { if (my === C.seq) C.loading = false; }
      paintIfActive();
    }

    function reset() { C.items = []; C.pinned = []; C.cursor = null; C.loaded = false; C.total = 0; window.scrollTo(0, 0); repaint(); refresh(); }
    async function invalidate() { await idb("meta", "readwrite", (s) => s.clear()); }

    // ---------- превью: пул с отменой
    function setImage(uuid) {
      const url = urls.get(uuid);
      view.querySelectorAll(`[data-thumb="${uuid}"]`).forEach((el) => { el.innerHTML = `<img src="${url}" alt="">`; el.removeAttribute("data-thumb"); });
    }
    function pump() {
      while (running.size < POOL && queue.length) {
        const uuid = queue.shift();
        if (urls.has(uuid)) { setImage(uuid); continue; }
        const ctrl = new AbortController();
        running.set(uuid, ctrl);
        (async () => {
          let blob = await cachedBlob(uuid);
          if (!blob && !ctrl.signal.aborted) {
            const res = await fetch(`${apiBase}/api/cloud/thumb/${uuid}`, { headers: { "X-Telegram-Init-Data": initData }, signal: ctrl.signal, cache: "no-store" });
            if (res.ok) { blob = await res.blob(); storeBlob(uuid, blob); }
            else if (res.status === 404) missing.add(uuid);
          }
          if (blob && !ctrl.signal.aborted) { urls.set(uuid, URL.createObjectURL(blob)); setImage(uuid); }
        })().catch(() => {}).finally(() => { if (running.get(uuid) === ctrl) running.delete(uuid); pump(); });
      }
    }
    function watch() {
      if (observer) observer.disconnect();
      if (moreObserver) moreObserver.disconnect();
      if (typeof IntersectionObserver === "undefined") return;
      if (!demo) {
        observer = new IntersectionObserver((entries) => {
          for (const e of entries) {
            const uuid = e.target.dataset.thumb;
            if (!uuid) continue;
            if (e.isIntersecting) {
              if (urls.has(uuid)) setImage(uuid);
              else if (!running.has(uuid) && !queue.includes(uuid) && !missing.has(uuid)) queue.push(uuid);
            } else {
              const i = queue.indexOf(uuid);
              if (i >= 0) queue.splice(i, 1);
              if (running.has(uuid)) { running.get(uuid).abort(); running.delete(uuid); } // ушла с экрана
            }
          }
          pump();
        }, { rootMargin: "200px 0px" });
        view.querySelectorAll("[data-thumb]").forEach((el) => observer.observe(el));
      }
      const more = view.querySelector("#cloudMore");
      if (more) {
        moreObserver = new IntersectionObserver((e) => { if (e[0].isIntersecting) loadMore(); }, { rootMargin: "600px 0px" });
        moreObserver.observe(more);
      }
    }
    function mount() {
      const top = document.getElementById("topbar");
      if (top) document.documentElement.style.setProperty("--topbar-h", `${top.offsetHeight}px`);
      watch();
    }

    // ---------- разметка
    const kindIcon = (k) => ({ photo: "image", video: "video", link: "link", file: "file" })[k] || "clipboard";
    const badge = (it) => it.sync_status === "error" ? '<i class="sync-err" title="Не выгружено на Диск">!</i>'
      : it.sync_status === "pending" ? '<i class="sync-wait" title="Ждёт выгрузки">⋯</i>' : "";
    const thumb = (it) => {
      if (urls.has(it.uuid)) return `<span class="c-thumb"><img src="${urls.get(it.uuid)}" alt=""></span>`;
      return `<span class="c-thumb" ${it.has_thumb ? `data-thumb="${esc(it.uuid)}"` : ""}>${ico(kindIcon(it.kind))}</span>`;
    };
    function sub(it) {
      if (it.kind === "link") { try { return new URL(it.content).hostname.replace(/^www\./, ""); } catch (e) {} }
      return it.summary || it.file_name || "";
    }
    const tile = (it) => `<button class="c-tile" data-a="cloudopen" data-uuid="${esc(it.uuid)}">${thumb(it)}<span class="c-badges">${it.pinned ? ico("pin") : ""}${it.kind === "video" ? "▶" : ""}${badge(it)}</span><span class="c-cap">${esc(it.title || "Фото")}</span></button>`;
    const row = (it) => `<button class="c-row" data-a="cloudopen" data-uuid="${esc(it.uuid)}">${thumb(it)}<span class="c-body"><b>${esc(it.title || "Запись")}</b><small>${esc(sub(it))}</small></span>${badge(it)}</button>`;
    const block = (items) => {
      const media = items.filter((x) => x.kind === "photo" || x.kind === "video");
      const rest = items.filter((x) => x.kind !== "photo" && x.kind !== "video");
      return `${media.length ? `<div class="c-grid">${media.map(tile).join("")}</div>` : ""}${rest.length ? `<div class="c-list">${rest.map(row).join("")}</div>` : ""}`;
    };

    function render() {
      const vault = `<button class="vault-entry" data-a="openvault"><div class="vault-entry-ico">${ico("lock")}</div><div class="vault-entry-body"><b>Защищённая папка</b><small>Открывается только мастер-ключом</small></div>${ico("right")}</button>`;
      const search = `<div class="cloud-bar"><div class="cloud-search">${ico("search")}<input id="cloudSearchInput" type="search" value="${esc(C.query)}" placeholder="Поиск по Облаку…" autocomplete="off">${C.query ? '<button class="cloud-clear" data-a="cloudclear" aria-label="Очистить">×</button>' : ""}</div></div>`;
      const pills = `<div class="cloud-pills">${FILTERS.map(([k, l]) => `<button class="cloud-pill ${C.filter === k ? "on" : ""}" data-a="cloudfilter" data-k="${k}">${l}</button>`).join("")}</div>`;
      const links = C.filter === "links" ? `<div class="seg">${[["all", "Все"], ["video", "Видео"], ["other", "Остальные"]].map(([k, l]) => `<button class="${C.linkKind === k ? "on" : ""}" data-a="linkkind" data-k="${k}">${l}</button>`).join("")}</div>` : "";
      const bar = `<div class="cloud-meta-row"><span>${C.trash ? "Корзина · " : ""}${C.total} ${plural(C.total, "запись", "записи", "записей")}</span><button class="cloud-mini-btn" data-a="cloudmenu">⚙︎ <span>Облако${C.meta.errors ? ` · ${C.meta.errors} ⚠` : ""}</span></button></div>`;
      const chips = (C.month ? `<button class="c-chip" data-a="cloudmonth" data-m="">${monthLabel(C.month)} и раньше ×</button>` : "")
        + (C.trash ? '<button class="c-chip" data-a="cloudtrash">Выйти из корзины ×</button>' : "");
      const offer = C.meta.restore_offer ? `<div class="card c-offer"><b>На Google Диске есть сохранённое Облако</b><p>База пуста — можно восстановить записи.</p><button class="btn sm block" data-a="cloudrestoresheet">Восстановить с Диска</button></div>` : "";
      let body;
      if (C.error) body = `<div class="card empty-box"><b>Ошибка загрузки</b><p>${esc(C.error)}</p><button class="btn sm" data-a="retry">Повторить</button></div>`;
      else if (!C.loaded) body = '<div class="skel" style="height:68px"></div>'.repeat(4);
      else if (!C.items.length && !C.pinned.length) body = `<div class="card empty-box"><div class="empty-ico">${ico("cloud")}</div><b>${C.trash ? "Корзина пуста" : C.query || C.filter !== "all" || C.month ? "Ничего не найдено" : "Облако пока пусто"}</b><p>${C.trash ? "Удалённое хранится 7 дней." : "Пересылай боту сообщения, ссылки, фото и файлы."}</p></div>`;
      else {
        const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
        const groups = [];
        for (const it of C.items) {
          const day = localDay(it.created_at);
          if (!groups.length || groups[groups.length - 1].day !== day) groups.push({ day, items: [] });
          groups[groups.length - 1].items.push(it);
        }
        const pinned = C.pinned.length ? `<button class="c-pinned-head" data-a="cloudpinned">${ico("pin")} Закреплённые · ${C.pinned.length} <span>${C.pinnedOpen ? "▾" : "▸"}</span></button>${C.pinnedOpen ? block(C.pinned) : ""}` : "";
        body = pinned + groups.map((g) => `<section class="c-day"><div class="c-date"><button data-a="cloudtimeline">${dayLabel(g.day, today)}</button></div>${block(g.items)}</section>`).join("")
          + (C.cursor ? '<div id="cloudMore" class="skel" style="height:68px"></div>' : "");
      }
      return vault + offer + search + pills + links + bar + chips + body;
    }

    // ---------- листы
    const openSheet = (title, html) => { sheet.innerHTML = `<div class="sheet-handle"></div><div class="sheet-title">${esc(title)}</div>${html}`; sheetBg.hidden = false; };
    const act = (a, label, icon, extra = "", cls = "") => `<button class="sheet-act-btn ${cls}" data-a="${a}" ${extra}>${icon ? ico(icon) : ""}<span>${label}</span></button>`;
    const find = (uuid) => C.pinned.concat(C.items).find((x) => x.uuid === uuid);

    function itemSheet(it) {
      const id = `data-uuid="${esc(it.uuid)}"`;
      const cloudact = (name, label, icon, cls) => act("cloudact", label, icon, `data-act="${name}" ${id}`, cls);
      const when = `${dayLabel(localDay(it.created_at), "0000-00-00")}`;
      const state = it.sync_status === "synced" ? "на Диске ✓" : it.sync_status === "error" ? `не выгружено: ${it.sync_error || "ошибка"}` : "ждёт выгрузки";
      const tags = (it.tags || []).map((t) => `<span class="c-tag">#${esc(t)}</span>`).join("");
      const text = it.content || (it.file_name ? `📎 ${it.file_name}${it.file_size ? ` · ${sizeKb(it.file_size)}` : ""}` : "");
      const buttons = C.trash
        ? cloudact("restore", "Восстановить", "refresh", "primary") + cloudact("purge", "Удалить навсегда", "trash", "danger")
        : cloudact("send", "В чат", "send", "primary")
          + (it.kind === "link" ? act("openlink", "Открыть", "link", `data-url="${esc(it.content)}"`) : it.content ? act("copy", "Копировать", "copy", `data-text="${esc(it.content)}"`) : "")
          + cloudact(it.pinned ? "unpin" : "pin", it.pinned ? "Открепить" : "Закрепить", "pin")
          + cloudact("protect", "В защищённую", "lock")
          + (it.sync_status !== "synced" ? cloudact("retry_sync", "Повторить", "cloud") : "")
          + cloudact("delete", "В корзину", "trash", "danger");
      openSheet(it.title || "Запись", `<div class="c-note">${esc(when)} · ${esc(state)}</div>${it.summary ? `<div class="sheet-body-text">${esc(it.summary)}</div>` : ""}${text ? `<div class="sheet-body-text">${esc(text)}</div>` : ""}${tags ? `<div>${tags}</div>` : ""}<div class="sheet-actions">${buttons}</div>`);
    }

    async function menuSheet() {
      const s = await stats();
      const trash = C.meta.trash || 0, pending = C.meta.pending || 0, errors = C.meta.errors || 0;
      openSheet("Облако", `<div class="c-note">Кэш: ${(s.size / 1048576).toFixed(1)} МБ (${s.count} превью)</div>
        <div class="c-note">${C.meta.drive === false ? "Google Диск не настроен" : `Ждут выгрузки: ${pending} · с ошибкой: ${errors}`}</div>
        <div class="sheet-actions">${act("cloudclearcache", "Очистить кэш", "trash")}${act("cloudsync", "Синхронизировать", "cloud")}${act("cloudtrash", C.trash ? "К ленте" : `Корзина (${trash})`, "trash")}${act("cloudrestoresheet", "Восстановить с Диска", "refresh")}</div>`);
    }

    const restoreSheet = () => openSheet("Восстановить с Диска", `<p class="c-note">Записи добавятся по постоянному ID, более свежие не перезапишутся. Для Защищённой папки нужен прежний мастер-ключ.</p>
      <input id="restorePw" class="vault-input" type="password" placeholder="Мастер-ключ (можно позже)" autocomplete="off">
      <input id="restorePw2" class="vault-input" type="password" placeholder="Ключ раздела «Секретное», если был" autocomplete="off">
      <button class="vault-primary-btn" data-a="cloudrestore">Восстановить</button>`);

    async function timelineSheet() {
      try {
        const { months } = await api("cloud/timeline");
        openSheet("Перейти к месяцу", `<div class="c-months">${C.month ? '<button data-a="cloudmonth" data-m=""><b>Самые новые</b></button>' : ""}${(months || []).map((m) => `<button data-a="cloudmonth" data-m="${esc(m.month)}"><b>${monthLabel(m.month)}</b><span>${m.count}</span></button>`).join("")}</div>`);
      } catch (e) { toast("Не удалось получить список месяцев"); }
    }

    async function forget(uuid) {
      if (urls.has(uuid)) { URL.revokeObjectURL(urls.get(uuid)); urls.delete(uuid); }
      await evict(uuid);
      await invalidate();
    }

    const actions = {
      cloudfilter: (el) => { C.filter = el.dataset.k; C.month = null; reset(); },
      linkkind: (el) => { C.linkKind = el.dataset.k; reset(); },
      cloudclear: () => { C.query = ""; reset(); },
      cloudpinned: () => { C.pinnedOpen = !C.pinnedOpen; repaint(); },
      cloudopen: (el) => { const it = find(el.dataset.uuid); if (it) itemSheet(it); },
      cloudmenu: menuSheet,
      cloudtimeline: timelineSheet,
      cloudmonth: (el) => { closeSheet(); C.month = el.dataset.m || null; C.trash = false; reset(); },
      cloudtrash: () => { closeSheet(); C.trash = !C.trash; C.month = null; reset(); },
      cloudrestoresheet: restoreSheet,
      cloudact: async (el) => {
        const name = el.dataset.act, uuid = el.dataset.uuid;
        if (name === "purge" && !confirmTap(el)) return;
        el.disabled = true;
        try {
          const res = await ctx.post("cloud/action", { action: name, uuid }, 60000);
          if (["delete", "protect", "purge"].includes(name)) await forget(uuid);
          else await invalidate();
          closeSheet();
          toast({ send: "Отправлено в чат ✅", delete: "В корзине на 7 дней", restore: "Восстановлено", purge: "Удалено навсегда", retry_sync: "Повторяю выгрузку" }[name]
            || (name === "protect" ? (res.manifest_ok === false ? "Перенесено. Проверь манифест на Диске" : res.original_left ? "Перенесено. Оригинал в чате удали вручную" : "Перенесено в Защищённую папку 🔒") : "Готово"));
          haptic("success");
          if (name !== "send") refresh();
        } catch (e) { el.disabled = false; handleError(e, "Ошибка"); }
      },
      cloudclearcache: async (el) => {
        el.disabled = true;
        try { await caches.delete(CACHE_NAME); } catch (e) {}
        await idb("thumbs", "readwrite", (s) => s.clear());
        await invalidate();
        urls.forEach((u) => URL.revokeObjectURL(u));
        urls.clear(); missing.clear();
        await menuSheet();
        toast("Кэш очищен");
      },
      cloudsync: async (el) => {
        el.disabled = true;
        try { const r = await ctx.post("cloud/sync", {}); closeSheet(); toast(`Синхронизация запущена${r.queued ? `: ${r.queued}` : ""}`); setTimeout(refresh, 4000); }
        catch (e) { el.disabled = false; handleError(e, "Не удалось синхронизировать"); }
      },
      cloudrestore: async (el) => {
        el.disabled = true;
        el.textContent = "Восстанавливаю…";
        const password = ($("restorePw").value || "").trim(), secret_password = ($("restorePw2").value || "").trim();
        try {
          const r = await ctx.post("cloud/restore-drive", { password, secret_password }, 120000);
          closeSheet();
          await invalidate();
          const extra = r.vault_pending && r.vault_pending.length ? ". Для защищённых записей повтори с мастер-ключом" : "";
          toast((r.warnings && r.warnings[0]) || `Восстановлено: ${r.cloud} + защищённых ${r.vault}${extra}`);
          haptic("success");
          refresh();
        } catch (e) { el.disabled = false; el.textContent = "Восстановить"; handleError(e, "Не удалось восстановить"); }
      },
    };

    function onSearch(input) {
      C.query = input.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        const pos = input.selectionStart;
        await refresh();
        const next = $("cloudSearchInput");
        if (next && isActive()) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (e) {} }
      }, 320);
    }

    return { render, mount, refresh, actions, onSearch };
  }

  const exported = { create, localDay, dayLabel, monthLabel };
  if (typeof window !== "undefined") window.JarvisCloud = exported;
  if (typeof module !== "undefined") module.exports = exported;
})();

/* Familien-App – Oberfläche (ohne Frameworks) */
'use strict';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = null; // Zustand vom Server
const UI = {
  calMode: localStorage.getItem('calMode') || 'monat',
  listFilter: localStorage.getItem('listFilter') || 'alle',
  colorMode: localStorage.getItem('colorMode') || '',
  sel: null,
  calDate: null,
  taskFilter: 'mine',
  shopTab: localStorage.getItem('shopTab') || 'liste',
  later: new Set(JSON.parse(sessionStorage.getItem('later') || '[]')),
};

const CATEGORIES = ['Obst & Gemüse', 'Backwaren', 'Kühlregal', 'Fleisch & Fisch', 'Tiefkühl', 'Vorrat', 'Getränke', 'Drogerie', 'Haushalt', 'Sonstiges'];
const AMOUNTS = ['', '1×', '2×', '3×', '4×', '5×', '6×', '100 g', '250 g', '500 g', '1 kg', '1 l', '2 l', '1 Pck.', '1 Kiste'];
const REPEAT = { none: 'Nie', daily: 'Täglich', weekly: 'Wöchentlich', biweekly: 'Alle 2 Wochen', monthly: 'Monatlich', yearly: 'Jährlich' };
const REMIND_EVENT = { none: 'Keine', '0': 'Zum Termin', '15': '15 Min. vorher', '60': '1 Std. vorher', '1440': '1 Tag vorher', '2880': '2 Tage vorher', '10080': '1 Woche vorher' };
const REMIND_BDAY = { '0': 'Am Tag selbst (8 Uhr)', '1440': '1 Tag vorher', '2880': '2 Tage vorher', '10080': '1 Woche vorher', '20160': '2 Wochen vorher', none: 'Keine' };
const repLabel = (k, days = '') => {
  if (k === 'weekdays') return 'werktags';
  if (k === 'custom') return 'jeden ' + daysLabel(days);
  const v = REPEAT[k] || ''; return v.charAt(0).toLowerCase() + v.slice(1);
};
const PRIO = { hoch: 'Hoch', normal: 'Normal', niedrig: 'Niedrig' };
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/* ---------- Server ---------- */
async function api(action, body) {
  const opt = body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Familienapp': '1' }, body: JSON.stringify(body),
  };
  let res;
  try {
    res = await fetch('api.php?action=' + action, { credentials: 'same-origin', ...opt });
  } catch (e) {
    const err = new Error('Keine Internetverbindung');
    err.offline = true;
    throw err;
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* leer */ }
  if (res.status === 401 && action !== 'login') { S = null; boot(); throw new Error('Bitte neu anmelden'); }
  if (!res.ok) throw new Error(data.error || 'Fehler ' + res.status);
  if (data && data.users && data.me) { saveLocalState(data); setOnline(true); }
  return data;
}

/* ---------- Offline: letzter Stand + Warteschlange für Änderungen ---------- */
const STATE_KEY = 'familie:state', OUTBOX_KEY = 'familie:outbox';
const QUEUEABLE = new Set(['save', 'delete', 'clear_shopping', 'clear_tasks', 'add_shopping', 'favorite']);
let outbox = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
let saveTimer = 0;
function saveLocalState(st) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STATE_KEY, JSON.stringify({ at: Date.now(), st })); } catch (e) { /* Speicher voll */ }
  }, 800);
}
// Beim Schließen/Wechseln sofort sichern, damit offline nichts fehlt
addEventListener('pagehide', () => { if (saveTimer && S) { clearTimeout(saveTimer); try { localStorage.setItem(STATE_KEY, JSON.stringify({ at: Date.now(), st: S })); } catch (e) { /* */ } } });
function saveOutbox() {
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
  updateNetbar();
}
function setOnline(on) {
  if (UI.offline === !on) return;
  UI.offline = !on;
  updateNetbar();
}
const LOCAL_DEFAULTS = {
  shopping: { name: '', category: 'Sonstiges', amount: '', done: 0 },
  tasks: { title: '', note: '', assigned_to: 0, due_date: '', due_time: '', priority: 'normal', repeat: 'none', status: 'offen' },
  events: { kind: 'termin', owner: 0, start_time: '', end_time: '', repeat: 'none', remind: 'none', birth_year: '', note: '' },
  reminders: { owner: 0, time: '09:00', repeat: 'none', note: '', color: '' },
  blocks: { kind: 'cat', category: '', owner: 0, color_by: 'person', repeat: 'none', remind: 'none', note: '', task_id: 0 },
  categories: { color: '#0D9488' },
  recipes: { diet: 'vegetarisch', meals: ['mittag', 'abend'], time: 30, kcal: 0, kid: 0, ing: [], steps: [], source: 'own' },
  pantry: { name: '', brand: '', size: '', ean: '', qty: 1, used: 0, place: 'Vorrat', mhd: '', image: '', category: 'Vorrat' },
};
/* Wartende Neuanlage zu einer vorläufigen (negativen) ID finden */
function queuedCreate(tmp) {
  for (const o of outbox) {
    if (o.action === 'save' && o.body.tmp === tmp) return { o, item: o.body.item };
    if (o.action === 'add_shopping') { const i = (o.body.tmps || []).indexOf(tmp); if (i >= 0) return { o, item: o.body.items[i], i }; }
  }
  return null;
}
/* Änderung sofort auf dem Gerät zeigen. true = in eine wartende Änderung eingearbeitet */
function applyLocal(action, body) {
  const stamp = new Date().toLocaleString('sv-SE').slice(0, 19);
  const list = (t) => S[t] || (S[t] = []);
  const dropCreate = (tmp) => {
    const q = queuedCreate(tmp);
    if (!q) return;
    if (q.o.action === 'save') outbox = outbox.filter((o) => o !== q.o);
    else { q.o.body.items.splice(q.i, 1); q.o.body.tmps.splice(q.i, 1); if (!q.o.body.items.length) outbox = outbox.filter((o) => o !== q.o); }
  };
  if (action === 'save') {
    const id = +body.item.id || 0;
    if (id) {
      const x = list(body.table).find((i) => +i.id === id);
      if (x && body.table === 'pantry' && body.item.qty !== undefined && body.item.used === undefined && body.item.qty < +x.qty) x.used = 0;
      if (x) Object.assign(x, body.item, { updated_at: stamp });
      if (body.item.done_once) { const b = plannedBlock({ id }); if (b) Object.assign(b, { done: 1, task_id: 0 }); }
      if (id < 0) {
        // Eintrag wurde offline angelegt: Änderung in die wartende Neuanlage übernehmen
        const q = queuedCreate(id);
        if (q) { const { id: _ignored, ...rest } = body.item; Object.assign(q.item, rest); }
        return true;
      }
      return false;
    }
    const tmp = -(Date.now() * 10 + Math.floor(Math.random() * 10));
    body.tmp = tmp;
    const item = { ...LOCAL_DEFAULTS[body.table], ...body.item, id: tmp, created_by: me(), created_at: stamp, updated_at: stamp };
    if (body.table === 'tasks' && !body.item.status) item.status = +item.assigned_to && +item.assigned_to !== me() ? 'neu' : 'offen';
    list(body.table).unshift(item);
    return false;
  }
  if (action === 'delete') {
    const id = +body.id;
    const b = body.table === 'blocks' ? list('blocks').find((x) => +x.id === id) : null;
    if (b && +b.task_id && !b.from_task) S.tasks = list('tasks').filter((t) => +t.id !== +b.task_id);
    S[body.table] = list(body.table).filter((i) => +i.id !== id);
    if (id < 0) { dropCreate(id); return true; }
    return false;
  }
  if (action === 'add_shopping') {
    const base = -(Date.now() * 10);
    body.tmps = body.items.map((_, i) => base - i);
    body.items.forEach((it, i) => list('shopping').push({ ...LOCAL_DEFAULTS.shopping, ...it, id: body.tmps[i], created_by: me(), created_at: stamp, updated_at: stamp }));
    return false;
  }
  if (action === 'favorite') {
    S.favorites = (S.favorites || []).filter((f) => !(f.ref === body.ref && +f.created_by === me()));
    if (body.on) S.favorites.push({ ref: body.ref, id: -(Date.now() * 10), created_by: me() });
    return false;
  }
  if (action === 'clear_shopping') {
    list('shopping').filter((x) => +x.done && +x.id < 0).forEach((x) => dropCreate(+x.id));
    S.shopping = list('shopping').filter((x) => !+x.done);
  }
  if (action === 'clear_tasks') {
    const ids = new Set(body.ids.map(Number));
    list('tasks').filter((t) => ids.has(+t.id) && t.status === 'erledigt' && +t.id < 0).forEach((t) => dropCreate(+t.id));
    S.tasks = list('tasks').filter((t) => !(ids.has(+t.id) && t.status === 'erledigt'));
    body.ids = body.ids.filter((x) => +x > 0);
  }
  return false;
}
function queue(action, body) {
  body = JSON.parse(JSON.stringify(body));
  const merged = applyLocal(action, body);
  if (!merged) outbox.push({ action, body });
  saveOutbox();
  saveLocalState(S);
  if (!UI.offlineToast) { UI.offlineToast = true; toast('Offline gespeichert – wird übertragen, sobald wieder Internet da ist'); }
  if (navigator.onLine) flush();
}
/* Änderung schicken; ohne Internet kommt sie in die Warteschlange */
async function send(action, body) {
  if (QUEUEABLE.has(action) && (outbox.length || UI.offline || !navigator.onLine)) { queue(action, body); return S; }
  try {
    return await api(action, body);
  } catch (e) {
    if (e.offline && QUEUEABLE.has(action)) { setOnline(false); queue(action, body); return S; }
    throw e;
  }
}
let flushing = false;
async function flush() {
  if (flushing || !outbox.length) return;
  flushing = true;
  updateNetbar();
  let sent = 0;
  try {
    while (outbox.length) {
      const { action, body } = outbox[0];
      try {
        await api(action, body);
        sent++;
      } catch (e) {
        if (e.offline) { setOnline(false); break; }
        toast('Eine Offline-Änderung ging nicht durch: ' + e.message);
      }
      outbox.shift();
      saveOutbox();
    }
  } finally { flushing = false; }
  if (!outbox.length) {
    UI.offlineToast = false;
    try { S = await api('state'); } catch (e) { /* gleich nochmal */ }
    if (S) render();
    if (sent) toast(sent === 1 ? 'Offline-Änderung übertragen' : `${sent} Offline-Änderungen übertragen`);
  }
  updateNetbar();
}
function updateNetbar() {
  const bar = $('#netbar');
  if (!bar) return;
  const n = outbox.length;
  const wait = n ? ` · ${n} ${n === 1 ? 'Änderung wartet' : 'Änderungen warten'}` : '';
  let text = '';
  if (UI.offline) {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
    const at = saved?.at ? new Date(saved.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
    text = `Offline${at ? ' · Stand ' + at : ''}${wait}`;
  } else if (n) text = `Übertrage ${n} ${n === 1 ? 'Änderung' : 'Änderungen'} …`;
  bar.hidden = !text;
  bar.textContent = text;
  bar.classList.toggle('off', !!UI.offline);
}
window.addEventListener('online', () => { setOnline(true); flush(); refresh(); });
window.addEventListener('offline', () => setOnline(false));

async function mutate(action, body) {
  try {
    const st = await send(action, body);
    if (st && st.users) { S = st; render(); }
    return true;
  } catch (e) { toast(e.message); return false; }
}
const save = (table, item) => mutate('save', { table, item });
const del = (table, id) => mutate('delete', { table, id });

/* ---------- Datum ---------- */
const pad = (n) => String(n).padStart(2, '0');
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // für ISO-Datum/Uhrzeit, schneller als localeCompare
const localYmd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const ymd = (d) => d.toISOString().slice(0, 10);
/* Schnelle Datumsrechnung über Tageszahlen (Tage seit 1.1.1970), mit Zwischenspeicher */
const DAYNUM = new Map(), DAYSTR = new Map();
const toDay = (s) => {
  let n = DAYNUM.get(s);
  if (n === undefined) { if (DAYNUM.size > 20000) DAYNUM.clear(); n = Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5; DAYNUM.set(s, n); }
  return n;
};
const fromDay = (n) => {
  let s = DAYSTR.get(n);
  if (s === undefined) { if (DAYSTR.size > 20000) DAYSTR.clear(); s = new Date(n * 864e5).toISOString().slice(0, 10); DAYSTR.set(n, s); }
  return s;
};
const addDays = (s, n) => fromDay(toDay(s) + n);
const diffDays = (a, b) => toDay(b) - toDay(a);
const weekday = (s) => (toDay(s) + 3) % 7; // 0 = Montag (1.1.1970 war ein Donnerstag)
const monday = (s) => addDays(s, -weekday(s));
const today = () => localYmd();
const FMT_CACHE = new Map();
const fmt = (s, opts = {}) => {
  const key = JSON.stringify(opts);
  let f = FMT_CACHE.get(key);
  if (!f) { f = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...opts }); FMT_CACHE.set(key, f); }
  return f.format(parse(s));
};
/* Einträge nach Datum gruppieren, statt für jeden Tag die ganze Liste zu durchsuchen */
const byDate = (occ) => { const m = new Map(); for (const o of occ) { const a = m.get(o.date); if (a) a.push(o); else m.set(o.date, [o]); } return m; };
const fmtLong = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShort = (s) => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
const toMin = (t) => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
function relDay(s) {
  const d = diffDays(today(), s);
  if (d === 0) return 'heute';
  if (d === 1) return 'morgen';
  if (d === -1) return 'gestern';
  if (d > 1 && d < 7) return fmt(s, { weekday: 'long' });
  return fmtShort(s);
}
function inDays(n) { return n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`; }

/* Wiederholungen: alle Termine zwischen from und to (inklusive) */
function expand(start, repeat, from, to, days = '') {
  const out = [];
  if (!start) return out;
  if (repeat === 'weekdays' || repeat === 'custom') {
    // An bestimmten Wochentagen (1 = Mo … 7 = So)
    const set = new Set(repeat === 'weekdays' ? [1, 2, 3, 4, 5] : String(days || '').split(',').map(Number).filter(Boolean));
    if (!set.size) return expand(start, 'none', from, to);
    if (start > to) return out;
    const end = toDay(to);
    for (let n = toDay(start > from ? start : from); n <= end; n++) if (set.has(((n + 3) % 7) + 1)) out.push(fromDay(n));
    return out;
  }
  if (repeat === 'none' || !repeat) { if (start >= from && start <= to) out.push(start); return out; }
  if (start > to) return out;
  const step = { daily: 1, weekly: 7, biweekly: 14 }[repeat];
  if (step) {
    const k = Math.max(0, Math.ceil(diffDays(start, from) / step));
    const end = toDay(to);
    for (let n = toDay(start) + k * step; n <= end; n += step) out.push(fromDay(n));
    return out;
  }
  const months = repeat === 'yearly' ? 12 : 1;
  const s = parse(start), sy = s.getUTCFullYear(), sm = s.getUTCMonth(), sd = s.getUTCDate();
  const f = parse(from);
  let i = Math.max(0, Math.floor(((f.getUTCFullYear() - sy) * 12 + f.getUTCMonth() - sm) / months) - 1);
  for (; i < 100000; i++) {
    const y = sy + Math.floor((sm + i * months) / 12), m = (sm + i * months) % 12;
    const d = ymd(new Date(Date.UTC(y, m, Math.min(sd, daysInMonth(y, m)))));
    if (d > to) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/* ---------- Personen ---------- */
const me = () => S.me;
const other = () => S.users.find((u) => +u.id !== me())?.id;
const uname = (id) => +id === 0 ? 'Gemeinsam' : (S.users.find((u) => +u.id === +id)?.name || '?');
const cls = (id) => +id === 0 ? '0' : (+id === +S.users[0].id ? '1' : '2');
const initial = (id) => +id === 0 ? '♥' : uname(id).trim().charAt(0).toUpperCase();
const avatar = (id, sm = true) => `<span class="av ${sm ? 'sm' : ''} c${cls(id)}" title="${h(uname(id))}">${h(initial(id))}</span>`;
const ownerOptions = (sel, meLabel) => [
  ...S.users.map((u) => `<option value="${u.id}" ${+sel === +u.id ? 'selected' : ''}>${h(u.name)}${+u.id === me() ? ` (${meLabel || 'ich'})` : ''}</option>`),
  `<option value="0" ${+sel === 0 ? 'selected' : ''}>Gemeinsam</option>`,
].join('');
/* Farben für Zeitblöcke: Person oder Kategorie */
const PCOLOR = { '1': '#1D4ED8', '2': '#C2410C', '0': '#7C3AED' };
const pcolor = (id) => PCOLOR[cls(id)];
const catColor = (name) => (S.categories || []).find((c) => c.name === name)?.color || '#78716C';
const blockColor = (b) => ((UI.colorMode || b.color_by) === 'cat' ? catColor(b.category) : pcolor(b.owner));
const blkC = (o) => (o.color ? ' blk' : '') + (o.ask ? ' ask' : '');
const blkS = (o) => (o.color ? `--bc:${o.color}` : '');
/* Wartet die Aufgabe auf mein „Annehmen“? Gemeinsame nur, wenn die andere Person sie eingeplant hat */
const asksMe = (t) => t.status === 'neu' && (+t.assigned_to === me() || (+t.assigned_to === 0 && !!+t.asked_by && +t.asked_by !== me()));
const askedBy = (t) => +t.asked_by || +t.created_by;
const plannedBlock = (t) => (S.blocks || []).find((b) => b.from_task && +b.task_id === +t.id);
const linkedTask = (b) => (+b.task_id ? S.tasks.find((t) => +t.id === +b.task_id) : null);
const blockDates = (b, from, to) => expand(b.date, b.repeat, from, to, b.days);
const DAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const daysLabel = (days) => String(days || '').split(',').filter(Boolean).map((d) => DAY_SHORT[+d - 1]).join(', ');
const ownerLabel = (id) => (+id === me() ? 'Ich' : uname(id));
const opts = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${h(k)}" ${String(sel) === k ? 'selected' : ''}>${h(v)}</option>`).join('');
const listOpts = (arr, sel) => arr.map((v) => `<option value="${h(v)}" ${v === sel ? 'selected' : ''}>${h(v || '–')}</option>`).join('');

/* ---------- Kalender-Einträge sammeln ---------- */
function occurrences(from, to) {
  const out = [];
  for (const e of S.events) {
    const rep = e.kind === 'geburtstag' ? 'yearly' : e.repeat;
    for (const d of expand(e.date, rep, from, to)) {
      const bday = e.kind === 'geburtstag';
      let title = e.title;
      if (bday) {
        const year = e.birth_year || e.date.slice(0, 4);
        const age = +d.slice(0, 4) - +year;
        title = `Geburtstag ${e.title}${age > 0 && age < 130 ? ` (${age})` : ''}`;
      }
      out.push({ date: d, start: bday ? '' : e.start_time, end: bday ? '' : e.end_time, title, owner: +e.owner, c: bday ? 'b' : cls(e.owner), table: 'events', item: e, bday });
    }
  }
  const linked = new Set((S.blocks || []).map((b) => +b.task_id).filter(Boolean));
  for (const b of S.blocks || []) {
    const t = linkedTask(b);
    for (const d of blockDates(b, from, to)) {
      out.push({ date: d, start: b.start_time, end: b.end_time, title: b.title, owner: +b.owner, c: cls(b.owner), table: 'blocks', item: b, block: true, color: blockColor(b), cat: b.category, done: !!b.done || t?.status === 'erledigt', ask: t?.status === 'neu' });
    }
  }
  for (const t of S.tasks) {
    if (!t.due_date || linked.has(+t.id)) continue;
    const isDone = t.status === 'erledigt';
    for (const d of expand(t.due_date, isDone ? 'none' : t.repeat, from, to, t.days)) {
      if (t.repeat !== 'none' && d !== t.due_date && d < today()) continue;
      out.push({ date: d, start: t.due_time, end: '', title: 'Aufgabe: ' + t.title, owner: +t.assigned_to, c: cls(t.assigned_to), table: 'tasks', item: t, task: true, done: isDone });
    }
  }
  for (const r of S.reminders) {
    for (const d of expand(r.date, r.repeat, from, to)) {
      out.push({ date: d, start: r.time, end: '', title: 'Erinnerung: ' + r.title, owner: +r.owner, c: cls(r.owner), table: 'reminders', item: r, rem: true, color: r.color || '' });
    }
  }
  out.sort((a, b) => cmp(a.date, b.date) || cmp((a.start || ''), b.start || '') || (b.bday ? 1 : 0) - (a.bday ? 1 : 0));
  return out;
}
const timeLabel = (o) => o.start ? (o.end ? `${o.start} – ${o.end}` : o.start) : 'ganztägig';

/* ---------- Aufbau ---------- */
async function boot() {
  try {
    const st = await api('bootstrap');
    if (st.installed === false) return renderNotInstalled();
    if (st.loggedIn === false) return renderLogin(st.users);
    S = st;
    UI.hasRecovery = st.hasRecovery;
    $('#tabs').hidden = false;
    $('#fab').hidden = false;
    if (!location.hash) location.hash = '#start';
    render();
    startTimers();
    flush();
    handleLaunchParams();
  } catch (e) {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
    if (e.offline && saved?.st) {
      S = saved.st;
      setOnline(false);
      $('#tabs').hidden = false;
      $('#fab').hidden = false;
      if (!location.hash) location.hash = '#start';
      render();
      startTimers();
      handleLaunchParams();
      return;
    }
    $('#app').innerHTML = `<div class="loading">Keine Verbindung. <button class="btn" onclick="location.reload()">Neu laden</button></div>`;
  }
}

function renderNotInstalled() {
  $('#app').innerHTML = `<div class="login"><h1>Willkommen</h1><p class="muted">Die App ist noch nicht eingerichtet.</p><a class="btn primary" href="install.html">Jetzt einrichten</a></div>`;
}

function renderLogin(users) {
  $('#tabs').hidden = true; $('#fab').hidden = true;
  const last = localStorage.getItem('lastUser') || users[0]?.id;
  $('#app').innerHTML = `
  <div class="login enter">
    <svg class="login-art anim" viewBox="0 0 150 120" aria-hidden="true">
      <circle cx="75" cy="64" r="54" fill="#FFE3C2"/>
      <g class="float"><path d="M40 66 75 38l35 28v36H40z" fill="#fff"/><path d="M34 68 75 34l41 34" fill="none" stroke="#0F766E" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="67" y="78" width="16" height="24" rx="3" fill="#14B8A6"/><circle cx="58" cy="70" r="7" fill="#3B82F6"/><circle cx="92" cy="70" r="7" fill="#F97316"/></g>
      <path d="M75 20c-3-5-11-3-9 3 1 4 9 8 9 8s8-4 9-8c2-6-6-8-9-3z" fill="#F472B6"/>
    </svg>
    <h1 class="anim" style="--i:1">Willkommen daheim</h1>
    <p class="muted anim" style="--i:2">Wer bist du?</p>
    <form class="form anim" id="loginForm" style="--i:3">
      <div class="who">${users.map((u, i) => `
        <label><input type="radio" name="user" value="${u.id}" ${+u.id === +last ? 'checked' : ''}>
          <span class="av c${i === 0 ? 1 : 2}">${h(u.name.charAt(0).toUpperCase())}</span><b>${h(u.name)}</b></label>`).join('')}
      </div>
      <label><span>Passwort</span><input type="password" name="password" required autocomplete="current-password"></label>
      <p class="error" id="loginErr" hidden></p>
      <button class="btn primary block" type="submit">Anmelden</button>
      <button class="link" type="button" id="forgotBtn" style="align-self:center">Passwort vergessen?</button>
    </form>
  </div>`;
  $('#forgotBtn').addEventListener('click', () => openForgot(users, +new FormData($('#loginForm')).get('user')));
  $('#loginForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try {
      const st = await api('login', { user: +fd.get('user'), password: fd.get('password') });
      localStorage.setItem('lastUser', fd.get('user'));
      localStorage.setItem('notifyFrom', new Date().toISOString());
      enterApp(st);
    } catch (e) {
      const el = $('#loginErr'); el.textContent = e.message; el.hidden = false;
    }
  });
}

function enterApp(st) {
  S = st;
  if ('hasRecovery' in st) UI.hasRecovery = st.hasRecovery;
  $('#tabs').hidden = false; $('#fab').hidden = false;
  if (!location.hash || location.hash === '#') location.hash = '#start';
  render();
  startTimers();
  flush();
  handleLaunchParams();
}

/* ---------- Passwort vergessen ---------- */
function openForgot(users, selected) {
  const u = users.find((x) => +x.id === +selected) || users[0];
  const partner = users.find((x) => +x.id !== +u.id);
  openSheet(`<div class="inner">
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Abbrechen</button><h2>Passwort vergessen</h2><span style="width:70px"></span></div>
    <div class="card">
      <b>Weg 1: ${h(partner.name)} setzt es zurück</b>
      <p class="muted" style="margin:6px 0 0;font-size:14px">${h(partner.name)} öffnet die App, tippt auf der Startseite oben rechts auf die zwei Kreise und wählt <b>„Passwort von ${h(u.name)} zurücksetzen“</b>. Danach meldest du dich mit dem neuen Passwort an.</p>
    </div>
    <form class="card stack" id="recoverForm" style="gap:12px">
      <div><b>Weg 2: Mit Wiederherstellungscode</b>
      <p class="muted" style="margin:6px 0 0;font-size:14px">Den Code habt ihr beim Einrichten bekommen oder in den Einstellungen erstellt.</p></div>
      <label class="field"><span>Wer bist du?</span><select name="user">${users.map((x) => `<option value="${x.id}" ${+x.id === +u.id ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Wiederherstellungscode</span><input name="code" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>
      <label class="field"><span>Neues Passwort</span><input type="password" name="password" minlength="6" autocomplete="new-password" required></label>
      <p class="error" id="recErr" hidden></p>
      <button class="btn primary block" type="submit">Zurücksetzen &amp; anmelden</button>
    </form>
  </div>`);
  $('#recoverForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try {
      const st = await api('recover', { user: +fd.get('user'), code: fd.get('code'), password: fd.get('password') });
      localStorage.setItem('lastUser', fd.get('user'));
      localStorage.setItem('notifyFrom', new Date().toISOString());
      sheet.close();
      UI.hasRecovery = false;
      enterApp(st);
      toast('Passwort geändert. Der Code ist jetzt verbraucht.');
    } catch (e) {
      const el = $('#recErr'); el.textContent = e.message; el.hidden = false;
    }
  });
}

function showRecoveryCode(code) {
  openSheet(`<div class="inner">
    <div class="grip"></div>
    <div class="sheet-head"><span style="width:70px"></span><h2>Wiederherstellungscode</h2><button type="button" data-close class="save">Fertig</button></div>
    <div class="card" style="text-align:center">
      <div style="font-size:26px;font-weight:700;letter-spacing:.06em;font-family:ui-monospace,Menlo,Consolas,monospace" id="rcode">${h(code)}</div>
      <button type="button" class="btn" id="copyCode" style="margin-top:12px">Kopieren</button>
    </div>
    <p class="muted" style="margin:0;font-size:14px">Schreib den Code auf oder mach einen Screenshot und heb ihn gut auf, zum Beispiel bei euren Unterlagen. <b>Er wird nur jetzt angezeigt.</b> Mit ihm kann jede von euch beiden Personen ein vergessenes Passwort zurücksetzen. Danach ist er verbraucht. Ein neuer Code macht den alten ungültig.</p>
  </div>`);
  $('#copyCode').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); toast('Kopiert'); } catch (e) { toast('Bitte abschreiben'); }
  });
}

function route() { return (location.hash.slice(1) || 'start').split('/')[0]; }

function render() {
  if (!S) return;
  if (!UI.calDate) UI.calDate = today();
  const r = route();
  if (UI.sel && (r !== 'kalender' || UI.calMode !== 'tag')) UI.sel = null;
  if (render.last !== r) UI.moreDone = 0;
  $$('#tabs a').forEach((a) => { if (a.dataset.tab === r || (r === 'budget' && a.dataset.tab === 'start')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const views = { start: viewStart, einkauf: viewShopping, kalender: viewCalendar, aufgaben: viewTasks, rezepte: viewRecipes, erinnerungen: viewReminders, ...(budgetMine() ? { budget: viewBudget } : {}) };
  const scroll = window.scrollY;
  const keepScroll = render.last === r;
  const app = $('#app');
  app.innerHTML = (views[r] || viewStart)();
  if (!keepScroll) {
    app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
    $$('.head, .hero, .seg, .calbar, .card, .list, .task, .month, .week, .timeline-wrap, .section-title, .empty-state', app)
      .slice(0, 14).forEach((el, i) => { el.classList.add('anim'); el.style.setProperty('--i', i); });
  } else app.classList.remove('enter');
  render.last = r;
  if (r !== 'kalender') turnFree();
  if (r !== 'kalender' || !wideCal()) UI.calFilter = false;
  if (r !== 'kalender' || UI.calMode !== 'monat') document.body.classList.remove('printing');
  document.body.classList.toggle('calwide', r === 'kalender' && wideCal());
  if (!keepScroll) window.scrollTo(0, 0); else window.scrollTo(0, scroll);
  bindView(r);
  updateBadges();
}

function updateBadges() {
  const newTasks = S.tasks.filter((t) => asksMe(t)).length;
  const b = $('[data-badge=aufgaben]');
  b.textContent = newTasks || '';
  b.classList.toggle('on', newTasks > 0);
  // Zahl am App-Symbol (Android/Chrome, iOS 16.4+ bei installierter App)
  try { if (newTasks) navigator.setAppBadge?.(newTasks); else navigator.clearAppBadge?.(); } catch (e) { /* nicht unterstützt */ }
}

function header(title, sub, right = '') {
  return `<div class="head"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${right}</div>`;
}
function meButton() {
  return `<button class="avatars" data-act="settings" aria-label="Einstellungen und Abmelden">${avatar(me(), false)}${avatar(other(), false)}</button>`;
}

/* ---------- Start ---------- */
function viewStart() {
  const t = today();
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const incoming = S.tasks.filter((x) => asksMe(x) && !UI.later.has(+x.id));
  const todayOcc = occurrences(t, t);
  const myOpen = S.tasks.filter((x) => x.status !== 'erledigt' && (+x.assigned_to === me() || +x.assigned_to === 0));
  const overdue = myOpen.filter((x) => x.due_date && x.due_date < t);
  const shopOpen = S.shopping.filter((s) => !+s.done).length;
  const bdays = S.events.filter((e) => e.kind === 'geburtstag')
    .map((e) => { const n = expand(e.date, 'yearly', t, addDays(t, 366))[0]; return { e, n, d: diffDays(t, n) }; })
    .sort((a, b) => a.d - b.d).filter((x) => x.d <= 30).slice(0, 3);

  const evening = hour >= 18 || hour < 5;
  const nToday = todayOcc.filter((o) => !o.done).length;
  return `
  <section class="hero ${evening ? 'evening' : ''}">
    ${evening ? moonArt : sunArt}
    <div class="hero-top">
      <div><h1 class="hero-title">${greet}, ${h(uname(me()))}!</h1><div class="hero-date">${fmtLong(t)}</div></div>
      ${meButton()}
    </div>
    <div class="hero-sum">
      <span class="chip">${nToday ? `${nToday} ${nToday === 1 ? 'Eintrag' : 'Einträge'} heute` : 'Heute ist frei'}</span>
      ${myOpen.length ? `<span class="chip">${myOpen.length} ${myOpen.length === 1 ? 'Aufgabe' : 'Aufgaben'}</span>` : ''}
      ${shopOpen ? `<span class="chip">${shopOpen} zum Einkaufen</span>` : ''}
    </div>
  </section>
  <div class="stack">
    ${installCard()}
    ${UI.hasRecovery === false ? `<div class="card"><b>Tipp: Wiederherstellungscode anlegen</b><div class="muted" style="font-size:13px;margin-top:4px">Falls ihr mal ein Passwort vergesst.</div><div class="btns"><button class="btn" data-act="settings">Jetzt anlegen</button></div></div>` : ''}
    ${incoming.map((x) => `
    <div class="card alert">
      <div class="kicker">Neue Aufgabe von ${h(uname(askedBy(x)))}</div>
      <div style="font-size:16px;font-weight:600;margin-top:6px">${h(x.title)}</div>
      ${x.note ? `<div class="muted" style="font-size:13px;margin-top:4px">„${h(x.note)}“</div>` : ''}
      <div class="muted" style="font-size:13px;margin-top:4px">${x.due_date ? 'Fällig ' + relDay(x.due_date) + (x.due_time ? ', ' + x.due_time : '') + ' · ' : ''}Priorität ${PRIO[x.priority]}</div>
      <div class="btns"><button class="btn primary" data-act="accept" data-id="${x.id}">Annehmen</button><button class="btn" data-act="later" data-id="${x.id}">Später</button></div>
    </div>`).join('')}

    ${pantryMine() && pantry().some(mhdSoon) ? (() => { const soon = pantry().filter(mhdSoon).sort((a, b) => cmp(a.mhd, b.mhd)); return `<button class="card p-soon p-soon-start" data-act="pantry"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg><span><b>Vorrat: ${soon.length === 1 ? '1 Artikel läuft' : soon.length + ' Artikel laufen'} bald ab</b><br>${soon.slice(0, 3).map((x) => `${h(x.name)} (${mhdText(x.mhd)})`).join(', ')}</span></button>`; })() : ''}
    <div class="card">
      <div class="row-between"><h2 style="font-size:16px">Heute</h2><button class="link" data-act="goday">Tagesansicht</button></div>
      <div style="margin-top:8px">${todayOcc.length ? todayOcc.map(agendaRow).join('') : emptyState('relax', 'Heute steht nichts an', 'Zeit für euch zwei.')}</div>
    </div>

    <div class="grid2">
      <a href="#einkauf" class="card stat"><span class="bubble" style="background:#E3F4F1;color:#0F766E"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h12L22 7H6"/></svg></span><div class="big">${shopOpen}</div><div class="muted" style="font-size:13px">offen auf der Einkaufsliste</div></a>
      <a href="#aufgaben" class="card stat"><span class="bubble" style="background:#EDE9FE;color:#6D28D9"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg></span><div class="big">${myOpen.length}</div><div class="muted" style="font-size:13px">Aufgaben für mich${overdue.length ? ` · <span class="overdue">${overdue.length} überfällig</span>` : ''}</div></a>
    </div>

    ${budgetCard()}
    ${bdays.map(({ e, n, d }) => `
    <a href="#erinnerungen" class="card" style="display:flex;gap:12px;align-items:center">
      <span class="ico" style="background:var(--bdbg);color:var(--bd)">${giftSvg}</span>
      <div><div style="font-size:14px;font-weight:600">Geburtstag ${h(e.title)} ${inDays(d)}</div><div class="muted small">${fmtShort(n)}${ageText(e, n)}</div></div>
    </a>`).join('')}
  </div>`;
}
const sunArt = `<svg class="hero-art" viewBox="0 0 130 130" aria-hidden="true">
  <g class="sun"><circle cx="65" cy="65" r="26" fill="#FFB547"/>${Array.from({ length: 10 }, (_, i) => `<rect x="62" y="20" width="6" height="14" rx="3" fill="#FFC56E" transform="rotate(${i * 36} 65 65)"/>`).join('')}</g>
  <g class="float"><ellipse cx="88" cy="96" rx="30" ry="13" fill="#fff" opacity=".9"/><ellipse cx="72" cy="90" rx="17" ry="13" fill="#fff" opacity=".9"/></g></svg>`;
const moonArt = `<svg class="hero-art" viewBox="0 0 130 130" aria-hidden="true">
  <g><circle class="twinkle" cx="30" cy="40" r="3" fill="#fff"/><circle class="twinkle" cx="105" cy="28" r="2.5" fill="#fff"/><circle class="twinkle" cx="50" cy="16" r="2" fill="#fff"/></g>
  <g class="float"><path d="M84 40a32 32 0 1 0 22 52 26 26 0 1 1-22-52z" fill="#FFF3C4"/></g></svg>`;
const EMPTY_ART = {
  relax: '<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38" fill="#FFF1DC"/><path d="M24 50c4 8 12 12 18 12s14-4 18-12" fill="none" stroke="#E89B3C" stroke-width="4" stroke-linecap="round"/><circle cx="31" cy="36" r="4" fill="#E89B3C"/><circle cx="53" cy="36" r="4" fill="#E89B3C"/></svg>',
  basket: '<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38" fill="#E3F4F1"/><path d="M22 36h40l-5 24H27z" fill="#14B8A6"/><path d="M30 36l8-12M54 36l-8-12" stroke="#0F766E" stroke-width="4" stroke-linecap="round"/><path d="M34 46v6M42 46v6M50 46v6" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
  done: '<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38" fill="#EDE9FE"/><circle cx="42" cy="42" r="20" fill="#8B5CF6"/><path d="M33 42l6 6 12-12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
function emptyState(art, title, text) {
  return `<div class="empty-state">${EMPTY_ART[art]}<b>${h(title)}</b>${h(text)}</div>`;
}
const giftSvg = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12v10H4V12"/><path d="M2 7h20v5H2z"/><path d="M12 22V7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>';
const clockSvg = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/></svg>';
function ageText(e, n) {
  const y = e.birth_year || e.date.slice(0, 4);
  const age = +n.slice(0, 4) - +y;
  return age > 0 && age < 130 ? ` · wird ${age}` : '';
}
function agendaRow(o) {
  return `<button class="ag" data-open="${o.table}:${o.item.id}">
    <span class="bar b${o.c}" style="${o.color ? 'background:' + o.color : ''}"></span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:14px;font-weight:500;${o.done ? 'text-decoration:line-through;color:var(--faint)' : ''}">${h(o.title)}</span>
    <span class="meta">${timeLabel(o)} · ${o.block && o.cat ? h(o.cat) + ' · ' : ''}${h(uname(o.owner))}</span></span></button>`;
}

/* ---------- Rezepte ---------- */
const DIETS = [['vegan', 'Vegan', '#16A34A'], ['vegetarisch', 'Vegetarisch', '#65A30D'], ['pescetarisch', 'Pescetarisch', '#0284C7'], ['omnivor', 'Omnivor', '#C2410C']];
const DIET_OK = { vegan: ['vegan'], vegetarisch: ['vegan', 'vegetarisch'], pescetarisch: ['vegan', 'vegetarisch', 'pescetarisch'], omnivor: ['vegan', 'vegetarisch', 'pescetarisch', 'omnivor'] };
const MEAL_NAMES = { fruehstueck: 'Frühstück', mittag: 'Mittagessen', abend: 'Abendessen' };
const dietName = (d) => DIETS.find((x) => x[0] === d)?.[1] || d;
const dietColor = (d) => DIETS.find((x) => x[0] === d)?.[2] || '#78716C';
UI.rz = { diet: 'vegetarisch', persons: 2, count: 5, per: 'portion', kcal: 600, meals: ['abend'], time: 30, kid: false, ...JSON.parse(localStorage.getItem('rz') || '{}') };
UI.rzView = 'browse';
UI.rzQuery = '';
UI.rzChip = 'alle';
UI.rzLimit = 30;
UI.favFilter = 'alle';
UI.catItems = {};
UI.rzResults = [];
UI.rzSeen = new Set();
UI.rzAi = {};
UI.rzOff = new Set();
const saveRz = () => localStorage.setItem('rz', JSON.stringify(UI.rz));
let BUILTIN = null;
function loadBuiltin() {
  if (BUILTIN || loadBuiltin.busy) return;
  loadBuiltin.busy = true;
  fetch('rezepte.json').then((r) => r.json()).then((j) => { BUILTIN = j.recipes || []; if (route() === 'rezepte') render(); })
    .catch(() => { BUILTIN = []; toast('Die Rezeptsammlung konnte nicht geladen werden.'); }).finally(() => { loadBuiltin.busy = false; });
}
const ownRecipes = () => (S.recipes || []).map((r) => ({ ...r, id: 'r' + r.id, dbId: r.id, own: true, kid: !!+r.kid }));
/* Rezeptkatalog (TheMealDB, übersetzt): Kurzliste zum Scrollen, volles Rezept beim Öffnen */
let CATALOG = (() => { try { return JSON.parse(localStorage.getItem('rzCatalog') || 'null'); } catch (e) { return null; } })();
const catalogItems = () => CATALOG?.items || [];
function applyCatalog(r) {
  if (r.items) CATALOG = { meta: r.meta, items: r.items };
  else if (CATALOG) CATALOG.meta = r.meta;
  else CATALOG = { meta: r.meta, items: [] };
  try { localStorage.setItem('rzCatalog', JSON.stringify(CATALOG)); } catch (e) { /* Speicher voll */ }
  UI.rzQuick = null;
  scheduleCatalogPoll();
  if (route() === 'rezepte' && !document.activeElement?.matches('input,textarea') && !sheet.open) render();
}
async function loadCatalog() {
  if (loadCatalog.busy || loadCatalog.done) return;
  loadCatalog.busy = true;
  try { applyCatalog(await api('catalog' + (CATALOG ? '&v=' + CATALOG.meta.ver : ''))); loadCatalog.done = true; }
  catch (e) { /* offline: gespeicherte Liste reicht */ }
  finally { loadCatalog.busy = false; }
}
const catalogBusy = () => CATALOG?.meta?.batch && CATALOG.meta.batch.status !== 'ended';
function scheduleCatalogPoll() {
  clearTimeout(scheduleCatalogPoll.t);
  if (!catalogBusy()) return;
  scheduleCatalogPoll.t = setTimeout(async () => {
    try { applyCatalog(await api('catalog_poll', {})); } catch (e) { scheduleCatalogPoll(); }
  }, 60000);
}
const allRecipes = () => [...catalogItems(), ...(BUILTIN || []), ...ownRecipes()];
const favSet = () => new Set((S.favorites || []).map((f) => f.ref));
const likesOf = (ref) => [...new Set((S.favorites || []).filter((f) => f.ref === ref).map((f) => +f.created_by))];
const iLike = (ref) => likesOf(ref).includes(me());
const isMatch = (ref) => likesOf(ref).length >= 2;
const likers = (ref) => { const l = likesOf(ref); return l.length ? `<span class="rz-likers" title="Gemocht von ${h(l.map(uname).join(' & '))}">${l.map((id) => avatar(id)).join('')}</span>` : ''; };
const findRecipe = (id) => UI.rzAi[id] || UI.catItems[id] || allRecipes().find((r) => r.id === id);
const photo = (r, size = '/small') => (r.img ? `<img src="${h(r.img)}${size}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<b aria-hidden="true">${h(r.name.charAt(0))}</b>`);
function recipeFits(r, f) {
  if (!DIET_OK[f.diet].includes(r.diet)) return false;
  if (f.kcal && +r.kcal && (f.per === 'portion' ? +r.kcal > f.kcal : +r.kcal * f.persons > f.kcal)) return false;
  if (f.meals.length && (r.meals || []).length && !r.meals.some((m) => f.meals.includes(m))) return false;
  if (f.time && +r.time > f.time) return false;
  if (f.kid && !r.kid) return false;
  return true;
}
function kcalHint(k) {
  const f = UI.rz;
  return f.per === 'portion' ? `= ca. ${k * f.persons} kcal für das ganze Gericht (${f.persons} Pers.)` : `= ca. ${Math.round(k / f.persons)} kcal pro Portion`;
}
function pickRecipes() {
  const pool = allRecipes().filter((r) => r.t !== 0 && recipeFits(r, UI.rz));
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  let fresh = shuffle(pool.filter((r) => !UI.rzSeen.has(r.id)));
  if (fresh.length < UI.rz.count) { UI.rzSeen.clear(); fresh = [...fresh, ...shuffle(pool.filter((r) => !fresh.includes(r)))]; }
  UI.rzResults = fresh.slice(0, UI.rz.count);
  UI.rzResults.forEach((r) => UI.rzSeen.add(r.id));
  UI.rzPool = pool.length;
  UI.rzFromAi = false;
}
/* Mengen hübsch: 150 g, 1,5 Stk., 2 Zehen */
const fmtNum = (n) => (Math.round(n * 100) / 100).toLocaleString('de-DE');
function fmtAmount(q, u, persons) {
  if (!+q) return u || '';
  let n = q * persons;
  if (u === 'g' || u === 'ml') n = n >= 100 ? Math.round(n / 10) * 10 : Math.max(5, Math.round(n / 5) * 5);
  else if (['Stk.', 'EL', 'TL', 'Zehe', 'Scheibe', 'Dose', 'Prise'].includes(u)) n = Math.ceil(n * 2) / 2;
  else n = Math.ceil(n * 4) / 4;
  if (u === 'g' && n >= 1000) return `${fmtNum(n / 1000)} kg`;
  if (u === 'ml' && n >= 1000) return `${fmtNum(n / 1000)} l`;
  const plural = { Zehe: 'Zehen', Scheibe: 'Scheiben', Dose: 'Dosen', Prise: 'Prisen', Rolle: 'Rollen' };
  return `${fmtNum(n)} ${n > 1 && plural[u] ? plural[u] : u}`.trim();
}
const thumb = (r) => `<span class="rz-thumb ${r.img ? 'has-img' : ''}" style="--bc:${dietColor(r.diet)}" aria-hidden="true">${photo(r)}</span>`;
function recipeCard(r) {
  const fav = iLike(r.id);
  return `<div class="rz-card">${thumb(r)}
    <button class="rz-body" data-rz="open" data-v="${h(r.id)}">
      <b>${h(r.name)}</b>
      <span class="meta">${+r.kcal ? `${r.kcal} kcal/Portion · ` : ''}${+r.time ? `${r.time} Min.` : (r.cat || '')}</span>
      <span class="rz-tags"><span class="rz-diet" style="--bc:${dietColor(r.diet)}">${dietName(r.diet)}</span>${r.source === 'ai' ? '<span class="rz-ai">KI</span>' : ''}${r.own && r.source !== 'ai' ? '<span class="rz-ai">Eigenes</span>' : ''}<span class="muted">${r.ing ? r.ing.length : r.n} Zutaten</span>${likers(r.id)}</span>${stockLine(r)}
    </button>
    ${UI.rzAi[r.id] ? '' : `<button class="rz-fav ${fav ? 'on' : ''}" data-rz="fav" data-v="${h(r.id)}" aria-pressed="${fav}" aria-label="${h(r.name)} ${fav ? 'nicht mehr merken' : 'merken'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/></svg></button>`}
  </div>`;
}
/* Zutat da? Bei „Aus dem Vorrat kochen“ nennt die KI den Artikel selbst (x.s) */
const ingHave = (x) => (!!x.s && haveList().some((p) => +p.id === +x.s && +p.qty > 0)) || inStock(x.n).length > 0;
function stockLine(r) {
  if (!r.ing?.some((x) => x.s)) return '';
  const miss = r.ing.filter((x) => !x.p && !ingHave(x)).map((x) => x.n);
  return `<span class="rz-stock ${miss.length ? 'miss' : ''}">${miss.length ? `Es ${miss.length === 1 ? 'fehlt' : 'fehlen'}: ${h(miss.join(', '))}` : '✓ Alles im Vorrat'}</span>`;
}
const aiReady = () => S.ai?.sdk && S.ai?.key;
function viewRecipes() {
  loadBuiltin();
  if (!BUILTIN) return `${header('Rezepte', 'Was kochen wir?')}<div class="card"><div class="empty">Rezepte werden geladen …</div></div>`;
  const v = UI.rzView;
  if (v === 'detail' && UI.rzCur) return recipeDetail();
  if (v === 'results') return recipeResults();
  if (v === 'favs') return recipeFavs();
  if (v === 'swipe') return recipeSwipe();
  if (v === 'filter') return recipeFilter();
  return recipeBrowse();
}
/* Kopf mit „Gemeinsam wählen“ und den drei Bereichen */
function rzHead(active) {
  const tab = (k, l) => `<button data-rz="tab" data-v="${k}" aria-pressed="${active === k}">${l}</button>`;
  const matches = (S.favorites || []).length ? [...favSet()].filter(isMatch).length : 0;
  return `${header('Rezepte', '', `<button class="btn primary sm rz-swipebtn" data-rz="swipe">${HEART_SVG}Gemeinsam wählen</button>`)}
  <div class="seg rz-tabs" role="group" aria-label="Bereich">${tab('browse', 'Entdecken')}${tab('filter', 'Vorschläge')}${tab('favs', `Favoriten${matches ? ` · ${matches} ♥♥` : ''}`)}</div>`;
}
const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/></svg>';
const BROWSE_CHIPS = [['alle', 'Alle'], ['vegan', 'Vegan'], ['veggie', 'Veggie'], ['fisch', 'Fisch'], ['fleisch', 'Fleisch'], ['dessert', 'Dessert'], ['schnell', 'Schnell']];
function browseFits(r) {
  const c = UI.rzChip, q = UI.rzQuery.trim().toLowerCase();
  if (q && !r.name.toLowerCase().includes(q)) return false;
  return c === 'alle' || (c === 'vegan' && r.diet === 'vegan') || (c === 'veggie' && (r.diet === 'vegan' || r.diet === 'vegetarisch'))
    || (c === 'fisch' && r.diet === 'pescetarisch') || (c === 'fleisch' && r.diet === 'omnivor') || (c === 'dessert' && r.cat === 'Dessert')
    || (c === 'schnell' && +r.time > 0 && +r.time <= 20);
}
function tile(r) {
  return `<button class="rz-tile" data-rz="open" data-v="${h(r.id)}">
    <span class="rz-tile-img" style="--bc:${dietColor(r.diet)}">${photo(r)}${likers(r.id)}${isMatch(r.id) ? '<span class="rz-match">Match</span>' : ''}</span>
    <span class="rz-tile-body"><b>${h(r.name)}</b><span>${[+r.kcal ? `${r.kcal} kcal` : '', +r.time ? `${r.time} Min.` : '', r.diet ? dietName(r.diet) : r.cat].filter(Boolean).join(' · ')}</span></span>
  </button>`;
}
function browseGrid() {
  const list = allRecipes().filter(browseFits);
  const shown = list.slice(0, UI.rzLimit);
  return `<div class="row-between rz-section"><b>${UI.rzQuery || UI.rzChip !== 'alle' ? 'Gefunden' : 'Alle Rezepte'}</b><span class="hint">${list.length.toLocaleString('de-DE')} Rezepte</span></div>
    <div class="rz-grid">${shown.map(tile).join('')}</div>
    ${!list.length ? emptyState('basket', 'Nichts gefunden', 'Probier einen anderen Suchbegriff.') : ''}
    ${list.length > shown.length ? '<div id="rzMore" class="rz-more"><span class="spinner" aria-hidden="true"></span></div>' : ''}`;
}
function recipeBrowse() {
  loadCatalog();
  const meta = CATALOG?.meta;
  if (!UI.rzQuick) {
    const quick = allRecipes().filter((r) => r.img && r.t !== 0 && +r.time > 0 && +r.time <= 20);
    UI.rzQuick = quick.map((r) => [Math.random(), r.id]).sort((a, b) => a[0] - b[0]).slice(0, 12).map((x) => x[1]);
  }
  const quick = UI.rzQuick.map(findRecipe).filter(Boolean).filter(browseFits);
  const untranslated = meta ? meta.count - meta.translated : 0;
  let info = '';
  if (meta && !meta.count) info = `<div class="card rz-info"><b>Rezeptkatalog mit Fotos laden</b><div class="muted">Rund 800 Rezepte mit Fotos von TheMealDB. Das Laden dauert etwa 20 Sekunden.</div><div class="btns"><button class="btn primary" data-rz="catSync">Katalog laden</button></div></div>`;
  else if (catalogBusy()) info = `<div class="card rz-info"><span class="spinner" aria-hidden="true"></span><div><b>Übersetzung läuft: ${meta.batch.done} von ${meta.batch.total}</b><div class="muted">Dauert meist unter einer Stunde. Du kannst die App solange schließen.</div></div></div>`;
  else if (untranslated > 0 && aiReady()) info = `<div class="card rz-info"><b>${untranslated} Rezepte sind noch auf Englisch</b><div class="muted">Einmalig ins Deutsche übersetzen, mit Kalorien und Mengen pro Person.</div><div class="btns"><button class="btn primary" data-rz="catTranslate">Übersetzen</button></div></div>`;
  else if (untranslated > 0) info = `<div class="card rz-info"><b>${untranslated} Rezepte sind noch auf Englisch</b><div class="muted">Zum Übersetzen in den Einstellungen den KI-Schlüssel eintragen.</div><div class="btns"><button class="btn" data-act="settings">Einstellungen</button></div></div>`;
  return `${rzHead('browse')}
  <label class="rz-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
    <input id="rzSearch" type="search" value="${h(UI.rzQuery)}" placeholder="Suchen: Lasagne, Linsen, Lachs …" aria-label="Rezepte suchen" autocomplete="off"></label>
  <div class="rz-chiprow" role="group" aria-label="Filter">${BROWSE_CHIPS.map(([k, l]) => `<button class="rz-chip ${UI.rzChip === k ? 'on' : ''}" data-rz="chip" data-v="${k}" aria-pressed="${UI.rzChip === k}">${l}</button>`).join('')}</div>
  ${info}
  ${quick.length && !UI.rzQuery && UI.rzChip !== 'schnell' ? `<div class="row-between rz-section"><b>Schnell &amp; einfach</b><span class="hint">bis 20 Min.</span></div>
    <div class="rz-row">${quick.map(tile).join('')}</div>` : ''}
  <div id="rzGrid">${browseGrid()}</div>
  ${catalogItems().length ? '<p class="hint rz-credit">Fotos und Rezepte im Katalog: <a href="https://www.themealdb.com" target="_blank" rel="noopener">TheMealDB</a></p>' : ''}`;
}
/* Gemeinsam wählen: Karte für Karte, Herz oder weiter */
function swipeQueue() {
  const nope = new Set(JSON.parse(localStorage.getItem('rzNope') || '[]'));
  const pool = allRecipes().filter((r) => r.t !== 0 && !iLike(r.id) && !nope.has(r.id));
  const partnerLikes = pool.filter((r) => likesOf(r.id).length);
  const rest = pool.filter((r) => !likesOf(r.id).length).map((r) => [Math.random() - (r.img ? 1 : 0), r]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  return [...partnerLikes, ...rest].map((r) => r.id);
}
function recipeSwipe() {
  if (!UI.swipe || !UI.swipe.length) UI.swipe = swipeQueue();
  const r = findRecipe(UI.swipe[0]);
  const matches = [...favSet()].filter(isMatch).length;
  const partner = r ? likesOf(r.id).filter((id) => id !== me()) : [];
  return `<div class="rz-top"><button class="link rz-back" data-rz="tab" data-v="browse"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Katalog</button><h2>Gemeinsam wählen</h2>
    <button class="rz-matchbtn" data-rz="matches">${matches} ${matches === 1 ? 'Match' : 'Matches'}</button></div>
  <p class="hint" style="margin:0 2px 12px">Jeder von euch wählt für sich. Was ihr <b>beide</b> mögt, wird ein Match.</p>
  ${UI.rzMatch ? `<div class="rz-matchbar">${HEART_SVG}<span><b>Match!</b> Ihr wollt beide „${h(UI.rzMatch)}“ kochen.</span><button class="link" data-rz="matches">Ansehen</button></div>` : ''}
  ${r ? `<div class="rz-swipe" style="--bc:${dietColor(r.diet)}">
      <button class="rz-swipe-img" data-rz="open" data-v="${h(r.id)}" aria-label="${h(r.name)} ansehen">${photo(r, '')}</button>
      <div class="rz-swipe-body">
        <div class="rz-tags">${r.diet ? `<span class="rz-diet" style="--bc:${dietColor(r.diet)}">${dietName(r.diet)}</span>` : ''}${partner.length ? `<span class="rz-like-badge">${h(uname(partner[0]))} mag das</span>` : ''}</div>
        <b>${h(r.name)}</b>
        <span class="meta">${[+r.kcal ? `${r.kcal} kcal/Portion` : '', +r.time ? `${r.time} Min.` : '', `${r.ing ? r.ing.length : r.n} Zutaten`].filter(Boolean).join(' · ')}</span>
      </div>
    </div>
    <div class="rz-swipe-btns">
      <button class="rz-nope" data-rz="nope" aria-label="Nicht mein Fall"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <button class="rz-info-btn" data-rz="open" data-v="${h(r.id)}" aria-label="Rezept ansehen"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg></button>
      <button class="rz-like" data-rz="like" aria-label="Mag ich">${HEART_SVG}</button>
    </div>` : emptyState('done', 'Alles durchgeschaut!', 'Neue Rezepte kommen dazu, sobald der Katalog wächst.')}`;
}
function recipeFilter() {
  const f = UI.rz;
  const chip = (on, act, val, label, extra = '') => `<button class="rz-chip ${on ? 'on' : ''}" data-rz="${act}" data-v="${val}" aria-pressed="${on}">${extra}${label}</button>`;
  const kMin = f.per === 'portion' ? 300 : 600, kMax = f.per === 'portion' ? 1200 : 4000;
  const k = Math.min(kMax, Math.max(kMin, f.kcal));
  const n = allRecipes().filter((r) => recipeFits(r, f)).length;
  return `${rzHead('filter')}
  <div class="card stack rz-filter">
    <div class="field"><span>Ernährung</span><div class="rz-grid2">${DIETS.map(([d, l, c]) => chip(f.diet === d, 'diet', d, l, `<i style="background:${c}"></i>`)).join('')}</div></div>
    <div class="rz-grid2">
      <div class="field"><span>Personen</span><div class="stepper"><button data-rz="pers" data-v="-1" aria-label="Weniger Personen">−</button><b>${f.persons}</b><button data-rz="pers" data-v="1" aria-label="Mehr Personen">+</button></div></div>
      <div class="field"><span>Anzahl Vorschläge</span><div class="seg3">${[3, 5, 8].map((c) => `<button data-rz="count" data-v="${c}" aria-pressed="${f.count === c}">${c}</button>`).join('')}</div></div>
    </div>
    <div class="field">
      <div class="row-between"><span class="flabel">Kalorien höchstens</span><div class="cmode"><button data-rz="per" data-v="portion" aria-pressed="${f.per === 'portion'}">je Portion</button><button data-rz="per" data-v="gericht" aria-pressed="${f.per === 'gericht'}">je Gericht</button></div></div>
      <div class="rz-range"><input type="range" id="rzKcal" min="${kMin}" max="${kMax}" step="50" value="${k}" aria-label="Kalorien höchstens"><b id="rzKcalLbl">${k} kcal</b></div>
      <span class="hint" id="rzKcalHint">${kcalHint(k)}</span>
    </div>
    <div class="field"><span>Mahlzeit</span><div class="rz-wrap">${Object.entries(MEAL_NAMES).map(([m, l]) => chip(f.meals.includes(m), 'meal', m, l)).join('')}</div></div>
    <div class="field"><span>Zeit &amp; Extras</span><div class="rz-wrap">${[[20, '≤ 20 Min.'], [30, '≤ 30 Min.'], [45, '≤ 45 Min.']].map(([t, l]) => chip(f.time === t, 'time', t, l)).join('')}${chip(f.kid, 'kid', '1', 'Kinderfreundlich')}</div></div>
  </div>
  <button class="btn primary block rz-go" data-rz="go"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>${f.count} Vorschläge anzeigen</button>
  <p class="hint" style="text-align:center;margin:8px 0 0">${n} passende Rezepte in der Sammlung</p>
  ${aiReady() ? `<button class="btn block rz-aibtn" data-rz="ai"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>Neue Ideen von der KI</button>`
    : `<p class="hint" style="text-align:center">KI-Vorschläge: <button class="link" data-act="settings">in den Einstellungen einrichten</button></p>`}
  ${pantryMine() && cookItems().length ? `<button class="btn block rz-aibtn" data-rz="cook"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg>Aus dem Vorrat kochen</button>` : ''}`;
}
function recipeResults() {
  const f = UI.rz, ck = UI.rzFromAi && UI.cookRun;
  const chips = ck ? ['Aus dem Vorrat', dietName(f.diet), `${f.persons} ${f.persons === 1 ? 'Person' : 'Personen'}`, ck.time ? `≤ ${ck.time} Min.` : '', ck.strict ? 'Nichts dazukaufen' : 'Bis 3 Zutaten dazu', ck.wish].filter(Boolean) : [dietName(f.diet), `${f.persons} ${f.persons === 1 ? 'Person' : 'Personen'}`, `≤ ${f.kcal} kcal/${f.per === 'portion' ? 'Portion' : 'Gericht'}`,
    f.meals.map((m) => MEAL_NAMES[m]).join(', '), f.time ? `≤ ${f.time} Min.` : '', f.kid ? 'Kinderfreundlich' : ''].filter(Boolean);
  const list = UI.rzResults;
  const busy = UI.rzBusy;
  return `<div class="rz-top"><button class="link rz-back" ${ck ? 'data-act="pantry"' : 'data-rz="back" data-v="filter"'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>${ck ? 'Vorrat' : 'Filter'}</button>
    <h2>${busy ? 'KI denkt nach …' : UI.rzFromAi ? `${list.length} KI-Vorschläge` : `${list.length} Vorschläge`}</h2>
    <button class="btn sm" data-rz="${ck ? 'cookGo' : UI.rzFromAi ? 'ai' : 'go'}" ${busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>Neue</button></div>
  <div class="rz-chips">${chips.map((c) => `<span>${h(c)}</span>`).join('')}</div>
  ${busy ? `<div class="card rz-busy"><span class="spinner" aria-hidden="true"></span><div><b>${ck ? 'Die KI schaut, was sich aus eurem Vorrat kochen lässt …' : 'Die KI denkt sich Rezepte aus …'}</b><div class="muted">Das dauert meist 20–60 Sekunden.</div></div></div>` : ''}
  <div class="stack" style="gap:10px">${list.map((r) => recipeCard(r)).join('')}</div>
  ${!busy && !list.length ? emptyState('basket', 'Nichts Passendes gefunden', 'Lockere die Filter etwas, z. B. Kalorien oder Zeit.') : ''}
  ${!busy && !UI.rzFromAi && UI.rzPool < f.count ? `<p class="hint" style="text-align:center">Nur ${UI.rzPool} Rezepte in der Sammlung passen.</p>` : ''}
  ${!busy && aiReady() && !UI.rzFromAi ? `<button class="btn block rz-aibtn" data-rz="ai" style="margin-top:12px"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg>${f.count} Vorschläge von der KI</button>` : ''}
  ${!busy && ck ? '<button class="btn block rz-aibtn" data-rz="cook">Auswahl ändern</button>' : ''}
  ${!busy && UI.rzFromAi ? `<button class="btn block" data-rz="go" style="margin-top:12px">Zurück zur Rezeptsammlung</button>` : ''}`;
}
function recipeFavs() {
  loadCatalog();
  const favs = favSet();
  const f = UI.favFilter;
  const all = allRecipes();
  let list = f === 'eigene' ? ownRecipes() : all.filter((r) => favs.has(r.id));
  if (f === 'matches') list = list.filter((r) => isMatch(r.id));
  list.sort((a, b) => (isMatch(b.id) ? 1 : 0) - (isMatch(a.id) ? 1 : 0));
  const nMatch = all.filter((r) => favs.has(r.id) && isMatch(r.id)).length;
  const chip = (k, l) => `<button class="rz-chip ${f === k ? 'on' : ''}" data-rz="favf" data-v="${k}" aria-pressed="${f === k}">${l}</button>`;
  return `${rzHead('favs')}
  <div class="rz-chiprow">${chip('alle', `Alle ${all.filter((r) => favs.has(r.id)).length}`)}${chip('matches', `Matches ${nMatch}`)}${chip('eigene', 'Eigene Rezepte')}
    <button class="rz-chip" data-rz="new" style="margin-left:auto"><svg viewBox="0 0 24 24" aria-hidden="true" class="rz-ico"><path d="M12 5v14M5 12h14"/></svg>Eigenes</button></div>
  <div class="stack" style="gap:10px">${list.map((r) => favCard(r)).join('') || emptyState('relax', f === 'matches' ? 'Noch keine Matches' : 'Noch keine Favoriten', f === 'matches' ? 'Wählt beide unter „Gemeinsam wählen“ – was ihr beide mögt, landet hier.' : 'Tippe bei einem Rezept auf das Herz, dann steht es hier.')}</div>
  <button class="btn block rz-aibtn" data-rz="swipe" style="margin-top:12px">Weiter gemeinsam wählen</button>`;
}
function favCard(r) {
  const l = likesOf(r.id);
  const badge = l.length >= 2 ? '<span class="rz-like-badge">Match – ihr mögt es beide</span>'
    : l.length === 1 ? `<span class="rz-only c${cls(l[0])}">Nur ${h(uname(l[0]))}</span>` : '';
  return `<div class="rz-card">${thumb(r)}
    <button class="rz-body" data-rz="open" data-v="${h(r.id)}">
      <b>${h(r.name)}</b>
      <span class="meta">${[+r.kcal ? `${r.kcal} kcal` : '', +r.time ? `${r.time} Min.` : ''].filter(Boolean).join(' · ')}</span>
      ${badge}
    </button>${likers(r.id)}
  </div>`;
}
function recipeDetail() {
  const r = UI.rzCur, p = UI.rzPersons;
  const fav = iLike(r.id);
  if (r.loading) return `<div class="rz-top"><button class="link rz-back" data-rz="back" data-v="${UI.rzBack || 'browse'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Zurück</button></div>
    ${r.img ? `<div class="rz-photo-hero">${photo(r, '')}</div>` : ''}<div class="card rz-busy"><span class="spinner" aria-hidden="true"></span><b>${h(r.name)} wird geladen …</b></div>`;
  const l = likesOf(r.id);
  const n = r.ing.length - r.ing.filter((_, i) => UI.rzOff.has(i)).length;
  return `<div class="rz-top"><button class="link rz-back" data-rz="back" data-v="${UI.rzBack || 'results'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Zurück</button><span></span>
    ${UI.rzAi[r.id] ? `<button class="btn sm" data-rz="saveAi">Speichern</button>` : `<button class="rz-fav ${fav ? 'on' : ''}" data-rz="fav" data-v="${h(r.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Nicht mehr merken' : 'Merken'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/></svg></button>`}</div>
  ${r.img ? `<div class="rz-photo-hero">${photo(r, '')}</div>` : ''}
  <div class="rz-hero ${r.img ? 'with-photo' : ''}" style="--bc:${dietColor(r.diet)}">${r.img ? '' : `<span class="rz-thumb big" aria-hidden="true">${h(r.name.charAt(0))}</span>`}
    <div><h1>${h(r.name)}</h1><div class="meta">${[r.diet ? dietName(r.diet) : r.cat, +r.time ? `${r.time} Min.` : '', (r.meals || []).map((m) => MEAL_NAMES[m]).join(', '), r.source === 'ai' ? 'KI-Rezept' : ''].filter(Boolean).join(' · ')}</div>
    ${l.length ? `<div class="rz-like-line">${likers(r.id)}<span>${l.length >= 2 ? 'Ihr mögt das beide' : `${h(uname(l[0]))} mag das`}</span></div>` : ''}</div></div>
  <div class="rz-grid2" style="margin-top:12px">
    <div class="card stepper-card"><button data-rz="dpers" data-v="-1" aria-label="Weniger Personen">−</button><span><b>${p}</b><small>${p === 1 ? 'Person' : 'Personen'}</small></span><button data-rz="dpers" data-v="1" aria-label="Mehr Personen">+</button></div>
    <div class="card rz-kcal">${+r.kcal ? `<b>${r.kcal} kcal</b><small>pro Portion · ${r.kcal * p} kcal gesamt</small>` : '<b>– kcal</b><small>keine Angabe</small>'}</div>
  </div>
  <div class="row-between" style="margin:16px 2px 6px"><b>Zutaten</b><span class="hint">Haken weg = habe ich schon</span></div>
  <div class="list rz-ing">${r.ing.map((x, i) => `<label class="li"><input type="checkbox" class="check" data-rzing="${i}" ${UI.rzOff.has(i) ? '' : 'checked'}><span class="grow name">${h(x.n)}</span>${ingHave(x) ? '<span class="rtag" style="background:var(--primary-bg);color:var(--primary)">im Vorrat</span>' : ''}<span class="amount">${h(fmtAmount(x.q, x.u, p))}</span></label>`).join('')}</div>
  <button class="btn primary block rz-go" data-rz="toShop" ${n ? '' : 'disabled'} style="margin-top:12px"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h12L22 7H6"/></svg>${n} ${n === 1 ? 'Zutat' : 'Zutaten'} auf die Einkaufsliste</button>
  ${pantryMine() ? `<button class="btn block" data-rz="cooked" style="margin-top:8px"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>${UI.cooked ? 'Gekocht – Abzug ansehen' : 'Gekocht – vom Vorrat abziehen'}</button>` : ''}
  <button class="btn block" data-rz="plan" style="margin-top:8px"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Im Kalender einplanen</button>
  ${(r.steps || []).length ? `<div class="section-title" style="margin-top:18px">Zubereitung</div><ol class="card rz-steps">${r.steps.map((st) => `<li>${h(st)}</li>`).join('')}</ol>` : ''}
  ${r.own ? `<div class="btns" style="margin-top:12px"><button class="btn" data-rz="edit">Bearbeiten</button><button class="btn danger" data-rz="del">Löschen</button></div>` : ''}
  ${r.source === 'ai' ? '<p class="hint" style="margin-top:10px">Kalorien und Mengen sind von der KI geschätzt.</p>' : ''}
  ${r.source === 'catalog' ? `<p class="hint" style="margin-top:10px">${r.translated ? 'Übersetzt; Kalorien und Mengen pro Person von der KI geschätzt. ' : 'Noch nicht übersetzt – Mengen wie im Original. '}Foto und Rezept: <a href="https://www.themealdb.com" target="_blank" rel="noopener">TheMealDB</a></p>` : ''}`;
}
async function openRecipe(id, back) {
  let r = findRecipe(id);
  if (!r) return;
  const from = back || (UI.rzView === 'detail' ? UI.rzBack : UI.rzView);
  if (id.startsWith('c') && !r.ing) {
    UI.rzCur = { ...r, loading: true }; UI.rzBack = from; UI.rzView = 'detail'; render(); window.scrollTo(0, 0);
    try { r = UI.catItems[id] = (await api('catalog_item&id=' + encodeURIComponent(id.slice(1)))).recipe; }
    catch (e) { toast(e.offline ? 'Dieses Rezept braucht beim ersten Öffnen Internet.' : e.message); UI.rzView = from; return render(); }
    if (UI.rzView !== 'detail' || UI.rzCur?.id !== id) return;
  }
  r = withStock(r);
  UI.rzCur = r; UI.cooked = null;
  UI.rzBack = from;
  UI.rzPersons = UI.rz.persons;
  UI.rzOff = new Set(r.ing.map((x, i) => (x.p || ingHave(x) ? i : -1)).filter((i) => i >= 0));
  UI.rzView = 'detail';
  render();
  window.scrollTo(0, 0);
}
async function recipeAction(act, v, el) {
  const f = UI.rz;
  switch (act) {
    case 'diet': f.diet = v; break;
    case 'pers': f.persons = Math.max(1, Math.min(12, f.persons + +v)); break;
    case 'count': f.count = +v; break;
    case 'per':
      if (f.per !== v) f.kcal = v === 'gericht' ? Math.round((f.kcal * f.persons) / 50) * 50 : Math.round(f.kcal / f.persons / 50) * 50;
      f.per = v; break;
    case 'meal': f.meals = f.meals.includes(v) ? f.meals.filter((m) => m !== v) : [...f.meals, v]; break;
    case 'time': f.time = f.time === +v ? 0 : +v; break;
    case 'kid': f.kid = !f.kid; break;
    case 'go': pickRecipes(); UI.rzView = 'results'; saveRz(); render(); return window.scrollTo(0, 0);
    case 'back': UI.rzView = v === 'results' && !UI.rzResults.length ? 'browse' : v; render(); return window.scrollTo(0, 0);
    case 'favs': UI.rzView = 'favs'; render(); return window.scrollTo(0, 0);
    case 'open': return openRecipe(v);
    case 'fav': {
      const on = !iLike(v);
      await mutate('favorite', { ref: v, on });
      toast(on ? (isMatch(v) ? 'Match! Ihr mögt das beide ♥' : 'Gemerkt ♥') : 'Aus den Favoriten entfernt');
      return;
    }
    case 'tab': UI.rzView = v; UI.rzMatch = null; render(); return window.scrollTo(0, 0);
    case 'chip': UI.rzChip = UI.rzChip === v && v !== 'alle' ? 'alle' : v; UI.rzLimit = 30; return render();
    case 'favf': UI.favFilter = v; return render();
    case 'swipe': UI.rzView = 'swipe'; UI.swipe = null; UI.rzMatch = null; render(); return window.scrollTo(0, 0);
    case 'matches': UI.rzView = 'favs'; UI.favFilter = 'matches'; UI.rzMatch = null; render(); return window.scrollTo(0, 0);
    case 'nope': {
      const nope = JSON.parse(localStorage.getItem('rzNope') || '[]');
      nope.push(UI.swipe.shift());
      localStorage.setItem('rzNope', JSON.stringify(nope.slice(-3000)));
      UI.rzMatch = null;
      return render();
    }
    case 'like': {
      const id = UI.swipe.shift();
      const r = findRecipe(id);
      await mutate('favorite', { ref: id, on: true });
      UI.rzMatch = isMatch(id) ? r.name : null;
      if (!UI.rzMatch) toast('Gemerkt ♥');
      return render();
    }
    case 'catSync': {
      toast('Katalog wird geladen … (ca. 20 Sekunden)');
      try { applyCatalog(await api('catalog_sync', {})); toast(`${CATALOG.meta.count} Rezepte im Katalog`); } catch (e) { toast(e.message); }
      return;
    }
    case 'catTranslate': {
      const n = CATALOG.meta.count - CATALOG.meta.translated;
      if (!confirm(`${n} Rezepte ins Deutsche übersetzen?\n\nEinmalig ca. 5–8 € über euren Anthropic-Schlüssel. Dauert meist unter einer Stunde; die App kann solange geschlossen sein.`)) return;
      try { applyCatalog(await api('catalog_translate', {})); toast('Übersetzung gestartet'); } catch (e) { toast(e.message); }
      return;
    }
    case 'dpers': UI.rzPersons = Math.max(1, Math.min(12, UI.rzPersons + +v)); return render();
    case 'toShop': return recipeToShop();
    case 'plan': {
      const r = UI.rzCur, meal = (r.meals || [])[0];
      const time = meal === 'fruehstueck' ? '08:00' : meal === 'mittag' ? '12:30' : '18:30';
      return openForm('termin', null, { title: `Kochen: ${r.name}`, date: today(), start_time: time, note: `Für ${UI.rzPersons} Personen` });
    }
    case 'ai': return recipeAi();
    case 'cook': return openCook();
    case 'cooked': return recipeCooked();
    case 'cookGo': return recipeAi(UI.cookRun);
    case 'saveAi': return recipeSaveAi();
    case 'new': return openRecipeForm();
    case 'edit': return openRecipeForm(UI.rzCur);
    case 'del':
      if (!confirm(`Rezept „${UI.rzCur.name}“ löschen?`)) return;
      if (await del('recipes', UI.rzCur.dbId)) { UI.rzView = 'favs'; render(); }
      return;
  }
  saveRz();
  render();
}
async function recipeToShop() {
  const r = UI.rzCur, p = UI.rzPersons;
  const tag = r.name.length > 22 ? r.name.slice(0, 21) + '…' : r.name;
  const items = r.ing.filter((_, i) => !UI.rzOff.has(i)).map((x) => ({
    name: x.n, amount: fmtAmount(x.q, x.u, p), recipe: tag, category: CATEGORIES.includes(x.c) ? x.c : 'Sonstiges',
  }));
  if (!items.length) return;
  try {
    const st = await send('add_shopping', { items });
    if (st && st.users) S = st;
  } catch (e) { return toast(e.message); }
  location.hash = '#einkauf';
  toast(`${items.length} ${items.length === 1 ? 'Zutat' : 'Zutaten'} für „${r.name}“ auf der Einkaufsliste`);
}
async function recipeAi(cook = null) {
  if (UI.rzBusy) return;
  if (!navigator.onLine) return toast('Für KI-Vorschläge braucht die App Internet.');
  const f = UI.rz;
  UI.cookRun = cook;
  UI.rzBusy = true; UI.rzView = 'results'; UI.rzResults = []; UI.rzFromAi = true;
  if (cook && route() !== 'rezepte') location.hash = '#rezepte';
  render(); window.scrollTo(0, 0);
  try {
    const res = await api('ai_recipes', { filter: { ...(cook ? { diet: f.diet, persons: f.persons, count: 3, stock: true, ...cook } : f), avoid: [...Object.values(UI.rzAi).map((r) => r.name)].slice(-20) } });
    res.recipes.forEach((r) => { UI.rzAi[r.id] = r; });
    UI.rzResults = res.recipes;
  } catch (e) {
    toast(e.message);
    UI.rzFromAi = false;
    if (!cook) pickRecipes();
    else { UI.rzView = 'browse'; if (route() === 'rezepte') setTimeout(openCook); }
  } finally { UI.rzBusy = false; render(); }
}
/* ---------- Gekocht: verbrauchte Mengen vom Vorrat abziehen ---------- */
const stockMap = () => JSON.parse(localStorage.getItem('rzStock') || '{}');
const withStock = (r) => { const m = stockMap()[r.id]; return m && r.ing ? { ...r, ing: r.ing.map((x) => (m[x.n] ? { ...x, s: m[x.n] } : x)) } : r; };
/* „500 g“, „1,5 l“, „6 x 330 ml“, „10 Stück“ → Menge einer Packung */
function packSize(size) {
  const m = String(size || '').toLowerCase().match(/(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|dl|l|stk|stück|st|eier|er)(?![a-zäöü])/);
  if (!m) return null;
  let n = /^\d{1,3}\.\d{3}$/.test(m[2]) && (m[3] === 'g' || m[3] === 'ml') ? +m[2].replace('.', '') : parseFloat(m[2].replace(',', '.'));
  n *= (+m[1] || 1) * ({ kg: 1000, l: 1000, cl: 10, dl: 100 }[m[3]] || 1);
  return n > 0 ? { n, dim: ['g', 'kg'].includes(m[3]) ? 'g' : ['ml', 'cl', 'dl', 'l'].includes(m[3]) ? 'ml' : 'st' } : null;
}
/* Wie viele Packungen dieses Artikels sind das? null = lässt sich nicht umrechnen */
function packsFor(q, u, item, avail) {
  const p = packSize(item.size), unit = String(u || '').replace(/^Dosen$/, 'Dose').replace(/^Scheiben$/, 'Scheibe');
  if (unit === 'Dose' || unit === 'Rolle' || unit === 'Bund') return q;
  const amount = { g: q, ml: q, EL: q * 15, TL: q * 5 }[unit];
  if (amount !== undefined) return p && p.dim !== 'st' ? amount / p.n : null; // g und ml gelten hier als gleich
  if (unit === 'Stk.' || unit === '') {
    if (p) return p.dim === 'st' ? q / p.n : null;
    return q <= avail ? q : null; // ohne Größe: 1 Stück = 1 im Vorrat, aber nur, wenn das aufgeht
  }
  return null;
}
const packsLeft = (x) => Math.max(0, +x.qty - (+x.used || 0) / 1000);
function toPacks(left) {
  let qty = Math.ceil(left), used = Math.round((qty - left) * 1000);
  if (used >= 990) { qty--; used = 0; } // Rundungsreste sind leer
  return { qty: Math.max(0, qty), used: qty > 0 ? used : 0 };
}
/* Rest der offenen Packung, z. B. „offen: noch 300 g“ */
function openText(x) {
  if (!+x.used || +x.qty <= 0) return '';
  const p = packSize(x.size), left = 1 - x.used / 1000;
  return p ? `offen: noch ${fmtAmount(p.n * left, p.dim === 'st' ? 'Stk.' : p.dim, 1)}` : `offen: noch ca. ${Math.round(left * 100)} %`;
}
function cookPlan(r, persons) {
  const left = new Map(), rows = [], unclear = [], missing = [];
  r.ing.forEach((x, i) => {
    const q = x.q * persons;
    if (x.u === 'Prise' || x.u === 'Prisen') return;
    if (!ingHave(x) || (UI.rzOff && !UI.rzOff.has(i))) { if (!x.p) missing.push(x.n); return; } // angehakt = nicht im Haus
    const cands = [...new Set([...haveList().filter((p) => +p.id === +x.s), ...inStock(x.n).sort((a, b) => (+b.used > 0) - (+a.used > 0) || cmp(a.mhd || '9999', b.mhd || '9999'))])];
    let need = 1, hit = false; // Anteil der Zutat, der noch abzuziehen ist
    for (const c of cands) {
      const have = left.get(+c.id) ?? packsLeft(c);
      const packs = q > 0 ? packsFor(q * need, x.u, c, have) : null;
      if (packs === null) continue;
      hit = true;
      if (have <= 0) continue;
      const take = Math.min(packs, have);
      left.set(+c.id, have - take);
      rows.push({ id: +c.id, name: x.n, amount: fmtAmount(x.q * need * (packs ? take / packs : 0), x.u, persons) });
      need *= 1 - take / packs;
      if (need < 0.01) break;
    }
    if (!hit) unclear.push({ id: +cands[0].id, name: x.n, amount: q > 0 ? fmtAmount(x.q, x.u, persons) : '' });
  });
  return { left, rows, unclear, missing };
}
async function recipeCooked() {
  if (UI.cooked) return openCooked();
  if (UI.cookBusy) return;
  UI.cookBusy = true;
  try {
    const p = cookPlan(UI.rzCur, UI.rzPersons);
    if (!p.rows.length && !p.unclear.length) return toast('Keine Zutat davon ist im Vorrat');
    const c = { name: UI.rzCur.name, rows: p.rows, unclear: p.unclear, missing: p.missing, before: {} };
    UI.cooked = c;
    for (const [id, left] of p.left) {
      const x = pantry().find((i) => +i.id === id);
      const before = { qty: +x.qty, used: +x.used || 0 };
      if (!await save('pantry', { id, ...toPacks(left) })) { c.failed = true; break; }
      c.before[id] = before;
    }
    if (c.failed && !Object.keys(c.before).length) { UI.cooked = null; return; }
    render();
    openCooked();
  } finally { UI.cookBusy = false; }
}
function openCooked() {
  const c = UI.cooked;
  openSheet(`<div class="inner"><div class="grip"></div>
    <div class="sheet-head"><button type="button" id="ckUndo" style="color:var(--red)">Rückgängig</button><h2>Guten Appetit!</h2><button type="button" data-close class="save">Fertig</button></div>
    <div id="ckDone" class="stack"></div></div>`);
  const draw = () => {
    const find = (id) => pantry().find((x) => +x.id === +id);
    const by = new Map();
    c.rows.filter((r) => c.before[r.id]).forEach((r) => by.set(r.id, [...(by.get(r.id) || []), r]));
    $('#ckDone').innerHTML = `
    ${c.failed ? '<p class="error">Nicht alles konnte abgezogen werden. Bitte prüfe den Vorrat.</p>' : ''}
    ${by.size ? `<div><b>Vom Vorrat abgezogen</b><div class="list" style="margin-top:6px">${[...by].map(([id, rs]) => {
      const x = find(id);
      if (!x) return '';
      const now = +x.qty <= 0 ? 'aufgebraucht' : [`noch ${+x.qty}×`, openText(x)].filter(Boolean).join(', ');
      return `<div class="li p-row"><span class="p-txt grow"><span class="name">${h(x.name)}</span><span class="meta">− ${h(rs.map((r) => r.amount).join(', '))} · ${h(now)}</span></span><button type="button" class="btn sm" data-fix="${id}" aria-label="${h(x.name)} korrigieren">Ändern</button></div>`;
    }).join('')}</div></div>` : ''}
    ${c.unclear.length ? `<div><b>Hier war die Menge unklar</b><div class="list" style="margin-top:6px">${c.unclear.map((r, i) => {
      const x = find(r.id);
      return !x ? '' : `<div class="li p-row"><span class="p-txt grow"><span class="name">${h(x.name)}</span><span class="meta">${r.amount ? `gebraucht: ${h(r.amount)} · ` : ''}noch ${+x.qty}×</span></span>${r.done ? '<span class="rtag">abgezogen</span>' : `<button type="button" class="btn sm" data-one="${i}" ${+x.qty > 0 ? '' : 'disabled'}>1 ist leer</button>`}</div>`;
    }).join('')}</div><span class="hint">Trägst du im Vorrat die Packungsgröße ein, klappt es nächstes Mal von selbst.</span></div>` : ''}
    ${c.missing.length ? `<span class="hint">Nicht abgezogen, weil angehakt oder nicht im Vorrat: ${h(c.missing.join(', '))}</span>` : ''}`;
  };
  draw();
  $('#ckUndo').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    for (const [id, b] of Object.entries(c.before)) {
      if (!await save('pantry', { id: +id, ...b })) { ev.target.disabled = false; return; }
      delete c.before[id];
    }
    UI.cooked = null; sheet.close(); render(); toast('Rückgängig gemacht – der Vorrat ist wie vorher');
  });
  $('#ckDone').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-fix],[data-one]');
    if (!b) return;
    if (b.dataset.fix) return openPantryForm(pantry().find((x) => +x.id === +b.dataset.fix));
    b.disabled = true;
    const r = c.unclear[+b.dataset.one], x = pantry().find((i) => +i.id === r.id), before = { qty: +x.qty, used: +x.used || 0 };
    if (await save('pantry', { id: r.id, qty: Math.max(0, +x.qty - 1) })) { c.before[r.id] ??= before; r.done = true; }
    draw();
  });
}

/* Aus dem Vorrat kochen: auswählen, was weg soll, der Rest darf mit hinein */
const cookItems = () => pantry().filter((x) => +x.qty > 0 && !['Drogerie', 'Haushalt'].includes(x.category));
UI.cook = { time: 30, strict: false, wish: '', use: null, ...JSON.parse(localStorage.getItem('cook') || '{}') };
function openCook() {
  const c = UI.cook, f = UI.rz;
  const items = cookItems().sort((a, b) => cmp(a.mhd || '9999', b.mhd || '9999') || a.name.localeCompare(b.name, 'de'));
  if (!items.length) return toast('Im Vorrat ist gerade nichts zum Kochen');
  // Beim ersten Öffnen ist vorausgewählt, was bald abläuft (aber noch nicht abgelaufen ist)
  const use = new Set(c.use ? c.use.filter((id) => items.some((x) => +x.id === id)) : items.filter((x) => mhdSoon(x) && x.mhd >= today()).map((x) => +x.id));
  const chip = (on, k, v, label, extra = '') => `<button type="button" class="rz-chip ${on ? 'on' : ''}" data-ck="${k}" data-v="${v}" aria-pressed="${on}">${extra}${label}</button>`;
  openSheet(`<form novalidate class="cook"><div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Abbrechen</button><h2>Aus dem Vorrat kochen</h2><span style="width:70px"></span></div>
    <div class="stack" id="ckBody"></div></form>`, async () => {
    if (!aiReady()) return false;
    UI.cook = { ...c, wish: $('#ckWish').value.trim(), use: null };
    localStorage.setItem('cook', JSON.stringify({ time: c.time, strict: c.strict }));
    recipeAi({ time: c.time, strict: c.strict, wish: UI.cook.wish, use: [...use] });
    UI.cook.use = [...use];
    return true;
  });
  const draw = () => {
    const wish = $('#ckWish')?.value ?? c.wish, top = $('.ck-items', sheet)?.scrollTop || 0;
    $('#ckBody').innerHTML = `
    <div class="field"><div class="row-between"><span class="flabel">Was soll auf jeden Fall weg?</span><span class="hint">${use.size ? `${use.size} gewählt` : 'KI wählt frei'}</span></div>
      <div class="rz-wrap ck-items">${items.map((x) => chip(use.has(+x.id), 'use', x.id, h(x.name), x.mhd && diffDays(today(), x.mhd) <= 3 ? `<small class="overdue">${mhdText(x.mhd)}</small>` : '')).join('')}</div>
      <span class="hint">Alles andere aus dem Vorrat darf auch hinein. Abgelaufenes nur, wenn du es antippst.</span></div>
    <div class="field"><span>Ernährung</span><div class="rz-grid2">${DIETS.map(([d, l, col]) => chip(f.diet === d, 'diet', d, l, `<i style="background:${col}"></i>`)).join('')}</div></div>
    <div class="field"><span>Einkaufen</span><div class="rz-grid2">${chip(c.strict, 'strict', 1, 'Nichts dazukaufen')}${chip(!c.strict, 'strict', '', 'Bis 3 Zutaten dazu')}</div>
      <span class="hint">Salz, Öl und Gewürze setzt die KI voraus.</span></div>
    <div class="field"><span>Personen</span><div class="stepper"><button type="button" data-ck="pers" data-v="-1" aria-label="Weniger Personen">−</button><b>${f.persons}</b><button type="button" data-ck="pers" data-v="1" aria-label="Mehr Personen">+</button></div></div>
    <div class="field"><span>Zeit</span><div class="rz-wrap">${[[20, '≤ 20 Min.'], [30, '≤ 30 Min.'], [45, '≤ 45 Min.'], [0, 'Egal']].map(([t, l]) => chip(c.time === t, 'time', t, l)).join('')}</div></div>
    <label class="field"><span>Worauf habt ihr Lust? (freiwillig)</span><input id="ckWish" maxlength="200" value="${h(wish)}" placeholder="z. B. Auflauf, etwas Scharfes" autocomplete="off"></label>
    ${aiReady() ? `<button type="submit" class="btn primary block rz-go"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg>3 Rezepte vorschlagen</button>
      <span class="hint" style="text-align:center">Dafür geht die Liste deiner Lebensmittel an die KI. Eine Suche kostet ein paar Cent.</span>`
    : '<div class="card"><b>KI noch nicht eingerichtet</b><div class="muted" style="font-size:13px;margin:4px 0 10px">Dafür braucht die App einmalig den KI-Schlüssel und die KI-Bibliothek auf dem Server.</div><button type="button" class="btn" data-ck="setup">Zu den Einstellungen</button></div>'}`;
    $('.ck-items', sheet).scrollTop = top;
  };
  draw();
  $('form', sheet).addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-ck]');
    if (!b) return;
    const v = b.dataset.v;
    switch (b.dataset.ck) {
      case 'use': if (!use.delete(+v)) use.add(+v); break;
      case 'diet': f.diet = v; saveRz(); break;
      case 'pers': f.persons = Math.max(1, Math.min(12, f.persons + +v)); saveRz(); break;
      case 'strict': c.strict = !!v; break;
      case 'time': c.time = +v; break;
      case 'setup': return openSettings();
    }
    draw();
  });
}
async function recipeSaveAi() {
  const r = UI.rzCur;
  const item = { name: r.name, diet: r.diet, meals: r.meals, time: r.time, kcal: r.kcal, kid: r.kid ? 1 : 0, ing: r.ing, steps: r.steps, source: 'ai' };
  try {
    const st = await api('save', { table: 'recipes', item });
    S = st;
    const saved = [...S.recipes].sort((a, b) => b.id - a.id).find((x) => x.name === r.name);
    if (saved) await mutate('favorite', { ref: 'r' + saved.id, on: true });
    delete UI.rzAi[r.id];
    if (saved) {
      // Welcher Vorrats-Artikel gemeint ist, bleibt privat auf diesem Gerät
      const map = stockMap(), m = Object.fromEntries(r.ing.filter((x) => x.s).map((x) => [x.n, x.s]));
      if (Object.keys(m).length) { map['r' + saved.id] = m; localStorage.setItem('rzStock', JSON.stringify(map)); }
      UI.rzCur = withStock({ ...saved, id: 'r' + saved.id, dbId: saved.id, own: true, kid: !!+saved.kid });
    }
    toast('Rezept gespeichert und gemerkt ♥');
    render();
  } catch (e) { toast(e.message.includes('Internet') ? 'Zum Speichern braucht die App Internet.' : e.message); }
}

/* Eigenes Rezept: Zutaten als Text („200 g Mehl“), Mengen für die angegebene Personenzahl */
const UNIT_MAP = { g: 'g', gramm: 'g', kg: 'kg', ml: 'ml', l: 'l', liter: 'l', el: 'EL', tl: 'TL', 'stk.': 'Stk.', stk: 'Stk.', 'stück': 'Stk.', zehe: 'Zehe', zehen: 'Zehe', prise: 'Prise', prisen: 'Prise', bund: 'Bund', dose: 'Dose', dosen: 'Dose', scheibe: 'Scheibe', scheiben: 'Scheibe', 'pck.': 'Pck.', pck: 'Pck.', packung: 'Pck.', becher: 'Becher', rolle: 'Rolle', glas: 'Glas' };
const PANTRY = /^(salz|pfeffer|öl|olivenöl|rapsöl|zucker|essig|brühe|gemüsebrühe|paprikapulver|currypulver|zimt|muskat|oregano|thymian|mehl)\b/i;
const CAT_GUESS = [
  [/salat|tomate|gurke|paprika|zwiebel|knoblauch|möhre|karotte|kartoffel|zucchini|brokkoli|spinat|lauch|pilz|champignon|apfel|banane|zitrone|limette|beere|kräuter|petersilie|basilikum|schnittlauch|ingwer|avocado|kohl|kürbis|sellerie|aubergine|minze|dill|koriander|rucola/i, 'Obst & Gemüse'],
  [/brot|brötchen|toast|baguette|ciabatta|tortilla|wrap|bagel|fladen/i, 'Backwaren'],
  [/milch|joghurt|quark|käse|sahne|butter|ei(er)?\b|eier|schmand|frischkäse|mozzarella|feta|parmesan|tofu|teig|gnocchi|spätzle/i, 'Kühlregal'],
  [/fleisch|hähnchen|huhn|pute|rind|schwein|hack|schinken|wurst|würstchen|speck|salami|lachs|fisch|thunfisch|garnele|kabeljau/i, 'Fleisch & Fisch'],
  [/\(tk\)|tiefkühl|gefroren/i, 'Tiefkühl'],
];
const guessCat = (n) => (CAT_GUESS.find(([re]) => re.test(n)) || [null, 'Vorrat'])[1];
function parseIngredients(text, portions) {
  const frac = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3 };
  return text.split(/\r?\n/).map((l) => l.trim().replace(/^[-*•]\s*/, '')).filter(Boolean).slice(0, 60).map((line) => {
    const m = line.match(/^([\d.,/½¼¾⅓]+)?\s*([A-Za-zäöüÄÖÜß.]+)?\s+(.+)$/);
    let q = 0, u = '', n = line;
    if (m && m[1]) {
      const raw = m[1].replace(',', '.');
      q = frac[raw] ?? (raw.includes('/') ? raw.split('/').reduce((a, b) => +a / +b) : parseFloat(raw)) ?? 0;
      const unit = UNIT_MAP[(m[2] || '').toLowerCase()];
      if (unit) { u = unit; n = m[3]; } else { u = 'Stk.'; n = [m[2], m[3]].filter(Boolean).join(' '); }
      if (u === 'kg') { q *= 1000; u = 'g'; }
      if (u === 'l') { q *= 1000; u = 'ml'; }
    }
    return { n: n.slice(0, 80), q: Math.round((q / portions) * 1000) / 1000, u, c: guessCat(n), ...(PANTRY.test(n) ? { p: 1 } : {}) };
  });
}
const ingToText = (ing, portions) => ing.map((x) => (+x.q ? `${fmtNum(Math.round(x.q * portions * 100) / 100)} ${x.u} ${x.n}`.replace(/\s+/g, ' ') : x.n)).join('\n');
function openRecipeForm(rec = null) {
  const r = rec || { name: '', diet: UI.rz.diet, meals: ['abend'], time: 30, kcal: '', ing: [], steps: [] };
  const portions = 2;
  openSheet(`<form novalidate>
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Abbrechen</button><h2>${rec ? 'Rezept bearbeiten' : 'Eigenes Rezept'}</h2><button type="submit" class="save">Speichern</button></div>
    <div class="stack">
      <label class="field"><span>Name</span><input name="name" value="${h(r.name)}" placeholder="z. B. Omas Kartoffelsalat" required></label>
      <div class="frow"><label class="field"><span>Ernährung</span><select name="diet">${opts(Object.fromEntries(DIETS.map(([d, l]) => [d, l])), r.diet)}</select></label>
      <label class="field" style="flex:0 0 96px"><span>Minuten</span><input type="number" name="time" min="1" max="600" value="${h(r.time)}"></label></div>
      <div class="field"><span>Mahlzeit</span><div class="rz-wrap">${Object.entries(MEAL_NAMES).map(([m, l]) => `<label class="rz-chip check-chip"><input type="checkbox" name="meal" value="${m}" ${(r.meals || []).includes(m) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
      <div class="frow"><label class="field"><span>kcal pro Portion</span><input type="number" name="kcal" min="0" max="5000" value="${h(r.kcal || '')}" placeholder="optional"></label>
      <label class="field"><span>Mengen für</span><select name="portions">${opts({ 1: '1 Person', 2: '2 Personen', 3: '3 Personen', 4: '4 Personen', 6: '6 Personen' }, String(portions))}</select></label></div>
      <label class="field"><span>Zutaten – eine pro Zeile</span><textarea name="ing" rows="7" placeholder="200 g Mehl&#10;2 Eier&#10;1 EL Öl&#10;Salz">${h(ingToText(r.ing, portions))}</textarea>
        <span class="hint">Menge, Einheit, Zutat – z. B. „150 g Feta“. Die Kategorie für die Einkaufsliste erkennt die App selbst.</span></label>
      <label class="field"><span>Zubereitung – ein Schritt pro Zeile</span><textarea name="steps" rows="5">${h((r.steps || []).join('\n'))}</textarea></label>
      <p class="error" id="rzErr" hidden></p>
    </div>
  </form>`, async (fd) => {
    const err = $('#rzErr');
    const name = (fd.get('name') || '').toString().trim();
    const ing = parseIngredients((fd.get('ing') || '').toString(), +fd.get('portions') || 2);
    if (!name) { err.textContent = 'Bitte einen Namen eingeben'; err.hidden = false; return false; }
    if (!ing.length) { err.textContent = 'Bitte mindestens eine Zutat eintragen'; err.hidden = false; return false; }
    const item = {
      name, diet: fd.get('diet'), meals: fd.getAll('meal'), time: +fd.get('time') || 30, kcal: +fd.get('kcal') || 0,
      kid: rec?.kid ? 1 : 0, ing, steps: (fd.get('steps') || '').toString().split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
      source: rec?.source === 'ai' ? 'ai' : 'own', ...(rec?.dbId ? { id: rec.dbId } : {}),
    };
    if (!(await save('recipes', item))) return false;
    const saved = rec?.dbId ? S.recipes.find((x) => +x.id === +rec.dbId) : [...S.recipes].sort((a, b) => b.id - a.id).find((x) => x.name === name);
    if (saved) { UI.rzCur = { ...saved, id: 'r' + saved.id, dbId: saved.id, own: true, kid: !!+saved.kid }; UI.rzView = 'detail'; UI.rzBack = 'favs'; UI.rzPersons = UI.rz.persons; UI.rzOff = new Set(saved.ing.map((x, i) => (x.p ? i : -1)).filter((i) => i >= 0)); }
    location.hash = '#rezepte';
    render();
    toast(rec ? 'Rezept gespeichert' : 'Rezept angelegt');
    return true;
  });
}

/* Einstellungen: Rezeptkatalog */
function catalogSettingsCard() {
  const m = CATALOG?.meta;
  const status = !m ? 'Wird beim ersten Öffnen von „Rezepte“ geladen.' : !m.count ? 'Noch nicht geladen.'
    : `${m.count} Rezepte, davon ${m.translated} auf Deutsch.${catalogBusy() ? ` Übersetzung läuft: ${m.batch.done} von ${m.batch.total}.` : ''}`;
  return `<div class="card stack" style="gap:10px"><b>Rezeptkatalog (TheMealDB)</b>
    <span class="hint">${status}</span>
    <div class="btns" style="margin-top:0"><button type="button" class="btn" id="catSyncBtn">${m?.count ? 'Aktualisieren' : 'Katalog laden'}</button>
    ${m && m.count > m.translated && !catalogBusy() ? `<button type="button" class="btn primary" id="catTrBtn" ${aiReady() ? '' : 'disabled'}>Übersetzen</button>` : ''}</div>
    ${m && m.count > m.translated && !aiReady() ? '<span class="hint">Zum Übersetzen zuerst den KI-Schlüssel eintragen.</span>' : ''}</div>`;
}
function bindCatalogSettings() {
  $('#catSyncBtn', sheet)?.addEventListener('click', () => { sheet.close(); location.hash = '#rezepte'; UI.rzView = 'browse'; recipeAction('catSync'); });
  $('#catTrBtn', sheet)?.addEventListener('click', () => { sheet.close(); location.hash = '#rezepte'; UI.rzView = 'browse'; recipeAction('catTranslate'); });
}

/* Einstellungen: KI-Schlüssel */
function aiSettingsCard() {
  const ai = S.ai || {};
  const status = !ai.sdk ? '<span class="overdue">Auf dem Server fehlt noch einmalig „composer install“ (siehe Anleitung).</span>'
    : ai.key ? `Eingerichtet ✓${ai.source === 'server' ? ' (über den Server)' : ''}` : 'Noch kein Schlüssel eingetragen.';
  return `<div class="card stack" style="gap:10px"><b>KI-Rezepte</b>
    <span class="hint">${status}</span>
    ${ai.source === 'server' ? '' : `<label class="field"><span>Anthropic-API-Schlüssel</span><input type="password" id="aiKey" autocomplete="off" placeholder="${ai.key ? '•••••••• gespeichert' : 'sk-ant-…'}"></label>
    <div class="btns" style="margin-top:0"><button type="button" class="btn primary" id="aiKeySave">Speichern</button>${ai.key ? '<button type="button" class="btn danger" id="aiKeyDel">Entfernen</button>' : ''}</div>`}
    <span class="hint">Den Schlüssel bekommst du unter console.anthropic.com → „API Keys“. Er bleibt auf eurem Server und wird nicht wieder angezeigt. Eine KI-Suche kostet je nach Anzahl ein paar Cent.</span></div>`;
}
function bindAiSettings() {
  $('#aiKeySave', sheet)?.addEventListener('click', async () => {
    try { S = await api('ai_key', { key: $('#aiKey', sheet).value }); toast('KI-Schlüssel gespeichert'); sheet.close(); render(); } catch (e) { toast(e.message); }
  });
  $('#aiKeyDel', sheet)?.addEventListener('click', async () => {
    if (!confirm('KI-Schlüssel entfernen?')) return;
    try { S = await api('ai_key', { key: '' }); toast('KI-Schlüssel entfernt'); sheet.close(); render(); } catch (e) { toast(e.message); }
  });
}

/* Beim Scrollen weitere Kacheln nachladen */
function watchMore() {
  UI.rzObs?.disconnect();
  const more = $('#rzMore');
  if (!more || !('IntersectionObserver' in window)) return;
  UI.rzObs = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    UI.rzLimit += 30;
    $('#rzGrid').innerHTML = browseGrid();
    watchMore();
  }, { rootMargin: '600px' });
  UI.rzObs.observe(more);
}

/* ---------- Einkauf ---------- */
function viewShopping() {
  if (UI.shopTab === 'vorrat' && pantryMine()) return viewPantry();
  const open = S.shopping.filter((s) => !+s.done);
  const done = S.shopping.filter((s) => +s.done).sort((a, b) => cmp(b.updated_at, a.updated_at));
  const lastCat = localStorage.getItem('lastCat') || 'Sonstiges';
  const groups = CATEGORIES.concat([...new Set(open.map((s) => s.category))].filter((c) => !CATEGORIES.includes(c)))
    .map((c) => [c, open.filter((s) => s.category === c)]).filter(([, items]) => items.length);
  const known = [...new Set(S.shopping.map((s) => s.name))];
  const last = S.shopping.reduce((m, x) => (!m || x.updated_at > m.updated_at ? x : m), null);
  return `
  ${header('Einkaufsliste', `${open.length} offen${last ? ` · zuletzt geändert von ${h(uname(last.created_by))}` : ''}`,
    `<button class="icon-btn" data-act="exportShop" style="width:auto;padding:0 14px;gap:6px;font-size:14px;font-weight:600" ${open.length ? '' : 'disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>Exportieren</button>`)}
  ${shopSeg()}
  <form class="card quickadd" id="shopAdd">
    <label for="shopName" class="small muted" style="font-weight:600">Artikel hinzufügen</label>
    <div class="row">
      <input id="shopName" name="name" list="shopKnown" placeholder="z. B. Hafermilch" autocomplete="off" required style="flex:1">
      <button class="btn primary" type="submit">Hinzufügen</button>
    </div>
    <div id="shopWarn"></div>
    <datalist id="shopKnown">${known.map((n) => `<option value="${h(n)}">`).join('')}</datalist>
    <div class="row">
      <select name="category" aria-label="Kategorie" style="flex:1">${listOpts(CATEGORIES, lastCat)}</select>
      <select name="amount" aria-label="Menge" style="width:110px">${listOpts(AMOUNTS, '')}</select>
    </div>
  </form>
  ${(() => { const n = open.filter((x) => inStock(x.name).length).length; return n ? `<div class="card p-soon"><span class="p-warn-ico" aria-hidden="true">📦</span><span><b>${n === 1 ? '1 Artikel auf der Liste ist' : `${n} Artikel auf der Liste sind`} noch im Vorrat</b> – markiert mit „im Vorrat“. Vor dem Kaufen prüfen.</span></div>` : ''; })()}
  ${groups.length ? '' : emptyState('basket', 'Alles eingekauft!', 'Neue Artikel oben eintragen.')}
  ${groups.map(([c, items]) => `
    <div class="section-title">${h(c)}</div>
    <div class="list">${items.map(shopRow).join('')}</div>`).join('')}
  ${done.length ? `
    <div class="row-between"><div class="section-title">Erledigt (${done.length})</div><button class="link" data-act="clearShop" style="color:var(--red)">Alle löschen</button></div>
    <div class="list">${done.slice(0, 30 + (UI.moreDone || 0)).map(shopRow).join('')}</div>
    ${done.length > 30 + (UI.moreDone || 0) ? `<button class="btn block" style="margin-top:10px" data-act="moreDone">Weitere anzeigen (${done.length - 30 - (UI.moreDone || 0)})</button>` : ''}` : ''}`;
}
function shopRow(s) {
  const have = +s.done ? [] : inStock(s.name);
  const stock = have.length ? `<span class="rtag stock" title="Im Vorrat: ${h(have.map((x) => `${+x.qty}× ${x.name}`).join(', '))}">${have.reduce((n, x) => n + +x.qty, 0)}× im Vorrat</span>` : '';
  return `<div class="li ${+s.done ? 'done' : ''} ${have.length ? 'instock' : ''}">
    <input type="checkbox" class="check" data-shop="${s.id}" ${+s.done ? 'checked' : ''} aria-label="${h(s.name)} abhaken">
    <button class="grow" data-open="shopping:${s.id}" style="border:0;background:none;text-align:left;display:flex;gap:10px;align-items:center">
      <span class="name" style="flex:1">${h(s.name)}</span>${stock}${s.recipe ? `<span class="rtag" title="für ${h(s.recipe)}">${h(s.recipe)}</span>` : ''}<span class="amount">${h(s.amount)}</span>${avatar(s.created_by)}
    </button>
    <button class="x" data-del="shopping:${s.id}" aria-label="${h(s.name)} löschen">×</button>
  </div>`;
}

/* Einkaufsliste exportieren */
function shopGroups() {
  const open = S.shopping.filter((s) => !+s.done);
  return CATEGORIES.concat([...new Set(open.map((s) => s.category))].filter((c) => !CATEGORIES.includes(c)))
    .map((c) => [c, open.filter((s) => s.category === c)]).filter(([, items]) => items.length);
}
function shopText(withCats) {
  const line = (s) => `☐ ${s.name}${s.amount ? ` (${s.amount})` : ''}`;
  const groups = shopGroups();
  const head = `Einkaufsliste – ${fmt(today(), { weekday: 'short', day: 'numeric', month: 'long' })}`;
  if (!withCats) return [head, '', ...groups.flatMap(([, items]) => items.map(line))].join('\n');
  return [head, ...groups.flatMap(([c, items]) => ['', c.toUpperCase(), ...items.map(line)])].join('\n');
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function openShopExport() {
  const canShare = !!navigator.share;
  const count = S.shopping.filter((s) => !+s.done).length;
  openSheet(`<div class="inner">
    <div class="grip"></div>
    <div class="sheet-head"><span style="width:70px"></span><h2>Einkaufsliste exportieren</h2><button type="button" data-close class="save">Fertig</button></div>
    <p class="muted" style="margin:0;font-size:14px">${count} offene Artikel. Erledigte werden nicht exportiert.</p>
    <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="exCats" class="check" checked> Nach Kategorien sortieren</label>
    ${canShare ? '<button type="button" class="btn primary block" data-ex="share">Teilen (WhatsApp, Notizen, Erinnerungen …)</button>' : ''}
    <button type="button" class="btn block ${canShare ? '' : 'primary'}" data-ex="copy">Als Text kopieren</button>
    <button type="button" class="btn block" data-ex="txt">Als Textdatei speichern (.txt)</button>
    <button type="button" class="btn block" data-ex="csv">Als Tabelle speichern (Excel, .csv)</button>
    <button type="button" class="btn block" data-ex="print">Drucken / als PDF</button>
    <pre id="exPreview" style="margin:0;background:#fff;border-radius:12px;padding:12px;font-size:13px;white-space:pre-wrap;max-height:30vh;overflow:auto;font-family:inherit"></pre>
  </div>`);
  const cats = () => $('#exCats').checked;
  const preview = () => { $('#exPreview').textContent = shopText(cats()); };
  preview();
  $('#exCats').addEventListener('change', preview);
  const stamp = today();
  $$('[data-ex]', sheet).forEach((b) => b.addEventListener('click', async () => {
    const text = shopText(cats());
    try {
      switch (b.dataset.ex) {
        case 'share': await navigator.share({ title: 'Einkaufsliste', text }); break;
        case 'copy': await navigator.clipboard.writeText(text); toast('Liste kopiert'); break;
        case 'txt': download(`Einkaufsliste-${stamp}.txt`, text, 'text/plain;charset=utf-8'); break;
        case 'csv': {
          const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const rows = [['Artikel', 'Menge', 'Kategorie', 'Eingetragen von'], ...shopGroups().flatMap(([, items]) => items.map((s) => [s.name, s.amount, s.category, uname(s.created_by)]))];
          // Semikolon + BOM, damit Excel in Deutschland Umlaute und Spalten richtig erkennt
          download(`Einkaufsliste-${stamp}.csv`, '\ufeff' + rows.map((r) => r.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
          break;
        }
        case 'print': {
          const w = window.open('', '_blank');
          if (!w) { toast('Bitte Pop-ups erlauben'); break; }
          const groups = shopGroups();
          w.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Einkaufsliste</title>
            <style>body{font-family:system-ui,sans-serif;margin:32px;color:#1C1917}h1{font-size:22px;margin:0 0 4px}p{color:#57534E;margin:0 0 16px}
            h2{font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:#57534E;margin:18px 0 6px}ul{list-style:none;padding:0;margin:0}
            li{display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid #E7E5E4;font-size:16px}
            li span.b{width:14px;height:14px;border:1.5px solid #1C1917;border-radius:3px;flex:none}li em{margin-left:auto;color:#57534E;font-style:normal}</style></head><body>
            <h1>Einkaufsliste</h1><p>${h(fmtLong(today()))}</p>
            ${cats() ? groups.map(([c, items]) => `<h2>${h(c)}</h2><ul>${items.map((s) => `<li><span class="b"></span>${h(s.name)}<em>${h(s.amount)}</em></li>`).join('')}</ul>`).join('')
              : `<ul>${groups.flatMap(([, items]) => items).map((s) => `<li><span class="b"></span>${h(s.name)}<em>${h(s.amount)}</em></li>`).join('')}</ul>`}
            </body></html>`);
          w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
          break;
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError') toast('Das hat nicht geklappt. Versuch „Als Text kopieren“.');
    }
  }));
}

/* ---------- Aufgaben ---------- */
function taskList() {
  const f = UI.taskFilter;
  let list = S.tasks;
  if (f === 'mine') list = list.filter((x) => +x.assigned_to === me() || +x.assigned_to === 0);
  if (f === 'given') list = list.filter((x) => +x.created_by === me() && +x.assigned_to !== me());
  return list;
}
function viewTasks() {
  const f = UI.taskFilter;
  const list = taskList();
  const prioRank = { hoch: 0, normal: 1, niedrig: 2 };
  const sortFn = (a, b) => (a.status === 'neu' ? 0 : 1) - (b.status === 'neu' ? 0 : 1)
    || cmp((a.due_date || '9999'), b.due_date || '9999') || prioRank[a.priority] - prioRank[b.priority] || b.id - a.id;
  const open = list.filter((x) => x.status !== 'erledigt').sort(sortFn);
  const done = list.filter((x) => x.status === 'erledigt').sort((a, b) => cmp(b.updated_at, a.updated_at));
  const newCount = S.tasks.filter((x) => asksMe(x)).length;
  const seg = (k, l) => `<button data-filter="${k}" aria-pressed="${f === k}">${l}</button>`;
  return `
  ${header('Aufgaben', `${open.length} offen${newCount ? ` · ${newCount} neu` : ''}`)}
  <div class="seg" role="group" aria-label="Filter">${seg('mine', 'Für mich')}${seg('given', 'Von mir')}${seg('all', 'Alle')}</div>
  <div class="stack" style="gap:10px">
    ${open.length ? open.map(taskCard).join('') : emptyState('done', 'Alles erledigt!', 'Gönn dir eine Pause.')}
    ${done.slice(0, 30 + (UI.moreDone || 0)).map(taskCard).join('')}
  </div>
  ${done.length > 30 + (UI.moreDone || 0) ? `<button class="btn block" style="margin-top:10px" data-act="moreDone">Weitere erledigte anzeigen (${done.length - 30 - (UI.moreDone || 0)})</button>` : ''}
  ${done.length ? `<div style="text-align:center;margin-top:8px"><button class="link" data-act="clearTasks" style="color:var(--red)">Erledigte entfernen (${done.length})</button></div>` : ''}`;
}
function taskCard(x) {
  const t = today();
  const mine = +x.assigned_to === me();
  const fromOther = +x.created_by !== me();
  const tags = [];
  const ask = asksMe(x);
  if (ask) tags.push(`<span class="tag tnew">NEU · von ${h(uname(askedBy(x)))}</span>`);
  else if (mine && fromOther) tags.push(`<span class="tag t${cls(x.created_by)}">von ${h(uname(x.created_by))}</span>`);
  else if (+x.assigned_to === 0) tags.push('<span class="tag t0">gemeinsam</span>');
  else if (!mine) tags.push(`<span class="tag t${cls(x.assigned_to)}">für ${h(uname(x.assigned_to))}</span>`);
  else tags.push(`<span class="tag t${cls(me())}">eigene</span>`);
  if (!mine && !ask && x.status === 'neu') tags.push('<span class="tag tgray">wartet auf Annahme</span>');
  if (!mine && +x.assigned_to !== 0 && x.status === 'offen') tags.push('<span class="tag tgray">angenommen ✓</span>');
  if (x.priority === 'hoch') tags.push('<span class="tag thoch">Hoch</span>');
  if (x.priority === 'niedrig') tags.push('<span class="tag tgray">Niedrig</span>');
  const due = x.due_date ? `<span class="${x.status !== 'erledigt' && x.due_date < t ? 'overdue' : ''}">Fällig ${relDay(x.due_date)}${x.due_time ? ', ' + x.due_time : ''}</span>` : '';
  const rep = x.repeat !== 'none' ? ` · ${repLabel(x.repeat, x.days)}` : '';
  const pb = plannedBlock(x);
  return `<div class="task ${x.status === 'erledigt' ? 'done' : ''}">
    <input type="checkbox" class="check" data-task="${x.id}" ${x.status === 'erledigt' ? 'checked' : ''} aria-label="${h(x.title)} erledigt">
    <div class="body" data-open="tasks:${x.id}" role="button" tabindex="0">
      <div class="tags">${tags.join('')}</div>
      <div class="title">${h(x.title)}</div>
      ${x.note ? `<div class="muted" style="font-size:13px;margin-top:2px">„${h(x.note)}“</div>` : ''}
      ${due || rep ? `<div class="meta" style="margin-top:6px">${due}${rep}</div>` : ''}
      ${pb ? `<div class="meta" style="margin-top:4px">Eingeplant ${relDay(pb.date)}, ${pb.start_time} – ${pb.end_time}</div>` : ''}
      ${ask ? `<div class="btns"><button class="btn primary" data-act="accept" data-id="${x.id}">Annehmen</button></div>` : ''}
    </div>
  </div>`;
}

/* ---------- Kalender ---------- */
function viewCalendar() {
  const m = UI.calMode, d = UI.calDate;
  let sub = '';
  if (m === 'monat') sub = fmt(d, { month: 'long', year: 'numeric' });
  if (m === 'woche') { const mo = monday(d); sub = `KW ${isoWeek(mo)} · ${fmt(mo, { day: 'numeric', month: 'short' })} – ${fmt(addDays(mo, 6), { day: 'numeric', month: 'short' })}`; }
  if (m === 'tag') sub = fmtLong(d);
  if (m === 'liste') sub = `${fmt(d, { day: 'numeric', month: 'short' })} – ${fmt(addDays(d, LIST_DAYS - 1), { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const seg = (k, l) => `<button data-calmode="${k}" aria-pressed="${m === k}">${l}</button>`;
  const todayBtn = `<button class="icon-btn" data-calnav="0" style="width:auto;padding:0 16px;font-size:14px;font-weight:600">Heute</button>`;
  if (wideCal()) {
    if (m === 'woche') { const mo = monday(d), su = addDays(mo, 6); sub = `KW ${isoWeek(mo)} · ${mo.slice(0, 7) === su.slice(0, 7) ? +mo.slice(8) + '.' : fmt(mo, { day: 'numeric', month: 'short' })} – ${fmt(su, { day: 'numeric', month: 'short' })}`; }
    if (m === 'tag') sub = fmtShort(d);
    if (m === 'monat' && innerWidth <= 760) sub = fmt(d, { month: 'short', year: 'numeric' });
    return `<div class="cw-top">
      <button class="icon-btn" data-calnav="-1" aria-label="Zurück"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
      <h2>${sub}</h2>
      <button class="icon-btn" data-calnav="1" aria-label="Weiter"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
      ${todayBtn}<span class="grow"></span>
      <div class="seg" role="group" aria-label="Ansicht">${seg('tag', 'Tag')}${seg('woche', 'Woche')}${seg('monat', 'Monat')}${seg('liste', 'Liste')}</div>
      ${m === 'monat' ? filterBtn() + '<button class="icon-btn" data-act="printMonth" aria-label="Monat drucken"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3h10v6"/><path d="M7 17H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3"/><path d="M7 14h10v7H7z"/></svg></button>' : ''}
      ${canTurn() ? turnBtn('Hochformat') : ''}
      <button class="icon-btn cw-add" data-act="caladd" aria-label="Neuer Eintrag"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
    </div>
    ${m === 'monat' ? wideMonth() + (UI.calFilter ? filterMenu() : '') : m === 'woche' ? wideWeek() : `<div class="cw-page">${m === 'liste' ? calList() : calDay()}</div>`}`;
  }
  return `${header('Kalender', '', `<span class="cal-head">${canTurn() ? turnBtn('Querformat') : ''}${todayBtn}</span>`)}
  <div class="seg" role="group" aria-label="Ansicht">${seg('tag', 'Tag')}${seg('woche', 'Woche')}${seg('monat', 'Monat')}${seg('liste', 'Liste')}</div>
  <div class="calbar">
    <button class="icon-btn" data-calnav="-1" aria-label="Zurück"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
    <h2>${sub}</h2>
    <button class="icon-btn" data-calnav="1" aria-label="Weiter"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
  </div>
  ${m === 'monat' ? calMonth() : m === 'woche' ? calWeek() : m === 'liste' ? calList() : calDay()}`;
}
/* ---------- Kalender im Querformat (Handy gedreht): Woche mit Uhrzeiten, Monat mit lesbaren Einträgen ---------- */
const WIDE = matchMedia('(orientation: landscape) and (min-width: 560px) and (max-height: 560px)');
const wideCal = () => WIDE.matches;
const WH = 28; // Höhe einer Stunde in der Woche
const pillAttrs = (o) => `class="pill p${o.c}${o.done ? ' done' : ''}${blkC(o)}" style="${blkS(o)}"`;
/* Kurz, damit der Titel Platz hat: Symbol statt „Aufgabe:“, „Erinnerung:“, „Geburtstag“ */
const wideTitle = (o) => (o.task ? (o.done ? '☑ ' : '☐ ') + o.item.title : o.rem ? '🔔 ' + o.item.title : o.bday ? '🎂 ' + o.title.replace('Geburtstag ', '') : o.title);
function wideWeek() {
  const mo = monday(UI.calDate), t = today();
  const days = Array.from({ length: 7 }, (_, i) => addDays(mo, i));
  const perDay = byDate(occurrences(mo, days[6]));
  const of = (d) => perDay.get(d) || [];
  const cls7 = (d, i) => `${d === t ? 'today' : ''} ${i > 4 ? 'we' : ''}`;
  const heads = days.map((d, i) => `<button class="${cls7(d, i)}" data-gotoday="${d}" aria-label="${fmtLong(d)} öffnen">${WD[i]} <b>${+d.slice(8)}</b></button>`).join('');
  const hasAll = days.some((d) => of(d).some((o) => !o.start));
  const all = hasAll ? `<div class="cw-row cw-all"><span>Tag</span>${days.map((d, i) => {
    const a = of(d).filter((o) => !o.start), show = a.length > 2 ? 1 : 2;
    return `<div class="${cls7(d, i)}">${a.slice(0, show).map((o) => `<button ${pillAttrs(o)} data-open="${o.table}:${o.item.id}">${h(wideTitle(o))}</button>`).join('')}${a.length > show ? `<button class="cw-more" data-gotoday="${d}">+${a.length - show} weitere</button>` : ''}</div>`;
  }).join('')}</div>` : '';
  const n = new Date(), nowTop = (n.getHours() * 60 + n.getMinutes()) / 60 * WH;
  const cols = days.map((d, i) => `<div class="cw-col ${cls7(d, i)}">${placeTimed(of(d).filter((o) => o.start)).map(({ o, s, e, col, n: c }) => {
    const ht = Math.max(18, (e - s) / 60 * WH - 2);
    return `<button class="tev p${o.c}${blkC(o)}${o.done ? ' done' : ''}" data-open="${o.table}:${o.item.id}" aria-label="${h(`${o.title}, ${timeLabel(o)}, ${uname(o.owner)}${o.ask ? ', angefragt' : ''}`)}" style="top:${Math.min(s / 60 * WH, 24 * WH - 18)}px;height:${ht}px;left:calc((100% - 2px) / ${c} * ${col} + 1px);width:calc((100% - 2px) / ${c} - 1px);${blkS(o)}">
      <b>${h(wideTitle(o))}</b>${ht > 32 && c < 3 ? `<small>${c > 1 || !o.end ? o.start : `${o.start}–${o.end}`}</small>` : ''}</button>`;
  }).join('')}${d === t ? `<div class="cw-now" style="top:${nowTop}px"></div>` : ''}</div>`).join('');
  const hours = Array.from({ length: 24 }, (_, i) => `<span style="top:${i * WH}px">${i ? pad(i) + ':00' : ''}</span>`).join('');
  return `<div class="cw-box"><div class="cw-row cw-head"><span></span>${heads}</div>${all}
    <div class="cw-scroll" id="cwScroll" data-week="${mo}"><div class="cw-row cw-grid" style="height:${24 * WH}px;--wh:${WH}px"><div class="cw-hours">${hours}</div>${cols}</div></div></div>`;
}
/* Monat quer: Termine, Aufgaben und Erinnerungen einzeln ausblenden (merkt sich dieses Gerät, gilt auch beim Drucken).
   Eingeplante Aufgaben zählen als Aufgabe, reine Kategorie-Blöcke als Termin; Geburtstage bleiben immer stehen. */
const CAL_KINDS = { termin: 'Termine', aufgabe: 'Aufgaben', erinnerung: 'Erinnerungen' };
const calHidden = () => (localStorage.getItem('calHide') || '').split(',').filter((k) => CAL_KINDS[k]);
const calKind = (o) => (o.bday ? '' : o.rem ? 'erinnerung' : o.task || (o.block && (o.item.kind === 'task' || +o.item.task_id)) ? 'aufgabe' : 'termin');
const monthOccurrences = (from, to) => { const hide = calHidden(); return occurrences(from, to).filter((o) => !hide.includes(calKind(o))); };
const hiddenLabel = () => calHidden().map((k) => CAL_KINDS[k]).join(', ');
function filterBtn() {
  const hide = calHidden();
  return `<button class="icon-btn cw-fbtn ${hide.length ? 'on' : ''}" data-act="calfilter" aria-expanded="${!!UI.calFilter}" aria-label="Einträge ein- und ausblenden${hide.length ? ', ausgeblendet: ' + hiddenLabel() : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${hide.length ? '<path d="M4 20L20 4"/>' : ''}</svg></button>`;
}
function filterMenu() {
  const hide = calHidden();
  return `<div class="cw-fback" data-act="calfilter"></div>
  <div class="cw-filter" role="group" aria-label="Im Monat anzeigen"><b>Im Monat anzeigen</b>${Object.entries(CAL_KINDS).map(([k, l]) => `<button data-calkind="${k}" role="switch" aria-checked="${!hide.includes(k)}"><span>${l}</span><i></i></button>`).join('')}</div>`;
}
function wideMonth() {
  const first = UI.calDate.slice(0, 8) + '01', start = monday(first), t = today();
  const last = addDays(first, daysInMonth(+first.slice(0, 4), +first.slice(5, 7) - 1) - 1);
  const weeks = Math.ceil((diffDays(start, last) + 1) / 7);
  const perDay = byDate(monthOccurrences(start, addDays(start, weeks * 7 - 1)));
  // So viele Zeilen, wie in ein Feld passen; der Rest steht als „+2“ neben dem Datum
  const fit = Math.max(1, Math.floor(((innerHeight - 78) / weeks - 18) / 16));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(start, i), items = perDay.get(d) || [], more = items.length - fit;
    return `<button class="cw-cell ${d.slice(0, 7) !== first.slice(0, 7) ? 'out' : ''} ${d === t ? 'today' : ''} ${i % 7 > 4 ? 'we' : ''}" data-gotoday="${d}" aria-label="${fmtLong(d)}, ${items.length} ${items.length === 1 ? 'Eintrag' : 'Einträge'}, öffnen">
      <span class="n"><b>${+d.slice(8)}</b>${more > 0 ? `<i>+${more}</i>` : ''}</span>${items.slice(0, fit).map((o) => `<span ${pillAttrs(o)}>${o.start ? o.start + ' ' : ''}${h(wideTitle(o))}</span>`).join('')}</button>`;
  }).join('');
  return `<div class="cw-box"><div class="wd">${WD.map((w) => `<span>${w}</span>`).join('')}</div><div class="cw-month">${cells}</div></div>`;
}
/* Monat drucken: eigene Seite in A4 quer mit allen Einträgen. Die Schrift wird kleiner, bis alles auf ein Blatt passt;
   reicht das nicht, steht der Rest eines Tages als „+3 weitere“ da. */
function printMonth() {
  const first = UI.calDate.slice(0, 8) + '01', start = monday(first);
  const last = addDays(first, daysInMonth(+first.slice(0, 4), +first.slice(5, 7) - 1) - 1);
  const weeks = Math.ceil((diffDays(start, last) + 1) / 7);
  const perDay = byDate(monthOccurrences(first, last));
  let el = $('#print');
  if (!el) { el = document.createElement('div'); el.id = 'print'; document.body.append(el); }
  const fill = (max) => {
    el.innerHTML = `<div class="pr-top"><h1>${fmt(first, { month: 'long', year: 'numeric' })}${calHidden().length ? `<small>ohne ${hiddenLabel()}</small>` : ''}</h1>${legend()}</div>
      <div class="pr-wd">${WD.map((w) => `<span>${w}</span>`).join('')}</div>
      <div class="pr-days">${Array.from({ length: weeks * 7 }, (_, i) => {
        const d = addDays(start, i), items = perDay.get(d) || [];
        if (d < first || d > last) return '<div class="pr-day out"></div>';
        const n = items.length > max ? max - 1 : items.length;
        return `<div class="pr-day ${i % 7 > 4 ? 'we' : ''}"><b>${+d.slice(8)}</b>${items.slice(0, n).map((o) => `<span ${pillAttrs(o)}>${o.start ? `${o.start} ` : ''}${h(wideTitle(o))}</span>`).join('')}${items.length > n ? `<small>+${items.length - n} weitere</small>` : ''}</div>`;
      }).join('')}</div>`;
  };
  const fits = () => el.scrollHeight <= el.clientHeight + 1;
  const most = Math.max(2, ...[...perDay.values()].map((a) => a.length));
  el.className = 'fit';
  fill(most);
  let size = 10;
  for (; size >= 7; size -= .5) { el.style.fontSize = size + 'pt'; if (fits()) break; }
  if (size < 7) { el.style.fontSize = '7pt'; for (let max = most - 1; max >= 2 && !fits(); max--) fill(max); }
  el.className = '';
  document.body.classList.add('printing');
  try { window.print(); } catch (e) { toast('Drucken wird hier nicht unterstützt. Bitte die App im Browser öffnen.'); }
}
/* Beim Öffnen steht der Morgen oben; danach bleibt die Stelle, auch wenn sich im Hintergrund etwas ändert */
function bindWideWeek() {
  const el = $('#cwScroll');
  if (!el) return;
  if (UI.cwWeek !== el.dataset.week) {
    UI.cwWeek = el.dataset.week;
    const tops = $$('.tev', el).map((x) => parseFloat(x.style.top));
    UI.cwTop = Math.max(0, Math.min(7 * WH, ...tops) - 8);
  }
  el.scrollTop = UI.cwTop;
  el.addEventListener('scroll', () => { UI.cwTop = el.scrollTop; }, { passive: true });
}
/* Knopf zum Drehen: geht auch mit Drehsperre. Die installierte App darf das direkt, der Browser nur im Vollbild */
const canTurn = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 560;
const turnBtn = (to) => {
  const quer = to === 'Querformat';
  return `<button class="icon-btn turn ${quer ? 'txt' : ''}" data-act="turn" aria-label="${quer ? 'Quer' : 'Hoch'}: ins ${to} drehen"><svg viewBox="0 0 24 24" aria-hidden="true">${quer ? '<rect x="2" y="7" width="20" height="11" rx="2.5"/><path d="M18.5 11v3"/>' : '<rect x="6.5" y="2" width="11" height="20" rx="2.5"/><path d="M10.5 18.5h3"/>'}</svg>${quer ? 'Quer' : ''}</button>`;
};
async function turnCal() {
  const to = wideCal() ? 'portrait' : 'landscape';
  if (to === 'portrait' && UI.turned === 'landscape') return turnFree(); // zurück: das Handy entscheidet wieder selbst
  const lock = async () => { await screen.orientation.lock(to); UI.turned = to; };
  try { await lock(); return; } catch (e) { /* im Browser erst mit Vollbild */ }
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    UI.turnFull = true;
    await lock();
  } catch (e) {
    turnFree();
    toast(to === 'landscape' ? 'Bitte das Handy quer drehen. Dafür muss die automatische Drehung eingeschaltet sein.' : 'Bitte das Handy wieder hochkant drehen.');
  }
}
function turnFree() {
  if (UI.turned) { UI.turned = ''; try { screen.orientation.unlock(); } catch (e) { /* nicht unterstützt */ } }
  if (UI.turnFull) { UI.turnFull = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && UI.turnFull) turnFree(); });
let wideT;
const onTurn = () => { clearTimeout(wideT); wideT = setTimeout(() => { if (S && route() === 'kalender' && !UI.sel && (wideCal() || document.body.classList.contains('calwide'))) render(); }, 80); };
WIDE.addEventListener('change', onTurn);
window.addEventListener('resize', onTurn);
function isoWeek(s) {
  const d = parse(s); d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - y) / 864e5 - 3 + ((y.getUTCDay() + 6) % 7)) / 7);
}
function calMonth() {
  const d = parse(UI.calDate);
  const first = ymd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)));
  const last = ymd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
  const start = monday(first);
  const weeks = Math.ceil((diffDays(start, last) + 1) / 7);
  const end = addDays(start, weeks * 7 - 1);
  const occ = occurrences(start, end);
  const perDay = byDate(occ);
  const t = today();
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const day = addDays(start, i);
    const dots = (perDay.get(day) || []).slice(0, 4).map((o) => `<i class="b${o.c}" style="${o.color ? 'background:' + o.color : ''}"></i>`).join('');
    const c = ['day', day.slice(0, 7) !== first.slice(0, 7) ? 'out' : '', day === t ? 'today' : '', day === UI.calDate ? 'sel' : ''].join(' ');
    cells.push(`<button class="${c}" data-day="${day}" aria-label="${fmtLong(day)}"><span class="n">${+day.slice(8)}</span><span class="dots">${dots}</span></button>`);
  }
  const sel = perDay.get(UI.calDate) || [];
  return `<div class="month"><div class="wd">${WD.map((w) => `<span>${w}</span>`).join('')}</div><div class="days">${cells.join('')}</div></div>
  ${legend()}
  <div class="row-between" style="margin-top:16px"><h2 style="font-size:15px">${fmtLong(UI.calDate)}</h2><button class="link" data-calmode="tag">Tag öffnen</button></div>
  <div class="card" style="margin-top:6px;padding:10px 14px">${sel.length ? sel.map(agendaRow).join('') : '<div class="empty">Keine Einträge.</div>'}</div>`;
}
/* Terminübersicht als Liste: die nächsten LIST_DAYS Tage, nach Tagen gruppiert */
const LIST_DAYS = 60;
const LIST_FILTERS = [['alle', 'Alles'], ['termine', 'Termine'], ['geburtstage', 'Geburtstage'], ['mein', 'Für mich']];
function calList() {
  const from = UI.calDate, to = addDays(from, LIST_DAYS - 1), t = today();
  const f = UI.listFilter || 'alle';
  const occ = occurrences(from, to).filter((o) =>
    f === 'termine' ? o.table === 'events' && !o.bday :
    f === 'geburtstage' ? o.bday :
    f === 'mein' ? (o.owner === +S.me || (!o.bday && o.owner === 0)) : true);
  const chips = `<div class="lchips" role="group" aria-label="Filter">${LIST_FILTERS.map(([k, l]) =>
    `<button data-listfilter="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>`;
  if (!occ.length) return `${chips}<div class="card">${emptyState('relax', 'Keine Einträge', 'In diesem Zeitraum steht nichts an.')}</div>`;
  const perDay = byDate(occ);
  // Lange Listen stückweise zeigen: erst ~120 Einträge, dann „Mehr anzeigen“
  const key = `${from}|${f}`;
  if (UI.listKey !== key) { UI.listKey = key; UI.listLimit = 120; }
  const days = [];
  let rows = 0;
  for (const day of perDay.keys()) { if (rows >= UI.listLimit) break; days.push(day); rows += perDay.get(day).length; }
  const more = days.length < perDay.size;
  let month = '';
  const parts = days.map((day) => {
    const items = perDay.get(day) || [];
    const dd = diffDays(t, day);
    const rel = dd === 0 ? 'Heute' : dd === 1 ? 'Morgen' : dd === -1 ? 'Gestern' : dd > 1 && dd < 7 ? `in ${dd} Tagen` : '';
    const mh = day.slice(0, 7) !== month ? `<h3 class="lmonth">${fmt(day, { month: 'long', year: 'numeric' })}</h3>` : '';
    month = day.slice(0, 7);
    return `${mh}<div class="lday ${day === t ? 'today' : ''} ${day < t ? 'past' : ''}">
      <button class="ldate" data-gotoday="${day}" aria-label="${fmtLong(day)} öffnen"><b>${+day.slice(8)}</b><span>${WD[(parse(day).getUTCDay() + 6) % 7]}</span></button>
      <div class="litems">${rel ? `<div class="lrel">${rel}</div>` : ''}${items.map(agendaRow).join('')}</div>
    </div>`;
  });
  return `${chips}<div class="clist">${parts.join('')}</div>
  ${more ? `<button class="btn block" style="margin-top:12px" data-act="listMore">Mehr anzeigen</button>`
    : `<button class="btn block" style="margin-top:12px" data-calnav="1">Weitere ${LIST_DAYS} Tage</button>`}`;
}
function legend() {
  if (UI.colorMode === 'cat') return `<div class="legend">${(S.categories || []).map((c) => `<span><i style="background:${c.color}"></i>${h(c.name)}</span>`).join('')}<span><i class="bb"></i>Geburtstag</span></div>`;
  return `<div class="legend">${S.users.map((u) => `<span><i class="b${cls(u.id)}"></i>${h(u.name)}</span>`).join('')}<span><i class="b0"></i>Gemeinsam</span><span><i class="bb"></i>Geburtstag</span></div>`;
}
function calWeek() {
  const mo = monday(UI.calDate), t = today();
  const occ = occurrences(mo, addDays(mo, 6));
  const perDay = byDate(occ);
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(mo, i);
    const items = perDay.get(day) || [];
    rows.push(`<div class="wrow ${day === t ? 'today' : ''}">
      <button class="wdate" data-gotoday="${day}" aria-label="${fmtLong(day)} öffnen"><div class="w">${WD[i]}</div><div class="n">${+day.slice(8)}</div></button>
      <div class="wevents">${items.length ? items.map((o) => `<button class="pill p${o.c} ${o.done ? 'done' : ''}${blkC(o)}" style="${blkS(o)}" data-open="${o.table}:${o.item.id}">${o.start ? o.start + ' ' : ''}${h(o.title)}</button>`).join('') : '<span class="empty" style="padding:0">–</span>'}</div>
    </div>`);
  }
  return `<div class="week">${rows.join('')}</div>${legend()}`;
}
/* Überschneidende Einträge nebeneinander anzeigen (je Gruppe): col = Spalte, n = Anzahl Spalten */
function placeTimed(timed) {
  const placed = [];
  let group = [], cols = [], groupEnd = -1;
  const closeGroup = () => { group.forEach((p) => { p.n = cols.length; }); group = []; cols = []; };
  for (const o of timed) {
    const s = toMin(o.start);
    let e = o.end ? toMin(o.end) : s + 30;
    if (e <= s) e = Math.min(s + 30, 24 * 60);
    if (s >= groupEnd) { closeGroup(); groupEnd = e; } else groupEnd = Math.max(groupEnd, e);
    let col = cols.findIndex((end) => end <= s);
    if (col === -1) { col = cols.length; cols.push(e); } else cols[col] = e;
    const p = { o, s, e, col, n: 1 };
    group.push(p); placed.push(p);
  }
  closeGroup();
  return placed;
}
function calDay() {
  const d = UI.calDate;
  const occ = occurrences(d, d);
  const allDay = occ.filter((o) => !o.start);
  const timed = occ.filter((o) => o.start);
  const H = 48;
  const placed = placeTimed(timed);
  const hours = Array.from({ length: 24 }, (_, i) => `<div class="hour" style="top:${i * H}px"><span>${pad(i)}:00</span><i></i></div>`).join('');
  const blocks = placed.map(({ o, s, e, col, n }) => {
    const w = `(100% - 52px) / ${n}`;
    return `<button class="tev p${o.c}${blkC(o)}${o.done ? ' done' : ''}" data-open="${o.table}:${o.item.id}" style="top:${s / 60 * H}px;height:${Math.max(22, (e - s) / 60 * H - 2)}px;left:calc(52px + ${w} * ${col});width:calc(${w} - 4px);${blkS(o)}">
      ${o.block ? `<span class="t">${(UI.colorMode || o.item.color_by) === 'cat' ? avatar(o.owner) : ''}<b>${h(o.title)}</b></span><span class="m">${timeLabel(o)}${o.ask ? ' · angefragt' : ''}${o.cat && o.cat !== o.title ? ' · ' + h(o.cat) : ''} · ${h(uname(o.owner))}</span>`
        : `<span><b>${h(o.title)}</b> · ${timeLabel(o)} · ${h(uname(o.owner))}</span>`}</button>`;
  }).join('');
  const nowM = new Date().getHours() * 60 + new Date().getMinutes();
  const nowLine = d === today() ? `<div class="now" style="top:${nowM / 60 * H - 5}px"><b></b><i></i></div>` : '';
  const sel = UI.sel;
  const tools = sel ? `<div class="selhint"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 11V5a2 2 0 0 1 4 0v6"/><path d="M13 10a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v3a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3l-3-5a2 2 0 0 1 3-2l2 2"/></svg>
      <span><b>Mit dem Finger über die Stunden ziehen.</b> An den Griffen oben und unten anpassen. Scrollen: links bei den Uhrzeiten wischen.</span></div>`
    : `<div class="daytools"><div class="cmode" role="group" aria-label="Farbe nach">
        <button data-cmode="person" aria-pressed="${UI.colorMode === 'person'}">Person</button><button data-cmode="cat" aria-pressed="${UI.colorMode === 'cat'}">Kategorie</button></div>
      </div><div class="planbtns"><button class="btn" data-act="selstart">+ Zeitblock</button><button class="btn primary" data-act="plan">Aufgaben verteilen</button></div>`;
  const selHtml = sel ? `<div class="selbox" id="selbox"><i class="hd top"></i><span id="selLbl"></span><i class="hd bot"></i></div><div class="selpad" id="selpad"></div>` : '';
  const selBar = sel ? `<div class="selbar" id="selbar"><div class="grow"><b id="selRange"></b><span id="selDur"></span></div>
      <button class="btn" data-act="selcancel">Abbrechen</button><button class="btn primary" data-act="selnext">Weiter</button></div>` : '';
  return `${tools}${allDay.length ? `<div class="allday">${allDay.map((o) => `<button class="pill p${o.c} ${o.done ? 'done' : ''}${blkC(o)}" style="${blkS(o)}" data-open="${o.table}:${o.item.id}">${h(o.title)}</button>`).join('')}</div>` : ''}
  <div class="timeline-wrap" id="tl"><div class="timeline">${hours}${blocks}${nowLine}${selHtml}</div></div>${legend()}${selBar}`;
}

/* ---------- Erinnerungen ---------- */
function viewReminders() {
  const t = today();
  const bd = S.events.filter((e) => e.kind === 'geburtstag')
    .map((e) => { const n = expand(e.date, 'yearly', t, addDays(t, 366))[0]; return { e, n, d: diffDays(t, n) }; })
    .sort((a, b) => a.d - b.d);
  const rem = S.reminders.map((r) => {
    const n = expand(r.date, r.repeat, t, addDays(t, 800)).find((d) => d > t || (d === t && r.time >= nowHM()));
    return { r, n };
  }).sort((a, b) => cmp((a.n || '9999'), b.n || '9999'));
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `${header('Erinnerungen', 'Geburtstage & wiederkehrende Hinweise')}
  ${perm === 'default' ? `<div class="card alert" style="margin-bottom:6px"><div style="font-weight:600">Benachrichtigungen einschalten?</div><div class="muted" style="font-size:13px;margin-top:4px">Dann meldet sich die App bei Erinnerungen und neuen Aufgaben.</div><div class="btns"><button class="btn primary" data-act="notify">Einschalten</button></div></div>` : ''}
  <div class="section-title">Geburtstage</div>
  <div class="list">${bd.length ? bd.map(({ e, n, d }) => `
    <button class="li" data-open="events:${e.id}" style="width:100%;border-left:0;border-right:0;border-top:0;background:none;text-align:left">
      <span class="ico" style="background:var(--bdbg);color:var(--bdfg)">${n.slice(8)}.${n.slice(5, 7)}</span>
      <span class="grow"><span class="name" style="display:block;font-weight:600">${h(e.title)}</span><span class="meta">${ageText(e, n).replace(' · ', '')}${ageText(e, n) ? ' · ' : ''}${inDays(d)}</span></span>
      <span class="meta" style="padding-right:8px">${e.remind === 'none' ? 'keine Erinnerung' : REMIND_BDAY[e.remind]}</span>
    </button>`).join('') : '<div class="li"><span class="empty">Noch keine Geburtstage. Tippe auf +.</span></div>'}</div>
  <div class="section-title">Erinnerungen</div>
  <div class="list">${rem.length ? rem.map(({ r, n }) => `
    <button class="li" data-open="reminders:${r.id}" style="width:100%;border-left:0;border-right:0;border-top:0;background:none;text-align:left;${n ? '' : 'opacity:.55'}">
      <span class="ico" style="${r.color ? `background:color-mix(in srgb, ${r.color} 15%, #fff);color:${r.color}` : `background:var(--u${cls(r.owner)}bg);color:var(--u${cls(r.owner)})`}">${clockSvg}</span>
      <span class="grow"><span class="name" style="display:block;font-weight:600">${h(r.title)}</span>
      <span class="meta">${n ? relDay(n) + ', ' + r.time : 'abgelaufen'}${r.repeat !== 'none' ? ' · ' + repLabel(r.repeat) : ''} · ${h(uname(r.owner))}</span></span>
    </button>`).join('') : '<div class="li"><span class="empty">Noch keine Erinnerungen.</span></div>'}</div>`;
}
const nowHM = () => `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`;

/* ---------- Ereignisse ---------- */
function bindView(r) {
  const app = $('#app');
  if (r === 'einkauf' && $('#pSearch')) {
    $('#pSearch').addEventListener('input', (e) => { UI.pQuery = e.target.value; $('#pList').innerHTML = pantryList(); });
  }
  if (r === 'einkauf' && $('#shopAdd')) {
    const addShop = async (fd) => {
      localStorage.setItem('lastCat', fd.get('category'));
      if (await save('shopping', { name: fd.get('name'), category: fd.get('category'), amount: fd.get('amount') })) $('#shopName')?.focus();
    };
    $('#shopAdd').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      // Schon im Vorrat? Erst nachfragen, damit nichts doppelt gekauft wird
      const hits = inStock(String(fd.get('name') || ''));
      if (!hits.length) return addShop(fd);
      const w = $('#shopWarn');
      w.innerHTML = shopWarnHtml(fd.get('name'), hits);
      w.onclick = async (e) => {
        const b = e.target.closest('[data-warn]');
        if (!b) return;
        w.innerHTML = '';
        if (b.dataset.warn === 'yes') return addShop(fd);
        $('#shopName').value = ''; $('#shopName').focus();
        toast('Gut – nicht auf die Liste gesetzt');
      };
    });
    $('#shopName').addEventListener('change', (ev) => {
      const prev = S.shopping.find((s) => s.name.toLowerCase() === ev.target.value.trim().toLowerCase());
      if (prev) $('#shopAdd [name=category]').value = prev.category;
    });
  }
  if (r === 'rezepte') {
    const search = $('#rzSearch');
    search?.addEventListener('input', () => {
      clearTimeout(UI.rzSearchT);
      UI.rzSearchT = setTimeout(() => { UI.rzQuery = search.value; UI.rzLimit = 30; $('#rzGrid').innerHTML = browseGrid(); watchMore(); }, 180);
    });
    watchMore();
    $('#rzKcal')?.addEventListener('input', (e) => { $('#rzKcalLbl').textContent = `${e.target.value} kcal`; $('#rzKcalHint').textContent = kcalHint(+e.target.value); });
  }
  if (r === 'kalender') bindWideWeek();
  if (r === 'kalender' && UI.calMode === 'tag') {
    const tl = $('#tl');
    const nowM = new Date().getHours() * 60;
    tl.scrollTop = UI.sel ? Math.max(0, UI.sel.start / 60 * 48 - 96) : UI.calDate === today() ? Math.max(0, nowM / 60 * 48 - 96) : 7 * 48;
    if (UI.sel) bindSelection(tl);
  }
  if (r === 'budget' && budgetMine()) bindBudget();
  $('#fab').hidden = (r === 'budget' && budgetMine()) || !!(UI.sel && r === 'kalender') || (r === 'rezepte' && (UI.rzView === 'detail' || UI.rzView === 'swipe'));
  app.onclick = async (ev) => {
    const b = ev.target.closest('[data-rz],[data-act],[data-open],[data-del],[data-filter],[data-cmode],[data-listfilter],[data-calmode],[data-calkind],[data-calnav],[data-day],[data-gotoday]');
    if (!b) return;
    const ds = b.dataset;
    if (ds.rz) return recipeAction(ds.rz, ds.v, b);
    if (ds.open) { const [tb, id] = ds.open.split(':'); return openItem(tb, +id); }
    if (ds.del) { const [tb, id] = ds.del.split(':'); return del(tb, +id); }
    if (ds.filter) { UI.taskFilter = ds.filter; return render(); }
    if (ds.cmode) { UI.colorMode = UI.colorMode === ds.cmode ? '' : ds.cmode; localStorage.setItem('colorMode', UI.colorMode); return render(); }
    if (ds.listfilter) { UI.listFilter = ds.listfilter; localStorage.setItem('listFilter', ds.listfilter); return render(); }
    if (ds.calmode) { if (ds.calmode === 'liste' && UI.calMode !== 'liste') UI.calDate = today(); UI.calMode = ds.calmode; localStorage.setItem('calMode', ds.calmode); return render(); }
    if (ds.calkind) {
      const hide = calHidden();
      localStorage.setItem('calHide', (hide.includes(ds.calkind) ? hide.filter((k) => k !== ds.calkind) : [...hide, ds.calkind]).join(','));
      render();
      return $(`[data-calkind="${ds.calkind}"]`)?.focus({ preventScroll: true });
    }
    if (ds.day) { if (UI.calDate === ds.day) { UI.calMode = 'tag'; } UI.calDate = ds.day; return render(); }
    if (ds.gotoday) { UI.calDate = ds.gotoday; UI.calMode = 'tag'; return render(); }
    if (ds.calnav) {
      const n = +ds.calnav;
      if (n === 0) UI.calDate = today();
      else if (UI.calMode === 'tag') UI.calDate = addDays(UI.calDate, n);
      else if (UI.calMode === 'woche') UI.calDate = addDays(UI.calDate, 7 * n);
      else if (UI.calMode === 'liste') UI.calDate = addDays(UI.calDate, LIST_DAYS * n);
      else { const d = parse(UI.calDate); UI.calDate = ymd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))); }
      return render();
    }
    switch (ds.act) {
      case 'calfilter': UI.calFilter = !UI.calFilter; return render();
      case 'printMonth': return printMonth();
      case 'turn': return turnCal();
      case 'caladd': return openForm(defaultType());
      case 'install': return doInstall();
      case 'listMore': UI.listLimit += 150; return render();
      case 'moreDone': UI.moreDone = (UI.moreDone || 0) + 50; return render();
      case 'installHide': localStorage.setItem('installHide', String(Date.now())); return render();
      case 'appcheck': return openAppCheck();
      case 'selstart': {
        const nowM = new Date().getHours() * 60 + new Date().getMinutes();
        const start = UI.calDate === today() ? Math.min(23 * 60, Math.ceil(nowM / 30) * 30) : 9 * 60;
        UI.sel = { start, end: Math.min(24 * 60, start + 60) };
        return render();
      }
      case 'plan': return openPlan();
      case 'selcancel': UI.sel = null; return render();
      case 'selnext': {
        const sel = UI.sel; UI.sel = null; render();
        return openForm('zeitblock', null, { date: UI.calDate, start_time: minToT(sel.start), end_time: minToT(sel.end) });
      }
      case 'accept': { const t = S.tasks.find((x) => +x.id === +ds.id); await save('tasks', { id: t.id, status: 'offen' }); toast('Aufgabe angenommen'); break; }
      case 'later': UI.later.add(+ds.id); sessionStorage.setItem('later', JSON.stringify([...UI.later])); render(); break;
      case 'goday': UI.calDate = today(); UI.calMode = 'tag'; location.hash = '#kalender'; break;
      case 'clearShop': if (confirm('Alle erledigten Artikel löschen?')) mutate('clear_shopping', {}); break;
      case 'clearTasks': {
        const ids = taskList().filter((x) => x.status === 'erledigt').map((x) => +x.id);
        if (ids.length && confirm(`${ids.length} erledigte Aufgabe(n) aus der Liste entfernen?`)) mutate('clear_tasks', { ids });
        break;
      }
      case 'exportShop': openShopExport(); break;
      case 'shopTab': UI.shopTab = ds.v; localStorage.setItem('shopTab', ds.v); render.last = ''; return render();
      case 'pPlace': UI.pPlace = ds.v; return render();
      case 'pq': return pantryQty(+ds.id, +ds.v);
      case 'pOpen': return openPantryForm(pantry().find((x) => +x.id === +ds.id));
      case 'pToShop': return pantryToShop(+ds.id);
      case 'pDel': { const x = pantry().find((i) => +i.id === +ds.id); if (x && confirm(`${x.name} aus dem Vorrat löschen?`)) del('pantry', x.id); break; }
      case 'scan': return openScanner();
      case 'cook': return openCook();
      case 'bd': return budgetAction(ds.v, ds.id);
      case 'pantry': UI.shopTab = 'vorrat'; localStorage.setItem('shopTab', 'vorrat'); location.hash = '#einkauf'; return render();
      case 'notify': await askNotify(); render(); break;
      case 'settings': openSettings(); break;
    }
  };
  app.onkeydown = (ev) => { if (ev.key === 'Enter' && ev.target.matches('[role=button][data-open]')) ev.target.click(); };
  app.onchange = async (ev) => {
    const el = ev.target;
    if (el.matches('[data-bdfile],[data-bdrem],[data-bdcol]')) return budgetInput(el);
    if (el.dataset.shop) {
      const row = el.closest('.li');
      row.classList.toggle('done', el.checked);
      if (el.checked) {
        row.classList.add('just-done'); burst(el);
        const left = S.shopping.filter((x) => !+x.done && +x.id !== +el.dataset.shop).length;
        if (left === 0) { setTimeout(() => burst(null, 40), 250); toast('Alles eingekauft! Super 🎉'); }
      }
      await saveAnimated('shopping', { id: +el.dataset.shop, done: el.checked });
    }
    if (el.dataset.task) await toggleTask(+el.dataset.task, el.checked, el);
    if (el.dataset.rzing !== undefined) { const i = +el.dataset.rzing; if (el.checked) UI.rzOff.delete(i); else UI.rzOff.add(i); render(); }
    if (el.id === 'rzKcal') { UI.rz.kcal = +el.value; saveRz(); render(); }
  };
}

async function toggleTask(id, checked, el) {
  const t = S.tasks.find((x) => +x.id === id);
  const card = el?.closest('.task');
  if (card && checked) { card.classList.add('done', 'just-done'); burst(el); }
  if (card && !checked) card.classList.remove('done');
  if (checked && t.repeat !== 'none' && t.due_date) {
    // Wiederkehrende Aufgabe: auf den nächsten Termin verschieben
    const next = expand(t.due_date, t.repeat, addDays(t.due_date, 1), addDays(t.due_date, 400), t.days)[0];
    await save('tasks', { id, due_date: next, status: 'offen', done_once: true });
    toast(`Erledigt – nächstes Mal ${relDay(next)}`);
    return;
  }
  await saveAnimated('tasks', { id, status: checked ? 'erledigt' : 'offen' });
}

/* Speichern, aber die Abhak-Animation erst zu Ende spielen lassen */
async function saveAnimated(table, item) {
  const req = send('save', { table, item });
  await new Promise((r) => setTimeout(r, 520));
  try { S = await req; } catch (e) { toast(e.message); }
  render();
}

/* Kleines Konfetti an der Stelle des Häkchens (oder groß in der Mitte) */
function burst(el, count = 14) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 3, width: 0, height: 0 };
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const colors = ['#14B8A6', '#F59E0B', '#F472B6', '#8B5CF6', '#3B82F6', '#F97316'];
  const spread = el ? 60 : 180;
  for (let i = 0; i < count; i++) {
    const c = document.createElement('span');
    c.className = 'confetti';
    const a = Math.random() * Math.PI * 2, d = spread * (0.5 + Math.random() * 0.7);
    c.style.cssText = `background:${colors[i % colors.length]};--x0:${x - 4}px;--y0:${y - 4}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d + 30}px;--r:${Math.random() * 540 - 270}deg;${i % 3 ? '' : 'border-radius:50%;'}`;
    document.body.append(c);
    setTimeout(() => c.remove(), 900);
  }
}

/* ---------- Eingabe-Blatt ---------- */
const sheet = $('#sheet');
const closeSheetNow = sheet.close.bind(sheet);
sheet.close = () => {
  if (!sheet.open || sheet.classList.contains('closing')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return closeSheetNow();
  sheet.classList.add('closing');
  sheet.closeT = setTimeout(() => { sheet.classList.remove('closing'); closeSheetNow(); }, 190);
};
/* ---------- Zeitbereich mit dem Finger wählen ---------- */
const SLOT = 30, HOUR_PX = 48, SLOT_PX = HOUR_PX * SLOT / 60;
const minToT = (m) => (m >= 1440 ? '23:59' : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
const minLabel = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
function bindSelection(tl) {
  const padEl = $('#selpad'), box = $('#selbox'), inner = $('.timeline', tl);
  const show = () => {
    const { start, end } = UI.sel;
    box.style.top = start / 60 * HOUR_PX + 'px';
    box.style.height = (end - start) / 60 * HOUR_PX + 'px';
    const mins = end - start;
    $('#selLbl').textContent = `${minLabel(start)} – ${minLabel(end)}`;
    $('#selRange').textContent = `${minLabel(start)} – ${minLabel(end)} Uhr`;
    $('#selDur').textContent = mins >= 60 ? `${String(mins / 60).replace('.', ',')} Std. ausgewählt` : `${mins} Min. ausgewählt`;
  };
  show();
  let anchor = null;
  const slotAt = (y) => Math.max(0, Math.min(1440 / SLOT - 1, Math.floor(y / SLOT_PX)));
  const yOf = (ev) => ev.clientY - inner.getBoundingClientRect().top;
  const apply = (slot) => {
    UI.sel = { start: Math.min(anchor, slot) * SLOT, end: (Math.max(anchor, slot) + 1) * SLOT };
    show();
  };
  padEl.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    padEl.setPointerCapture(ev.pointerId);
    const y = yOf(ev), top = UI.sel.start / 60 * HOUR_PX, bot = UI.sel.end / 60 * HOUR_PX;
    // Griffe: oben/unten ziehen verändert nur diese Kante
    if (Math.abs(y - top) < 18) anchor = UI.sel.end / SLOT - 1;
    else if (Math.abs(y - bot) < 18) anchor = UI.sel.start / SLOT;
    else anchor = slotAt(y);
    apply(slotAt(y));
    box.classList.add('active');
  });
  padEl.addEventListener('pointermove', (ev) => {
    if (anchor === null) return;
    const wr = tl.getBoundingClientRect();
    if (ev.clientY < wr.top + 36) tl.scrollTop -= 14;
    else if (ev.clientY > wr.bottom - 36) tl.scrollTop += 14;
    apply(slotAt(yOf(ev)));
  });
  const end = () => { anchor = null; box.classList.remove('active'); };
  padEl.addEventListener('pointerup', end);
  padEl.addEventListener('pointercancel', end);
}

function openSheet(html, onSubmit) {
  // Schließt sich das vorige Fenster gerade noch, sofort beenden – sonst nimmt es das neue mit
  if (sheet.classList.contains('closing')) { clearTimeout(sheet.closeT); closeSheetNow(); }
  sheet.classList.remove('closing');
  document.body.append(toastBox);
  sheet.guard = null;
  sheet.innerHTML = html;
  sheet.showModal();
  const form = $('form', sheet);
  if (onSubmit) form?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (await onSubmit(new FormData(form), ev.submitter)) sheet.close();
  });
  $$('[data-close]', sheet).forEach((b) => b.addEventListener('click', () => sheet.close()));
  sheet.addEventListener('click', (ev) => { if (ev.target === sheet && (!sheet.guard || sheet.guard())) sheet.close(); }, { once: true });
}
/* Hinweise müssen über dem offenen Fenster liegen, sonst sind sie verdeckt */
const toastBox = $('#toasts');
sheet.addEventListener('close', () => { if (sheet.open) return; sheet.guard = null; document.body.append(toastBox); });
sheet.addEventListener('cancel', (ev) => { if (ev.target === sheet && sheet.guard && !sheet.guard()) ev.preventDefault(); });

function defaultType() {
  return { einkauf: 'einkauf', aufgaben: 'aufgabe', erinnerungen: 'erinnerung' }[route()] || 'termin';
}

function openItem(table, id) {
  const item = S[table].find((x) => +x.id === id);
  if (!item) return;
  const type = table === 'blocks' ? 'zeitblock' : table === 'shopping' ? 'einkauf' : table === 'tasks' ? 'aufgabe' : table === 'reminders' ? 'erinnerung' : (item.kind === 'geburtstag' ? 'geburtstag' : 'termin');
  openForm(type, item);
}

function openForm(type, item = null, draft = null) {
  const edit = !!item;
  const data = draft ? { ...(item || {}), ...draft } : item;
  const d = UI.calMode && route() === 'kalender' ? UI.calDate : today();
  const typeSelect = edit ? '' : `<label class="field"><span>Art</span><select name="_type" id="typeSel">${opts({ aufgabe: 'Aufgabe', termin: 'Termin', zeitblock: 'Zeitblock', geburtstag: 'Geburtstag', erinnerung: 'Erinnerung', einkauf: 'Einkauf' }, type)}</select></label>`;
  const titles = { aufgabe: 'Aufgabe', termin: 'Termin', zeitblock: 'Zeitblock', geburtstag: 'Geburtstag', erinnerung: 'Erinnerung', einkauf: 'Artikel' };
  openSheet(`<form novalidate>
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Abbrechen</button><h2>${edit ? titles[type] + ' bearbeiten' : 'Neuer Eintrag'}</h2><button type="submit" class="save">Speichern</button></div>
    ${typeSelect}
    <div id="fields">${formFields(type, data, d)}</div>
    <div id="formWarn"></div>
    <p class="error" id="formErr" hidden></p>
    ${edit ? `<button type="button" class="btn danger block" id="delBtn">Löschen</button>` : ''}
  </form>`, async (fd) => {
    const t = edit ? type : fd.get('_type');
    const res = collect(t, fd);
    if (res.error) { const e = $('#formErr'); e.textContent = res.error; e.hidden = false; return false; }
    // Neuer Artikel für die Einkaufsliste: erst im Vorrat nachsehen
    const hits = !edit && res.table === 'shopping' && !UI.forceShop ? inStock(res.item.name) : [];
    UI.forceShop = false;
    if (hits.length) {
      const w = $('#formWarn');
      w.innerHTML = shopWarnHtml(res.item.name, hits);
      w.onclick = (e) => {
        const b = e.target.closest('[data-warn]');
        if (!b) return;
        if (b.dataset.warn === 'no') { sheet.close(); toast('Gut – nicht auf die Liste gesetzt'); return; }
        UI.forceShop = true; $('form', sheet).requestSubmit();
      };
      w.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return false;
    }
    if (edit) res.item.id = item.id;
    const ok = await save(res.table, res.item);
    const to = res.table === 'tasks' ? res.item.assigned_to : res.table === 'blocks' && res.item.kind === 'task' ? res.item.owner : 0;
    if (ok && !edit && +to !== me() && +to !== 0) toast(`Aufgabe an ${uname(to)} geschickt`);
    if (ok && edit && res.table === 'blocks') {
      const t = linkedTask(S.blocks.find((b) => +b.id === +item.id) || {});
      const want = fd.get('_done') ? 'erledigt' : null;
      if (t && want && t.status !== 'erledigt') await save('tasks', { id: t.id, status: 'erledigt' });
      if (t && !want && t.status === 'erledigt' && fd.has('_donebox')) await save('tasks', { id: t.id, status: 'offen' });
    }
    return ok;
  });
  $('#typeSel')?.addEventListener('change', (ev) => { $('#fields').innerHTML = formFields(ev.target.value, null, d); zbUpdate(); focusFirst(); });
  const form = $('form', sheet);
  form.addEventListener('input', zbUpdate);
  form.addEventListener('change', zbUpdate);
  form.addEventListener('click', (ev) => {
    if (!ev.target.closest('#zCats')) return;
    const keep = Object.fromEntries(new FormData(form));
    delete keep._type;
    openCategories(() => openForm('zeitblock', item, keep));
  });
  zbUpdate();
  $('#delBtn')?.addEventListener('click', async () => {
    if (!confirm(item.from_task ? 'Zeitblock löschen? Die Aufgabe bleibt in der Aufgabenliste.' : 'Wirklich löschen?')) return;
    const table = { einkauf: 'shopping', aufgabe: 'tasks', erinnerung: 'reminders', zeitblock: 'blocks' }[type] || 'events';
    if (await del(table, item.id)) sheet.close();
  });
  if (!edit && type !== 'zeitblock') focusFirst();
}

/* Formular „Zeitblock“: Vorschau in der richtigen Farbe, Titel nur bei Aufgaben */
function zbUpdate() {
  const prev = $('#zprev');
  if (!prev) return;
  const fd = new FormData($('form', sheet));
  const g = (k) => (fd.get(k) ?? '').toString();
  const kind = g('kind') || 'task', cat = g('category'), owner = +g('owner');
  const color = g('color_by') === 'cat' ? catColor(cat) : pcolor(owner);
  const title = kind === 'cat' ? (cat || 'Kategorie wählen') : (g('title').trim() || 'Titel');
  prev.style.setProperty('--bc', color);
  prev.innerHTML = `<span class="top"><b>${h(title)}</b>${avatar(owner)}</span>
    <span class="m">${g('date') ? fmtShort(g('date')) + ' · ' : ''}${h(g('start_time'))} – ${h(g('end_time'))}${cat ? ' · ' + h(cat) : ''} · ${h(ownerLabel(owner))}</span>`;
  $('#zTitle').hidden = kind === 'cat';
  const custom = g('repeat') === 'custom';
  const days = fd.getAll('day').join(',');
  $('#zDaysBox').hidden = !custom;
  $('#zDaysHint').textContent = custom ? (days ? `Wiederholt sich jeden ${daysLabel(days)}.` : 'Bitte mindestens einen Tag wählen.') : '';
  if (g('repeat') !== 'none') prev.querySelector('.m').textContent += ' · ' + repLabel(g('repeat'), days);
}
function focusFirst() { setTimeout(() => $('#fields input')?.focus(), 50); }

function formFields(type, it, d) {
  it = it || {};
  const v = (k, def = '') => h(it[k] ?? def);
  const note = `<label class="field"><span>Notiz</span><textarea name="note" rows="2">${v('note')}</textarea></label>`;
  if (type === 'zeitblock') {
    const cats = S.categories || [];
    const kind = it.kind || 'task';
    const cat = it.category ?? cats[0]?.name ?? '';
    const owner = +(it.owner ?? me());
    const colorBy = it.color_by || 'person';
    const radio = (name, val, cur, label) => `<label><input type="radio" name="${name}" value="${val}" ${String(cur) === String(val) ? 'checked' : ''}><span>${label}</span></label>`;
    const t = it.id ? linkedTask(it) : null;
    const selDays = new Set(String(it.days || '').split(',').map(Number).filter(Boolean));
    if (!selDays.size) selDays.add(weekday(it.date || d) + 1);
    return `<div class="stack">
    <div class="zprev" id="zprev"></div>
    <div class="seg2" role="radiogroup" aria-label="Art">${radio('kind', 'task', kind, 'Aufgabe')}${radio('kind', 'cat', kind, 'Nur Kategorie')}</div>
    <label class="field" id="zTitle"><span>Titel</span><input name="title" value="${kind === 'task' ? v('title') : ''}" placeholder="z. B. Garten winterfest machen"></label>
    <label class="field"><span>Datum</span><input type="date" name="date" value="${v('date', d)}" required></label>
    <div class="frow"><label class="field"><span>Von</span><input type="time" name="start_time" step="900" value="${v('start_time', '09:00')}" required></label>
    <label class="field"><span>Bis</span><input type="time" name="end_time" step="900" value="${v('end_time', '10:00')}" required></label></div>
    <div class="field"><div class="row-between"><span class="flabel">Kategorie</span><button type="button" class="link" id="zCats">Kategorien verwalten</button></div>
      <div class="chips" role="radiogroup" aria-label="Kategorie">${cats.map((c) => `<label class="chip" style="--bc:${c.color}"><input type="radio" name="category" value="${h(c.name)}" ${c.name === cat ? 'checked' : ''}><i></i>${h(c.name)}</label>`).join('') || '<span class="hint">Noch keine Kategorien. Leg über „Kategorien verwalten“ welche an.</span>'}</div></div>
    <div class="field"><span>Für wen</span>
      <div class="pchips" role="radiogroup" aria-label="Für wen">${[me(), other(), 0].filter((x) => x !== undefined).map((id) => `<label class="pchip" style="--bc:${pcolor(id)}"><input type="radio" name="owner" value="${id}" ${+id === owner ? 'checked' : ''}>${avatar(id)}<span>${h(ownerLabel(id))}</span></label>`).join('')}</div>
      <span class="hint">Einen Aufgaben-Block für ${h(uname(other()))} muss ${h(uname(other()))} erst annehmen. Er steht dann auch in der Aufgabenliste.</span></div>
    <div class="field"><span>Farbe des Blocks</span>
      <div class="seg2" role="radiogroup" aria-label="Farbe des Blocks">${radio('color_by', 'person', colorBy, 'Farbe der Person')}${radio('color_by', 'cat', colorBy, 'Farbe der Kategorie')}</div></div>
    <div class="frow"><label class="field"><span>Wiederholen</span><select name="repeat" id="zRepeat">${opts({ none: 'Nie', daily: 'Täglich', weekdays: 'Werktags (Mo–Fr)', weekly: 'Wöchentlich', custom: 'Benutzerdefiniert …' }, it.repeat || 'none')}</select></label>
    <label class="field"><span>Erinnern</span><select name="remind">${opts({ none: 'Keine', '0': 'Zu Beginn', '15': '15 Min. vorher', '60': '1 Std. vorher' }, it.remind || 'none')}</select></label></div>
    <div class="field" id="zDaysBox" ${it.repeat === 'custom' ? '' : 'hidden'}><span>An diesen Tagen</span>
      <div class="daypick" role="group" aria-label="Wochentage">${DAY_SHORT.map((n, i) => `<label><input type="checkbox" name="day" value="${i + 1}" ${selDays.has(i + 1) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>
      <span class="hint" id="zDaysHint"></span></div>
    ${t ? `<label class="checkline"><input type="hidden" name="_donebox" value="1"><input type="checkbox" class="check" name="_done" ${t.status === 'erledigt' ? 'checked' : ''}> Aufgabe erledigt</label>` : ''}
    ${note}</div>`;
  }
  if (type === 'einkauf') return `<div class="stack">
    <label class="field"><span>Artikel</span><input name="name" value="${v('name')}" placeholder="z. B. Butter" required></label>
    <div class="frow"><label class="field"><span>Kategorie</span><select name="category">${listOpts(CATEGORIES, it.category || localStorage.getItem('lastCat') || 'Sonstiges')}</select></label>
    <label class="field" style="flex:0 0 110px"><span>Menge</span><select name="amount">${listOpts(AMOUNTS.includes(it.amount ?? '') ? AMOUNTS : AMOUNTS.concat([it.amount]), it.amount || '')}</select></label></div></div>`;
  if (type === 'aufgabe') return `<div class="stack">
    <label class="field"><span>Titel</span><input name="title" value="${v('title')}" placeholder="Was ist zu tun?" required></label>
    <label class="field"><span>Zuweisen an</span><select name="assigned_to" class="hl">${ownerOptions(it.assigned_to ?? (route() === 'aufgaben' && UI.taskFilter === 'given' ? other() : me()), 'mich selbst')}</select>
      <span class="hint">Die andere Person bekommt eine Benachrichtigung und nimmt die Aufgabe an.</span></label>
    <div class="frow"><label class="field"><span>Fällig am</span><input type="date" name="due_date" value="${v('due_date')}"></label>
    <label class="field"><span>Uhrzeit</span><input type="time" name="due_time" value="${v('due_time')}"></label></div>
    <div class="frow"><label class="field"><span>Priorität</span><select name="priority">${opts(PRIO, it.priority || 'normal')}</select></label>
    <label class="field"><span>Wiederholen</span><select name="repeat">${opts({ none: 'Nie', daily: 'Täglich', weekly: 'Wöchentlich', monthly: 'Monatlich', yearly: 'Jährlich' }, it.repeat || 'none')}</select></label></div>
    ${note}</div>`;
  if (type === 'termin') return `<div class="stack">
    <label class="field"><span>Titel</span><input name="title" value="${v('title')}" placeholder="z. B. Zahnarzt" required></label>
    <label class="field"><span>Für wen</span><select name="owner">${ownerOptions(it.owner ?? me())}</select></label>
    <label class="field"><span>Datum</span><input type="date" name="date" value="${v('date', d)}" required></label>
    <div class="frow"><label class="field"><span>Von</span><input type="time" name="start_time" value="${v('start_time')}"></label>
    <label class="field"><span>Bis</span><input type="time" name="end_time" value="${v('end_time')}"></label></div>
    <span class="hint" style="margin-top:-6px">Ohne Uhrzeit = ganztägig</span>
    <div class="frow"><label class="field"><span>Wiederholen</span><select name="repeat">${opts({ none: 'Nie', weekly: 'Wöchentlich', monthly: 'Monatlich', yearly: 'Jährlich' }, it.repeat || 'none')}</select></label>
    <label class="field"><span>Erinnern</span><select name="remind">${opts(REMIND_EVENT, it.remind || '60')}</select></label></div>
    ${note}</div>`;
  if (type === 'geburtstag') {
    const date = it.date ? (it.birth_year ? it.birth_year + it.date.slice(4) : it.date) : '';
    return `<div class="stack">
    <label class="field"><span>Name</span><input name="title" value="${v('title')}" placeholder="z. B. Mama" required></label>
    <label class="field"><span>Geburtsdatum</span><input type="date" name="date" value="${h(date)}" required><span class="hint">Jahr unbekannt? Einfach das aktuelle Jahr nehmen.</span></label>
    <div class="frow"><label class="field"><span>Erinnern</span><select name="remind">${opts(REMIND_BDAY, it.remind || '10080')}</select></label>
    <label class="field"><span>Wen erinnern</span><select name="owner">${ownerOptions(it.owner ?? 0)}</select></label></div>
    ${note}</div>`;
  }
  return `<div class="stack">
    <label class="field"><span>Woran erinnern?</span><input name="title" value="${v('title')}" placeholder="z. B. Müll rausstellen" required></label>
    <label class="field"><span>Wen erinnern</span><select name="owner">${ownerOptions(it.owner ?? me())}</select></label>
    <div class="frow"><label class="field"><span>Datum</span><input type="date" name="date" value="${v('date', d)}" required></label>
    <label class="field"><span>Uhrzeit</span><input type="time" name="time" value="${v('time', '09:00')}" required></label></div>
    <label class="field"><span>Wiederholen</span><select name="repeat">${opts(REPEAT, it.repeat || 'none')}</select></label>
    <div class="field"><span>Farbe</span><div role="radiogroup" aria-label="Farbe">
      <div class="chips" style="margin-bottom:12px"><label class="chip" style="--bc:var(--primary)"><input type="radio" name="color" value="" ${it.color ? '' : 'checked'}>Wie die Person</label></div>
      <div class="swatches">${swatches(it.color)}</div></div></div>
    ${note}</div>`;
}

function collect(type, fd) {
  const g = (k) => (fd.get(k) ?? '').toString().trim();
  const need = (k, msg) => (g(k) ? null : msg);
  if (type === 'einkauf') {
    return need('name', 'Bitte einen Artikel eingeben') ? { error: 'Bitte einen Artikel eingeben' }
      : { table: 'shopping', item: { name: g('name'), category: g('category'), amount: g('amount') } };
  }
  if (type === 'zeitblock') {
    const kind = g('kind') || 'task', category = g('category');
    const title = kind === 'cat' ? category : g('title');
    if (!title) return { error: kind === 'cat' ? 'Bitte eine Kategorie wählen' : 'Bitte einen Titel eingeben' };
    if (!g('date')) return { error: 'Bitte ein Datum wählen' };
    if (!g('start_time') || !g('end_time')) return { error: 'Bitte Beginn und Ende wählen' };
    if (g('end_time') <= g('start_time')) return { error: 'Das Ende muss nach dem Beginn liegen' };
    const days = g('repeat') === 'custom' ? fd.getAll('day').join(',') : '';
    if (g('repeat') === 'custom' && !days) return { error: 'Bitte mindestens einen Wochentag wählen' };
    return { table: 'blocks', item: { title, kind, category, owner: +g('owner'), date: g('date'), start_time: g('start_time'), end_time: g('end_time'), color_by: g('color_by') || 'person', repeat: g('repeat'), days, remind: g('remind'), note: g('note') } };
  }
  if (!g('title')) return { error: 'Bitte einen Titel eingeben' };
  if (type === 'aufgabe') {
    if (g('repeat') !== 'none' && !g('due_date')) return { error: 'Für Wiederholungen bitte ein Fälligkeitsdatum wählen' };
    return { table: 'tasks', item: { title: g('title'), assigned_to: +g('assigned_to'), due_date: g('due_date'), due_time: g('due_time'), priority: g('priority'), repeat: g('repeat'), note: g('note') } };
  }
  if (!g('date')) return { error: 'Bitte ein Datum wählen' };
  if (type === 'termin') {
    if (g('end_time') && !g('start_time')) return { error: 'Bitte auch eine Startzeit eingeben' };
    return { table: 'events', item: { kind: 'termin', title: g('title'), owner: +g('owner'), date: g('date'), start_time: g('start_time'), end_time: g('end_time'), repeat: g('repeat'), remind: g('remind'), note: g('note') } };
  }
  if (type === 'geburtstag') {
    return { table: 'events', item: { kind: 'geburtstag', title: g('title'), owner: +g('owner'), date: g('date'), birth_year: g('date').slice(0, 4), start_time: '', end_time: '', repeat: 'yearly', remind: g('remind'), note: g('note') } };
  }
  if (!g('time')) return { error: 'Bitte eine Uhrzeit wählen' };
  return { table: 'reminders', item: { title: g('title'), owner: +g('owner'), date: g('date'), time: g('time'), repeat: g('repeat'), color: g('color'), note: g('note') } };
}

/* ---------- Kategorien verwalten ---------- */
const CAT_COLORS = ['#0D9488', '#16A34A', '#65A30D', '#CA8A04', '#EA580C', '#DC2626', '#DB2777', '#9333EA', '#0284C7', '#475569'];
const CAT_NAMES = ['Petrol', 'Grün', 'Hellgrün', 'Senf', 'Orange', 'Rot', 'Pink', 'Lila', 'Himmelblau', 'Schiefer'];
const swatches = (cur) => CAT_COLORS.map((c, i) => `<label class="sw" style="--bc:${c}"><input type="radio" name="color" value="${c}" aria-label="${CAT_NAMES[i]}" ${c === cur ? 'checked' : ''}></label>`).join('');
function openCategories(back, editId = 0) {
  const cats = S.categories || [];
  const ed = cats.find((c) => +c.id === +editId);
  const used = new Set(cats.map((c) => c.color));
  const color = ed?.color || CAT_COLORS.find((c) => !used.has(c)) || CAT_COLORS[0];
  const pen = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  const bin = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';
  openSheet(`<form novalidate>
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" id="catBack">${back ? 'Zurück' : 'Schließen'}</button><h2>Kategorien</h2><span style="width:64px"></span></div>
    <p class="hint" style="margin:0 0 12px">Kategorien gelten für euch beide. Ihre Farbe könnt ihr im Kalender statt der Personenfarbe anzeigen.</p>
    <div class="list catlist">${cats.map((c) => `<div class="catrow"><span class="cchip" style="background:${c.color}"></span><span class="grow">${h(c.name)}</span>
      <button type="button" class="cbtn" data-cedit="${c.id}" aria-label="${h(c.name)} bearbeiten">${pen}</button><button type="button" class="cbtn" data-cdel="${c.id}" aria-label="${h(c.name)} löschen">${bin}</button></div>`).join('') || '<div class="empty">Noch keine Kategorien.</div>'}</div>
    <div class="card stack" style="margin-top:14px">
      <b>${ed ? 'Kategorie bearbeiten' : 'Neue Kategorie'}</b>
      <label class="field"><span>Name</span><input name="name" value="${h(ed?.name || '')}" placeholder="z. B. Kinder, Auto, Lernen" maxlength="30"></label>
      <div class="field"><span>Farbe</span><div class="swatches" role="radiogroup" aria-label="Farbe">${swatches(color)}</div></div>
      <p class="error" id="catErr" hidden></p>
      <button class="btn primary block" type="submit">${ed ? 'Änderung speichern' : 'Kategorie hinzufügen'}</button>
      ${ed ? '<button type="button" class="link" id="catNew" style="align-self:center">Abbrechen</button>' : ''}
    </div>
  </form>`, async (fd) => {
    const name = (fd.get('name') || '').toString().trim();
    const err = $('#catErr');
    if (!name) { err.textContent = 'Bitte einen Namen eingeben'; err.hidden = false; return false; }
    if (cats.some((c) => c.name.toLowerCase() === name.toLowerCase() && +c.id !== +editId)) { err.textContent = 'Diese Kategorie gibt es schon'; err.hidden = false; return false; }
    if (await save('categories', { ...(ed ? { id: ed.id } : {}), name, color: fd.get('color') })) { toast(ed ? 'Kategorie geändert' : 'Kategorie angelegt'); openCategories(back); }
    return false;
  });
  $('#catBack').addEventListener('click', () => (back ? back() : sheet.close()));
  $('#catNew')?.addEventListener('click', () => openCategories(back));
  $$('[data-cedit]', sheet).forEach((b) => b.addEventListener('click', () => openCategories(back, +b.dataset.cedit)));
  $$('[data-cdel]', sheet).forEach((b) => b.addEventListener('click', async () => {
    const c = cats.find((x) => +x.id === +b.dataset.cdel);
    if (!confirm(`Kategorie „${c.name}“ löschen? Vorhandene Zeitblöcke bleiben, werden aber grau.`)) return;
    if (await del('categories', c.id)) openCategories(back);
  }));
}

function openSettings() {
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const permText = { granted: 'eingeschaltet', denied: 'im Browser blockiert', default: 'aus', unsupported: 'von diesem Browser nicht unterstützt' }[perm];
  openSheet(`<form>
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Schließen</button><h2>Einstellungen</h2><span style="width:70px"></span></div>
    <div class="card" style="display:flex;gap:12px;align-items:center">${avatar(me(), false)}<div><b>${h(uname(me()))}</b><div class="meta">angemeldet${standalone() ? ' · als App installiert' : ''}</div></div></div>
    ${installCard(true)}
    <div class="card"><b>Benachrichtigungen</b><div class="meta" style="margin-top:4px">Status: ${permText}</div>
      ${perm === 'default' ? '<button type="button" class="btn primary block" style="margin-top:10px" id="notifyBtn">Einschalten</button>' : ''}
      ${perm === 'granted' ? '<button type="button" class="btn block" style="margin-top:10px" id="testBtn">Test-Benachrichtigung</button>' : ''}
      <div class="hint" style="margin-top:8px">Auf dem iPhone funktionieren Benachrichtigungen nur, wenn die App über „Teilen → Zum Home-Bildschirm“ installiert ist. Sie kommen, solange die App geöffnet ist oder im Hintergrund läuft.</div></div>
    <div class="card stack" style="gap:10px"><b>Mein Passwort ändern</b>
      <label class="field"><span>Neues Passwort</span><input type="password" name="password" minlength="6" autocomplete="new-password"></label>
      <button type="submit" class="btn block">Passwort ändern</button></div>
    <div class="card stack" style="gap:10px" id="partnerBox"><b>Passwort von ${h(uname(other()))} zurücksetzen</b>
      <span class="hint">Falls ${h(uname(other()))} das Passwort vergessen hat.</span>
      <label class="field"><span>Neues Passwort für ${h(uname(other()))}</span><input type="password" id="partnerPw" minlength="6" autocomplete="new-password"></label>
      <label class="field"><span>Dein eigenes Passwort zur Bestätigung</span><input type="password" id="ownPw1" autocomplete="current-password"></label>
      <button type="button" class="btn block" id="partnerBtn">Zurücksetzen</button></div>
    <div class="card stack" style="gap:10px"><b>Wiederherstellungscode</b>
      <span class="hint">${UI.hasRecovery === false ? '<span class="overdue">Es gibt noch keinen Code.</span> ' : ''}Damit könnt ihr ein Passwort zurücksetzen, auch wenn ihr es beide vergessen habt. Ein neuer Code ersetzt den alten.</span>
      <label class="field"><span>Dein Passwort zur Bestätigung</span><input type="password" id="ownPw2" autocomplete="current-password"></label>
      <button type="button" class="btn block" id="codeBtn">${UI.hasRecovery === false ? 'Code erstellen' : 'Neuen Code erstellen'}</button></div>
    ${widgetSettingsCard()}
    ${pantrySettingsCard()}
    ${aiSettingsCard()}
    ${catalogSettingsCard()}
    <div class="card stack" style="gap:10px"><b>Daten sichern &amp; übertragen</b>
      <span class="hint">Lade eine Sicherung als Datei herunter oder übernimm Daten aus einer anderen Familien-App, z. B. der alten Version auf Netlify.</span>
      <a class="btn block" href="api.php?action=export" download>Sicherung herunterladen</a>
      <button type="button" class="btn primary block" id="importBtn">Daten übernehmen …</button></div>
    <button type="button" class="btn danger block" id="logoutBtn">Abmelden</button>
  </form>`, async (fd) => {
    try { await api('password', { password: fd.get('password') }); toast('Passwort geändert'); return true; } catch (e) { toast(e.message); return false; }
  });
  $('#partnerBtn').addEventListener('click', async () => {
    try {
      const r = await api('reset_partner', { password: $('#partnerPw').value, own: $('#ownPw1').value });
      sheet.close(); toast(`Neues Passwort für ${r.name} gesetzt. Sag es ${r.name}.`);
    } catch (e) { toast(e.message); }
  });
  $('#codeBtn').addEventListener('click', async () => {
    try {
      const r = await api('recovery_code', { own: $('#ownPw2').value });
      UI.hasRecovery = true; sheet.close(); showRecoveryCode(r.recoveryCode); render();
    } catch (e) { toast(e.message); }
  });
  $('#notifyBtn')?.addEventListener('click', async () => { await askNotify(); sheet.close(); openSettings(); });
  $('#testBtn')?.addEventListener('click', () => notify('Test', 'So sehen Benachrichtigungen aus.'));
  $('#installBtn', sheet)?.addEventListener('click', () => { sheet.close(); doInstall(); });
  $('#appCheckBtn', sheet)?.addEventListener('click', () => openAppCheck());
  $('#logoutBtn').addEventListener('click', async () => {
    if (outbox.length && !confirm(`${outbox.length} Offline-Änderung(en) wurden noch nicht übertragen und gehen verloren. Trotzdem abmelden?`)) return;
    try { await api('logout', {}); } catch (e) { toast(e.message); return; }
    outbox = []; localStorage.removeItem(OUTBOX_KEY); localStorage.removeItem(STATE_KEY);
    location.reload();
  });
  $('#importBtn').addEventListener('click', () => openImport());
  bindWidgetSettings();
  bindAiSettings();
  bindCatalogSettings();
  $('#pShare')?.addEventListener('change', async (e) => {
    try { S = await api('pantry_share', { on: e.target.checked }); toast(e.target.checked ? `${uname(other())} wird jetzt vor Doppelkäufen gewarnt` : 'Warnung für ' + uname(other()) + ' ist aus'); } catch (err) { toast(err.message); e.target.checked = !e.target.checked; }
  });
}

/* ---------- Daten übernehmen: von einer anderen Familien-App oder aus einer Sicherungsdatei ---------- */
const IMPORT_NAMES = { shopping: 'Einkäufe', tasks: 'Aufgaben', events: 'Termine & Geburtstage', reminders: 'Erinnerungen', blocks: 'Zeitblöcke', categories: 'Kategorien', pantry: 'Vorrat', chores: 'Haushaltsvorschläge', budget: 'Buchungen' };
function openImport() {
  const radio = (name, val, cur, label) => `<label><input type="radio" name="${name}" value="${val}" ${cur === val ? 'checked' : ''}><span>${label}</span></label>`;
  openSheet(`<form novalidate>
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" id="impBack">Zurück</button><h2>Daten übernehmen</h2><span style="width:60px"></span></div>
    <div class="stack">
      <div class="seg2" role="radiogroup" aria-label="Woher">${radio('src', 'remote', 'remote', 'Andere App (Netlify)')}${radio('src', 'file', 'remote', 'Sicherungsdatei')}</div>
      <div class="stack" id="impRemote">
        <label class="field"><span>Adresse der alten App</span><input name="url" inputmode="url" autocomplete="url" value="https://familie-app-082794.netlify.app" placeholder="https://…"></label>
        <button type="button" class="btn block" id="impConnect">Verbinden</button>
        <div class="stack" id="impLogin" hidden>
          <div class="field"><span>Wer bist du dort?</span><div class="pchips" role="radiogroup" aria-label="Person" id="impUsers"></div></div>
          <label class="field"><span>Dein Passwort in der alten App</span><input type="password" name="rpassword" autocomplete="off"></label>
          <span class="hint">Das Passwort wird nur für diese Übernahme benutzt und nicht gespeichert.</span>
        </div>
      </div>
      <div class="stack" id="impFile" hidden>
        <label class="field"><span>Sicherungsdatei (.json)</span><input type="file" name="file" accept=".json,application/json,text/plain"></label>
        <label class="field"><span>… oder den Inhalt hier einfügen</span><textarea name="text" rows="3" placeholder='{"app":"familienapp", …}'></textarea></label>
      </div>
      <div class="field"><span>Was passiert mit den Daten hier?</span>
        <div class="seg2" role="radiogroup" aria-label="Modus">${radio('mode', 'merge', 'merge', 'Dazunehmen')}${radio('mode', 'replace', 'merge', 'Ersetzen')}</div>
        <span class="hint" id="impModeHint"></span></div>
      <p class="error" id="impErr" hidden></p>
      <button type="submit" class="btn primary block" id="impGo">Übernehmen</button>
    </div>
  </form>`, async (fd) => {
    const err = $('#impErr'); err.hidden = true;
    const showErr = (m) => { err.textContent = m; err.hidden = false; return false; };
    const mode = fd.get('mode');
    if (mode === 'replace' && !confirm('Wirklich ersetzen? Die übernommenen Listen ersetzen die Einträge hier vollständig.')) return false;
    const btn = $('#impGo'); btn.disabled = true; btn.textContent = 'Wird übernommen …';
    try {
      let res;
      if (fd.get('src') === 'remote') {
        if (!fd.get('ruser')) return showErr('Bitte zuerst verbinden und auswählen, wer du dort bist.');
        res = await api('import_remote', { url: fd.get('url'), user: +fd.get('ruser'), password: fd.get('rpassword'), mode });
      } else {
        const file = fd.get('file');
        const text = file && file.size ? await file.text() : (fd.get('text') || '').toString();
        let data;
        try { data = JSON.parse(text); } catch (e) { return showErr('Die Datei ist keine gültige Sicherung (kein JSON).'); }
        res = await api('import', { data, mode });
      }
      S = res; render();
      const parts = Object.entries(res.imported || {}).filter(([, n]) => n).map(([k, n]) => `${n} ${IMPORT_NAMES[k] || k}`);
      toast(parts.length ? 'Übernommen: ' + parts.join(', ') : 'Es gab nichts zu übernehmen.');
      return true;
    } catch (e) { return showErr(e.message); } finally { btn.disabled = false; btn.textContent = 'Übernehmen'; }
  });
  const form = $('form', sheet);
  const sync = () => {
    const fd = new FormData(form);
    $('#impRemote').hidden = fd.get('src') !== 'remote';
    $('#impFile').hidden = fd.get('src') !== 'file';
    $('#impModeHint').textContent = fd.get('mode') === 'replace'
      ? 'Einkäufe, Aufgaben, Termine usw. hier werden gelöscht und durch die übernommenen ersetzt.'
      : 'Die übernommenen Einträge kommen dazu. Mehrfaches Übernehmen erzeugt keine doppelten Einträge.';
  };
  form.addEventListener('change', sync); sync();
  $('#impBack').addEventListener('click', () => openSettings());
  $('#impConnect').addEventListener('click', async () => {
    const btn = $('#impConnect'), err = $('#impErr');
    btn.disabled = true; btn.textContent = 'Verbinde …'; err.hidden = true;
    try {
      const r = await api('remote_users', { url: form.url.value });
      const mine = r.users.find((u) => u.name.trim().toLowerCase() === uname(me()).trim().toLowerCase()) || r.users[0];
      $('#impUsers').innerHTML = r.users.map((u, i) => `<label class="pchip" style="--bc:${PCOLOR[i === 0 ? '1' : '2']}"><input type="radio" name="ruser" value="${u.id}" ${u === mine ? 'checked' : ''}><span class="av sm c${i === 0 ? 1 : 2}">${h(u.name.charAt(0).toUpperCase())}</span><span>${h(u.name)}</span></label>`).join('');
      $('#impLogin').hidden = false;
      btn.textContent = 'Verbunden ✓';
      form.rpassword.focus();
    } catch (e) { err.textContent = e.message; err.hidden = false; btn.textContent = 'Verbinden'; } finally { btn.disabled = false; }
  });
}

$('#fab').addEventListener('click', () => (route() === 'rezepte' ? openRecipeForm() : route() === 'einkauf' && UI.shopTab === 'vorrat' && pantryMine() ? openPantryForm() : openForm(defaultType())));

/* ---------- Hinweise & Benachrichtigungen ---------- */
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  const host = sheet.open && !sheet.classList.contains('closing') ? sheet : document.body;
  if (toastBox.parentNode !== host) host.append(toastBox);
  toastBox.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 2000);
}

async function askNotify() {
  if (!('Notification' in window)) { toast('Dieser Browser unterstützt keine Benachrichtigungen'); return; }
  const p = await Notification.requestPermission();
  toast(p === 'granted' ? 'Benachrichtigungen sind an' : 'Benachrichtigungen bleiben aus');
}

async function notify(title, body) {
  toast(`${title}: ${body}`);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: 'app-icons/icon-192.png', badge: 'app-icons/icon-192.png', tag: title + body });
    else new Notification(title, { body, icon: 'app-icons/icon-192.png' });
  } catch (e) { /* ignorieren */ }
}

/* Fällige Erinnerungen seit der letzten Prüfung melden */
function checkDue() {
  if (!S) return;
  const now = new Date();
  const lastIso = localStorage.getItem('notifyFrom');
  const last = lastIso ? new Date(lastIso) : now;
  localStorage.setItem('notifyFrom', now.toISOString());
  if (now - last > 3 * 864e5 || now <= last) return; // zu lange her: alte Meldungen nicht nachholen
  const from = localYmd(new Date(last.getTime() - 15 * 864e5));
  const to = localYmd(new Date(now.getTime() + 15 * 864e5));
  const forMe = (owner) => +owner === 0 || +owner === me();
  const at = (date, time) => { const [y, m, d] = date.split('-').map(Number); const [hh, mm] = (time || '08:00').split(':').map(Number); return new Date(y, m - 1, d, hh, mm); };
  const hits = [];
  for (const r of S.reminders) if (forMe(r.owner)) for (const d of expand(r.date, r.repeat, from, to)) hits.push([at(d, r.time), 'Erinnerung', r.title]);
  for (const e of S.events) {
    if (e.remind === 'none' || !forMe(e.owner)) continue;
    const bday = e.kind === 'geburtstag';
    for (const d of expand(e.date, bday ? 'yearly' : e.repeat, from, to)) {
      const when = new Date(at(d, bday ? '08:00' : (e.start_time || '08:00')) - (+e.remind) * 6e4);
      if (bday) when.setHours(8, 0, 0, 0);
      hits.push([when, bday ? 'Geburtstag' : 'Termin', bday ? `${e.title} hat ${diffDays(localYmd(when), d) === 0 ? 'heute' : 'am ' + fmtShort(d)} Geburtstag` : `${e.title} ${e.start_time ? 'um ' + e.start_time : ''} (${relDay(d)})`]);
    }
  }
  for (const b of S.blocks || []) {
    if (b.remind === 'none' || !forMe(b.owner)) continue;
    for (const d of blockDates(b, from, to)) hits.push([new Date(at(d, b.start_time) - (+b.remind) * 6e4), 'Zeitblock', `${b.title} · ${b.start_time} – ${b.end_time}`]);
  }
  for (const t of S.tasks) {
    if (t.status === 'erledigt' || !t.due_date || !(+t.assigned_to === me() || +t.assigned_to === 0)) continue;
    hits.push([at(t.due_date, t.due_time || '08:00'), 'Aufgabe fällig', t.title]);
  }
  hits.push(...pantryDueHits(from, to, at));
  for (const [when, title, body] of hits) if (when > last && when <= now) notify(title, body);
}

/* Neue Aufgaben von der anderen Person melden */
function checkNewTasks() {
  const key = 'seenTasks:' + me();
  const sk = (t) => (t.asked_at ? `${+t.id}:${t.asked_at}` : +t.id); // neu angefragt = neu melden
  const seen = new Set(JSON.parse(localStorage.getItem(key) || 'null') || []);
  const first = !localStorage.getItem(key);
  const incoming = S.tasks.filter((t) => asksMe(t));
  for (const t of incoming) if (!seen.has(sk(t)) && !first) notify(`Neue Aufgabe von ${uname(askedBy(t))}`, t.title);
  localStorage.setItem(key, JSON.stringify(S.tasks.map(sk)));
}

async function refresh() {
  if (!S || sheet.open) return;
  if (outbox.length) return flush();
  try {
    // Der Server antwortet mit „unverändert“, wenn seit dem letzten Stand nichts passiert ist
    const st = await api('state' + (S.rev ? '&since=' + encodeURIComponent(S.rev) : ''));
    if (st.unchanged) { setOnline(true); return; }
    S = st;
    if (!UI.sel && !document.activeElement?.matches('input,select,textarea')) render();
    checkNewTasks();
  } catch (e) { if (e.offline) setOnline(false); }
}

let timersStarted = false;
function startTimers() {
  checkNewTasks();
  checkDue();
  if (timersStarted) return;
  timersStarted = true;
  setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 20000);
  setInterval(checkDue, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refresh(); checkDue(); } });
}

window.addEventListener('hashchange', () => { render(); refresh(); });
/* ---------- Installieren, Updates, Kurzbefehle, Teilen ---------- */
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (S) render(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('App installiert 🎉'); if (S) render(); });
const shareIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" class="ios-share"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v9h14v-9"/></svg>';
/* Welcher Browser? Davon hängt ab, wie man installiert */
function browserKind() {
  const ua = navigator.userAgent;
  if (/FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|; wv\)|GSA\//.test(ua)) return 'inapp';
  if (isIOS()) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'ios-other' : 'ios-safari';
  if (/SamsungBrowser/.test(ua)) return 'samsung';
  if (/Android/.test(ua)) return /Firefox/.test(ua) ? 'android-firefox' : 'android-chrome';
  if (/Edg\//.test(ua) || /Chrome\//.test(ua)) return 'desktop-chrome';
  return 'other';
}
const dots = '<b>⋮</b>';
const INSTALL_STEPS = {
  'ios-safari': `Unten auf ${shareIcon} <b>Teilen</b> tippen, etwas nach unten wischen, dann <b>„Zum Home-Bildschirm“</b> → <b>Hinzufügen</b>.`,
  'ios-other': `Oben rechts auf ${shareIcon} <b>Teilen</b> tippen, dann <b>„Zum Home-Bildschirm“</b>. Klappt das nicht, die Seite in <b>Safari</b> öffnen.`,
  'android-chrome': `Oben rechts auf ${dots} tippen, dann <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b>.`,
  samsung: 'Unten auf <b>☰</b> (Menü) tippen, dann <b>„Seite hinzufügen zu“ → „Startbildschirm“</b>.',
  'android-firefox': `Oben rechts auf ${dots} tippen, dann <b>„Installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b>.`,
  'desktop-chrome': 'In der Adressleiste rechts auf das Symbol <b>„App installieren“</b> klicken, oder im Menü <b>⋮ → „Streamen, speichern und teilen“ → „App installieren“</b>.',
  inapp: 'Du bist im Browser einer anderen App (z. B. WhatsApp). Bitte die Seite in <b>Safari</b> bzw. <b>Chrome</b> öffnen, dann geht es.',
  other: 'Im Menü des Browsers nach <b>„Installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b> suchen.',
};
function installCard(inSettings = false) {
  if (standalone()) return '';
  const hidden = +localStorage.getItem('installHide') || 0;
  if (!inSettings && hidden && Date.now() - hidden < 14 * 864e5) return '';
  const hide = inSettings ? '' : '<button class="btn" data-act="installHide">Später</button>';
  const icon = '<div class="install-icon"><img src="app-icons/icon-192.png" alt=""></div>';
  if (installEvt) return `<div class="card install-card">${icon}<div class="grow"><b>Als App installieren</b>
    <div class="muted">Startet wie eine echte App, auch ohne Internet, mit eigenem Symbol.</div>
    <div class="btns"><button class="btn primary" data-act="install" id="installBtn">Installieren</button>${hide}</div></div></div>`;
  const kind = browserKind();
  return `<div class="card install-card">${icon}<div class="grow"><b>${kind.startsWith('ios') ? 'Auf den Home-Bildschirm legen' : 'Als App installieren'}</b>
    <div class="muted">${INSTALL_STEPS[kind]} Danach startet sie wie eine echte App, auch ohne Internet.</div>
    <div class="btns">${hide}<button class="btn" data-act="appcheck" id="appCheckBtn">App-Check</button></div></div></div>`;
}

/* Android-Widget: kleine eigene App (android/), die sich mit einem Schlüssel statt mit dem Passwort verbindet */
const WIDGET_APK = 'widget/familien-widget.apk';
function widgetSettingsCard() {
  if (!/Android/.test(navigator.userAgent)) return '';
  const n = +S.widgets || 0;
  return `<div class="card stack" style="gap:10px" id="widgetBox"><b>Widget für den Startbildschirm</b>
    <span class="hint">Zeigt Termine, Aufgaben, Einkauf, Geburtstage und mehr auf einen Blick.${pantryMine() ? ' Vorrat und Budget erscheinen nur in deinem Widget. Wer auf dein Handy schaut, kann sie dort sehen.' : ''} ${n ? `<b>${n} ${n === 1 ? 'Gerät' : 'Geräte'} verbunden.</b>` : ''}</span>
    <a class="btn block" href="${WIDGET_APK}" download>1. Widget-App herunterladen</a>
    <button type="button" class="btn primary block" id="widgetLink">2. Verbinden</button>
    ${n ? '<button type="button" class="btn danger block" id="widgetOff">Alle meine Widgets trennen</button>' : ''}</div>`;
}
function bindWidgetSettings() {
  $('#widgetLink', sheet)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const r = await api('widget_link', {});
      S = r.state;
      const base = new URL('./', location.href);
      const q = `u=${encodeURIComponent(base.origin + base.pathname)}&t=${r.token}`;
      const intent = `intent://verbinden?${q}#Intent;scheme=familienwidget;package=de.familienapp.widget;S.browser_fallback_url=${encodeURIComponent(new URL(WIDGET_APK, base).href)};end`;
      btn.outerHTML = `<a class="btn primary block" href="${h(intent)}">Jetzt in der Widget-App öffnen</a>
        <button type="button" class="btn block" id="widgetCopy">Klappt nicht? Code kopieren</button>
        <span class="hint">Den Code in der App „Familien-Widget“ einfügen. Er ist wie ein Schlüssel: bitte nicht weitergeben.</span>`;
      $('#widgetCopy', sheet).addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(`familienwidget://verbinden?${q}`); toast('Code kopiert'); } catch (err) { toast('Kopieren hat nicht geklappt'); }
      });
    } catch (err) { btn.disabled = false; toast(err.message); }
  });
  $('#widgetOff', sheet)?.addEventListener('click', async () => {
    if (!confirm('Alle deine Widgets trennen? Sie bekommen dann keine Daten mehr.')) return;
    try { S = await api('widget_unlink', {}); toast('Widgets getrennt'); openSettings(); } catch (e) { toast(e.message); }
  });
}

/* App-Check: zeigt, ob alles für die Installation stimmt */
async function openAppCheck() {
  const rows = [];
  const add = (okay, label, hint = '') => rows.push(`<div class="checkrow ${okay ? 'good' : 'bad'}"><span class="mark">${okay ? '✓' : '✕'}</span><div><b>${label}</b>${hint && !okay ? `<div class="muted">${hint}</div>` : ''}</div></div>`);
  add(window.isSecureContext && location.protocol === 'https:', 'Sichere Verbindung (HTTPS)', 'Ohne HTTPS lässt sich keine App installieren. In Plesk unter „SSL/TLS-Zertifikate“ Let’s Encrypt aktivieren und die Seite mit https:// öffnen.');
  let man = null, manOk = false;
  try {
    const r = await fetch('manifest.webmanifest', { cache: 'no-store' });
    man = await r.json(); manOk = r.ok && !!man.name;
  } catch (e) { /* unten gemeldet */ }
  add(manOk, 'App-Beschreibung (Manifest) wird geladen', 'Die Datei manifest.webmanifest ist nicht erreichbar. Prüfen, ob sie nach dem Git-Pull im Web-Ordner liegt.');
  let iconsOk = false;
  try { iconsOk = (await Promise.all(['app-icons/icon-192.png', 'app-icons/icon-512.png'].map((u) => fetch(u, { cache: 'no-store' }).then((r) => r.ok)))).every(Boolean); } catch (e) { /* */ }
  add(iconsOk, 'App-Symbole vorhanden', 'Die Symbole (Ordner app-icons) sind nicht erreichbar.');
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => null) : null;
  add(!!reg, 'Service Worker eingerichtet', 'Der Browser hat sw.js nicht übernommen. Seite einmal neu laden; klappt es dann nicht, ist meist HTTPS das Problem.');
  add(!!navigator.serviceWorker?.controller, 'App ist offline-fähig', 'Seite einmal neu laden (bzw. App schließen und wieder öffnen).');
  const kind = browserKind();
  add(kind !== 'inapp', 'Richtiger Browser', INSTALL_STEPS.inapp);
  const verdict = standalone() ? 'Die App läuft bereits installiert. 🎉'
    : installEvt ? 'Alles bereit: Tippe auf „Installieren“.'
    : `So installierst du sie in diesem Browser: ${INSTALL_STEPS[kind]}`;
  openSheet(`<form>
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Schließen</button><h2>App-Check</h2><span style="width:70px"></span></div>
    <div class="card stack" style="gap:2px">${rows.join('')}</div>
    <div class="card" style="margin-top:12px"><div class="muted" style="font-size:14px;line-height:1.45">${verdict}</div>
      ${installEvt ? '<button type="button" class="btn primary block" style="margin-top:10px" id="installBtn">Installieren</button>' : ''}</div>
    <p class="hint" style="margin-top:12px">Gerät: ${h(navigator.userAgent.replace(/\) .*/, ')').slice(0, 120))}</p>
  </form>`);
  $('#installBtn', sheet)?.addEventListener('click', () => { sheet.close(); doInstall(); });
}
async function doInstall() {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice.catch(() => null);
  installEvt = null;
  if (S) render();
}

function setupSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (w) => { if (w && navigator.serviceWorker.controller) showUpdate(w); };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // Neue Version hat übernommen: gleich neu laden, außer es ist gerade ein Formular offen
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController && !UI.updating) return;
    const busy = sheet.open || document.activeElement?.matches('input,select,textarea') || UI.sel;
    if (UI.updating || !busy) location.reload();
    else showUpdate(null);
  });
}
function showUpdate(worker) {
  const bar = $('#updbar');
  bar.hidden = false;
  bar.innerHTML = '<span>Neue Version verfügbar</span><button type="button" class="btn primary sm">Aktualisieren</button>';
  $('button', bar).addEventListener('click', () => {
    UI.updating = true;
    if (worker) worker.postMessage('skipWaiting'); else location.reload();
  });
}

/* Kurzbefehle (?neu=…, ?tag=heute) und Teilen aus anderen Apps (?title=…&text=…&url=…) */
function handleLaunchParams() {
  const p = new URLSearchParams(location.search);
  if (![...p.keys()].length) return;
  history.replaceState(null, '', location.pathname + location.hash);
  const neu = p.get('neu');
  if (p.get('tag') === 'heute') { UI.calMode = 'tag'; UI.calDate = today(); location.hash = '#kalender'; render(); }
  if (['aufgabe', 'termin', 'zeitblock', 'einkauf', 'erinnerung', 'geburtstag'].includes(neu)) return openForm(neu);
  const text = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join('\n').trim();
  if (text) openShared(text);
}
function openShared(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '').trim()).filter(Boolean).slice(0, 40);
  if (lines.length <= 1) return openForm('aufgabe', null, { title: (lines[0] || '').slice(0, 200) });
  openSheet(`<form novalidate>
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Abbrechen</button><h2>Geteilt</h2><button type="submit" class="save">Hinzufügen</button></div>
    <p class="hint" style="margin:0 0 10px">${lines.length} Zeilen – welche sollen auf die Einkaufsliste?${lines.some((l) => inStock(l).length) ? ' Was noch im Vorrat ist, ist schon abgewählt.' : ''}</p>
    <div class="list">${lines.map((l, i) => { const have = inStock(l).length; return `<label class="li"><input type="checkbox" class="check" name="l${i}" ${have ? '' : 'checked'}><span class="grow name">${h(l)}</span>${have ? '<span class="rtag stock">im Vorrat</span>' : ''}</label>`; }).join('')}</div>
    <button type="button" class="btn block" style="margin-top:12px" id="asTask">Stattdessen als eine Aufgabe</button>
  </form>`, async (fd) => {
    const pick = lines.filter((_, i) => fd.get('l' + i));
    for (const name of pick) await send('save', { table: 'shopping', item: { name, category: 'Sonstiges', amount: '' } });
    try { if (!outbox.length) S = await api('state'); } catch (e) { /* offline */ }
    location.hash = '#einkauf';
    render();
    toast(`${pick.length} Artikel auf der Einkaufsliste`);
    return true;
  });
  $('#asTask').addEventListener('click', () => openForm('aufgabe', null, { title: lines[0].slice(0, 200), note: text.slice(0, 500) }));
}


/* ---------- Vorrat (nur für eine Person sichtbar) mit Barcode-Scanner ---------- */
const PLACES = ['Kühlschrank', 'Vorrat', 'Tiefkühl', 'Keller'];
const pantryMine = () => +S.pantry_owner === me();
const pantry = () => S.pantry || [];
const stem = (w) => (w.length > 4 ? w.replace(/(en|n|s|e)$/, '') : w);
const toks = (s) => String(s || '').toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length > 1).map(stem);
/* Gleicher Artikel? „Haferflocken“ passt zu „Haferflocken zart“, aber „Milch“ nicht zu „Kokosmilch“ */
function sameThing(a, b) {
  const A = toks(a), B = toks(b);
  if (!A.length || !B.length) return false;
  const [sh, lg] = A.length <= B.length ? [A, B] : [B, A];
  return sh.every((w) => lg.includes(w));
}
const haveList = () => (pantryMine() ? pantry().filter((x) => +x.qty > 0) : (S.pantry_have || []));
const inStock = (name) => haveList().filter((x) => sameThing(name, x.name));
const mhdSoon = (x) => +x.qty > 0 && x.mhd && diffDays(today(), x.mhd) <= 3;
const mhdText = (d) => { const n = diffDays(today(), d); return n < 0 ? 'abgelaufen' : n === 0 ? 'heute' : n === 1 ? 'morgen' : n <= 14 ? `in ${n} Tagen` : fmt(d, { day: 'numeric', month: 'numeric', year: '2-digit' }); };
const pThumb = (x, big = false) => `<span class="p-thumb ${big ? 'big' : ''} ${mhdSoon(x) ? 'warn' : ''}" aria-hidden="true">${x.image ? `<img src="${h(x.image)}" alt="" ${big ? "" : "loading=\"lazy\""} decoding="async" referrerpolicy="no-referrer">` : h((x.name || '?').charAt(0).toUpperCase())}</span>`;
const LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" class="lock"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const SCAN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M16 8v8"/></svg>';

function shopSeg() {
  if (!pantryMine()) return '';
  const n = pantry().filter((x) => +x.qty > 0).length;
  return `<div class="seg" role="group" aria-label="Bereich"><button data-act="shopTab" data-v="liste" aria-pressed="${UI.shopTab !== 'vorrat'}">Einkaufsliste</button><button data-act="shopTab" data-v="vorrat" aria-pressed="${UI.shopTab === 'vorrat'}">Vorrat${n ? ' · ' + n : ''}</button></div>`;
}

function viewPantry() {
  const all = pantry();
  const have = all.filter((x) => +x.qty > 0);
  const soon = have.filter(mhdSoon).sort((a, b) => cmp(a.mhd, b.mhd));
  const total = have.reduce((n, x) => n + +x.qty, 0);
  return `
  ${header('Vorrat', `${LOCK_SVG} nur für dich sichtbar · ${total} ${total === 1 ? 'Packung' : 'Packungen'}`)}
  ${shopSeg()}
  <div class="p-tools">
    <label class="p-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="pSearch" type="search" placeholder="Im Vorrat suchen …" aria-label="Im Vorrat suchen" value="${h(UI.pQuery || '')}" autocomplete="off"></label>
    <div class="rz-wrap" role="group" aria-label="Lagerort">${['Alle', ...PLACES].map((p) => `<button class="rz-chip ${(UI.pPlace || 'Alle') === p ? 'on' : ''}" data-act="pPlace" data-v="${h(p)}" aria-pressed="${(UI.pPlace || 'Alle') === p}">${h(p)}</button>`).join('')}</div>
  </div>
  ${soon.length ? `<div class="card p-soon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg><span><b>${soon.length === 1 ? '1 läuft bald ab' : `${soon.length} laufen bald ab`}:</b> ${soon.slice(0, 4).map((x) => `${h(x.name)} (${mhdText(x.mhd)})`).join(', ')}</span></div>` : ''}
  ${cookItems().length ? `<button class="card ck-card" data-act="cook"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg><span><b>Aus dem Vorrat kochen</b><small>Die KI schlägt Rezepte mit deinen Zutaten vor</small></span></button>` : ''}
  <div id="pList">${pantryList()}</div>
  <button class="scan-cta" data-act="scan">${SCAN_SVG}Scannen</button>`;
}
function pantryList() {
  const q = (UI.pQuery || '').trim().toLowerCase();
  const place = UI.pPlace || 'Alle';
  const fits = (x) => (place === 'Alle' || x.place === place) && (!q || `${x.name} ${x.brand}`.toLowerCase().includes(q));
  const items = pantry().filter(fits);
  const have = items.filter((x) => +x.qty > 0), empty = items.filter((x) => +x.qty <= 0);
  if (!pantry().length) return emptyState('basket', 'Noch nichts im Vorrat', 'Tippe auf „Scannen“ und halte die Kamera auf den Barcode einer Packung.');
  return `${have.length ? `<div class="list">${have.map(pantryRow).join('')}</div>` : `<p class="muted" style="text-align:center;margin:20px 0">Nichts gefunden.</p>`}
  ${empty.length ? `<div class="section-title">Aufgebraucht (${empty.length})</div><div class="list">${empty.map(pantryEmptyRow).join('')}</div>` : ''}`;
}
function pantryRow(x) {
  const meta = [openText(x), x.brand, x.place, openText(x) ? '' : x.size, x.mhd ? 'MHD ' + mhdText(x.mhd) : ''].filter(Boolean).join(' · ');
  return `<div class="li p-row">
    <button class="grow p-open" data-act="pOpen" data-id="${x.id}">${pThumb(x)}<span class="p-txt"><span class="name">${h(x.name)}</span><span class="meta ${mhdSoon(x) ? 'overdue' : ''}">${h(meta)}</span></span></button>
    <span class="p-step"><button data-act="pq" data-id="${x.id}" data-v="-1" aria-label="${h(x.name)}: eins weniger">−</button><b>${+x.qty}</b><button data-act="pq" data-id="${x.id}" data-v="1" aria-label="${h(x.name)}: eins mehr">+</button></span>
  </div>`;
}
function pantryEmptyRow(x) {
  const listed = S.shopping.some((s) => !+s.done && sameThing(s.name, x.name));
  return `<div class="li p-row empty">
    <button class="grow p-open" data-act="pOpen" data-id="${x.id}">${pThumb(x)}<span class="p-txt"><span class="name">${h(x.name)}</span><span class="meta">${h([x.brand, x.place].filter(Boolean).join(' · '))}</span></span></button>
    ${listed ? '<span class="rtag" style="background:var(--primary-bg);color:var(--primary)">auf der Liste</span>' : `<button class="btn sm" data-act="pToShop" data-id="${x.id}">Auf die Liste</button>`}
    <button class="x" data-act="pDel" data-id="${x.id}" aria-label="${h(x.name)} aus dem Vorrat löschen">×</button>
  </div>`;
}

async function pantryQty(id, d) {
  const x = pantry().find((i) => +i.id === +id);
  if (!x) return;
  const q = Math.max(0, +x.qty + d);
  await save('pantry', { id: x.id, qty: q });
  if (q === 0) toast(`${x.name} ist aufgebraucht`);
}
async function pantryToShop(id) {
  const x = pantry().find((i) => +i.id === +id);
  if (!x) return;
  if (await save('shopping', { name: x.name, category: CATEGORIES.includes(x.category) ? x.category : 'Vorrat', amount: '' })) toast(`${x.name} steht auf der Einkaufsliste`);
}

/* Produkt anlegen oder bearbeiten */
function openPantryForm(item = null, draft = {}) {
  const edit = !!item;
  const d = { ...LOCAL_DEFAULTS.pantry, ...(item || {}), ...draft };
  const ex = !edit && d.ean ? pantry().find((x) => x.ean === d.ean) : null;
  const qty = edit ? +d.qty : (+draft.qty || 1);
  const badge = draft.found === true ? '<span class="p-badge ok">✓ Produkt erkannt</span>'
    : draft.found === false ? '<span class="p-badge">Unbekannter Barcode – bitte einmal eintragen, dann merkt sich die App das Produkt</span>'
      : draft.found === 'offline' ? '<span class="p-badge">Ohne Internet: bitte Name eintragen</span>' : '';
  if (sheet.open) closeSheetNow();
  sheet.classList.remove('scan-mode');
  openSheet(`<form novalidate class="p-form">
    <div class="grip"></div>
    <div class="sheet-head"><button type="button" data-close>Abbrechen</button><h2>${edit ? 'Im Vorrat' : 'Neu im Vorrat'}</h2><button type="submit" class="save">Speichern</button></div>
    ${badge}
    <div class="p-head">${pThumb(d, true)}<div class="stack" style="gap:8px;flex:1;min-width:0">
      <label class="field"><span>Name</span><input name="name" value="${h(d.name)}" required maxlength="120" placeholder="z. B. Haferflocken"></label>
      <div class="row"><label class="field"><span>Marke</span><input name="brand" value="${h(d.brand)}" maxlength="60"></label><label class="field" style="max-width:110px"><span>Größe</span><input name="size" value="${h(d.size)}" maxlength="30" placeholder="500 g"></label></div>
    </div></div>
    ${ex ? `<div class="card p-soon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg><span><b>Schon ${+ex.qty}× im Vorrat</b> (${h(ex.place)}${ex.mhd ? ', MHD ' + mhdText(ex.mhd) : ''}) – Speichern zählt dazu.</span></div>` : ''}
    <div class="row-between"><b>${edit ? 'Anzahl' : 'Anzahl hinzufügen'}</b><span class="p-step big"><button type="button" data-q="-1" aria-label="eins weniger">−</button><b id="pQty">${qty}</b><button type="button" data-q="1" aria-label="eins mehr">+</button></span></div>
    ${edit && qty > 0 ? `<label class="field"><span>Angebrochene Packung</span><select name="used">${opts({ 0: 'Keine, alle voll', 250: 'noch etwa drei Viertel', 500: 'noch etwa die Hälfte', 750: 'noch etwa ein Viertel', ...(+d.used && ![250, 500, 750].includes(+d.used) ? { [+d.used]: openText(d).replace('offen: ', '') } : {}) }, +d.used || 0)}</select></label>` : ''}
    <div class="field"><span>Lagerort</span><div class="rz-wrap" role="radiogroup" aria-label="Lagerort">${PLACES.map((p) => `<label class="rz-chip check-chip"><input type="radio" name="place" value="${h(p)}" ${(ex ? ex.place : d.place) === p ? 'checked' : ''}>${h(p)}</label>`).join('')}</div></div>
    <div class="row"><label class="field"><span>Haltbar bis (MHD)</span><input type="date" name="mhd" value="${h(d.mhd)}"></label>
      <label class="field"><span>Abteilung (Einkaufsliste)</span><select name="category">${listOpts(CATEGORIES, CATEGORIES.includes(d.category) ? d.category : 'Vorrat')}</select></label></div>
    <span class="hint" style="margin-top:-6px">MHD ist freiwillig – 3 Tage vorher erinnert dich die App.</span>
    <label class="field"><span>Barcode (EAN)</span><div class="row"><input name="ean" value="${h(d.ean)}" inputmode="numeric" pattern="[0-9]*" maxlength="14" placeholder="optional" style="flex:1"><button type="button" class="btn" id="pLookup">Nachschlagen</button></div></label>
    <input type="hidden" name="image" value="${h(d.image)}">
    <p class="error" id="formErr" hidden></p>
    ${edit ? `<div class="btns"><button type="button" class="btn" id="pShop">Auf die Einkaufsliste</button><button type="button" class="btn danger" id="pDelBtn">Löschen</button></div>` : ''}
    ${draft.fromScan ? '<button type="button" class="btn block" id="pBackScan">Zurück zum Scanner</button>' : ''}
  </form>`, async (fd) => {
    const name = String(fd.get('name') || '').trim();
    if (!name) { const e = $('#formErr'); e.textContent = 'Bitte einen Namen eingeben'; e.hidden = false; return false; }
    const n = +$('#pQty').textContent;
    const fields = { name, brand: fd.get('brand'), size: fd.get('size'), ean: String(fd.get('ean') || '').replace(/\D/g, ''), place: fd.get('place') || 'Vorrat', mhd: fd.get('mhd') || '', category: fd.get('category'), image: fd.get('image') || '' };
    const same = !edit && (fields.ean ? pantry().find((x) => x.ean === fields.ean) : pantry().find((x) => x.name.toLowerCase() === name.toLowerCase() && x.place === fields.place));
    let ok;
    if (edit) {
      const used = +(fd.get('used') ?? (item.used || 0)), changed = used !== (+item.used || 0);
      ok = await save('pantry', { id: item.id, ...fields, qty: n, ...(n === 0 ? { used: 0 } : changed ? { used } : {}) });
    }
    else if (same) {
      const mhd = [same.mhd, fields.mhd].filter(Boolean).sort()[0] || '';
      ok = await save('pantry', { id: same.id, ...fields, mhd, qty: Math.max(0, +same.qty) + n });
      if (ok) toast(`${name}: jetzt ${Math.max(0, +same.qty) + n}× im Vorrat`);
    } else {
      ok = await save('pantry', { ...fields, qty: n });
      if (ok) toast(`${name} ist im Vorrat`);
    }
    if (!ok) return false;
    if (draft.fromScan) { closeSheetNow(); openScanner(); return false; }
    return true;
  });
  const qEl = $('#pQty');
  $$('[data-q]', sheet).forEach((b) => b.addEventListener('click', () => { qEl.textContent = Math.max(edit ? 0 : 1, +qEl.textContent + +b.dataset.q); }));
  $('#pLookup').addEventListener('click', async () => {
    const code = $('[name=ean]', sheet).value.replace(/\D/g, '');
    if (code.length < 8) return toast('Bitte die Nummer unter dem Barcode eintippen (8 oder 13 Ziffern)');
    const r = await lookupEan(code);
    if (!r.product) return toast(r.offline ? 'Keine Verbindung zur Produktdatenbank' : 'Barcode nicht gefunden – bitte selbst eintragen');
    const p = r.product;
    $('[name=name]', sheet).value = p.name; $('[name=brand]', sheet).value = p.brand || ''; $('[name=size]', sheet).value = p.size || '';
    $('[name=image]', sheet).value = p.image || ''; $('[name=category]', sheet).value = CATEGORIES.includes(p.category) ? p.category : 'Vorrat';
    $('.p-head .p-thumb', sheet).outerHTML = pThumb(p, true);
    toast('Produkt gefunden');
  });
  $('#pShop')?.addEventListener('click', async () => { await pantryToShop(item.id); sheet.close(); });
  $('#pDelBtn')?.addEventListener('click', async () => { if (confirm(`${item.name} aus dem Vorrat löschen?`)) { await del('pantry', item.id); sheet.close(); } });
  $('#pBackScan')?.addEventListener('click', () => { closeSheetNow(); openScanner(); });
  if (!d.name) setTimeout(() => $('[name=name]', sheet)?.focus(), 60);
}

async function lookupEan(code) {
  try { return await api('ean&code=' + encodeURIComponent(code)); } catch (e) { return { product: null, offline: true }; }
}

/* EAN-8 / EAN-13 / UPC-A Prüfziffer – verhindert Fehllesungen */
function eanValid(c) {
  if (!/^\d+$/.test(c) || ![8, 12, 13, 14].includes(c.length)) return false;
  const d = c.split('').map(Number), check = d.pop();
  const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}
let DETECTOR = null;
function loadScript(src) {
  return new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => rej(new Error('Scanner konnte nicht geladen werden')); document.head.append(el); });
}
async function getDetector() {
  if (DETECTOR) return DETECTOR;
  const F = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
  if ('BarcodeDetector' in window) {
    try {
      const ok = await window.BarcodeDetector.getSupportedFormats();
      if (ok.includes('ean_13')) return (DETECTOR = new window.BarcodeDetector({ formats: F.filter((f) => ok.includes(f)) }));
    } catch (e) { /* eingebauter Scanner nicht nutzbar */ }
  }
  // iPhone & Co.: Scanner-Bibliothek von eurem eigenen Server
  if (!window.BarcodeDetectionAPI) await loadScript('lib/barcode-detector.js?v=1');
  const A = window.BarcodeDetectionAPI;
  const wasm = new URL('lib/zxing_reader.wasm', location.href).href;
  await A.prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasm : prefix + path) }, fireImmediately: true });
  return (DETECTOR = new A.BarcodeDetector({ formats: F }));
}

const SCAN = { stream: null, timer: 0, busy: false, lastCode: '', seenAt: 0, sess: 0 };
function stopScan() {
  clearTimeout(SCAN.timer); SCAN.timer = 0;
  if (SCAN.stream) { SCAN.stream.getTracks().forEach((t) => t.stop()); SCAN.stream = null; }
}
function openScanner() {
  UI.scanMode = UI.scanMode || 'in';
  if (sheet.open) closeSheetNow();
  sheet.classList.add('scan-mode');
  const sess = ++SCAN.sess;
  openSheet(`<div class="scan">
    <div class="scan-top"><button type="button" class="scan-round" data-close aria-label="Scanner schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><b>Barcode scannen</b><button type="button" class="scan-round" id="torchBtn" aria-pressed="false" aria-label="Taschenlampe" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8l-2 6v12a2 2 0 0 1-4 0V8z"/></svg></button></div>
    <div class="seg scan-seg" role="group" aria-label="Modus"><button type="button" data-mode="in" aria-pressed="${UI.scanMode === 'in'}">Einlagern</button><button type="button" data-mode="out" aria-pressed="${UI.scanMode === 'out'}">Verbrauchen</button></div>
    <p class="scan-hint" id="scanHint"></p>
    <div class="scan-view"><video id="scanVideo" playsinline muted autoplay></video><div class="scan-frame"><i></i></div></div>
    <p class="scan-msg" id="scanMsg" role="status">Kamera startet …</p>
    <div class="scan-last" id="scanLast" hidden></div>
    <button type="button" class="btn block scan-manual" id="scanManual">Ohne Barcode / Nummer eintippen</button>
  </div>`);
  // Das „close“-Ereignis kommt verspätet: ist das Blatt schon wieder offen, gehört es zu einem früheren Fenster
  const onClose = () => {
    if (sheet.open) return;
    sheet.removeEventListener('close', onClose);
    if (SCAN.sess === sess) stopScan();
    sheet.classList.remove('scan-mode');
  };
  sheet.addEventListener('close', onClose);
  const hint = () => { $('#scanHint').textContent = UI.scanMode === 'in' ? 'Jeder Scan legt 1 Packung in den Vorrat. Gleiche Packung nochmal? Kurz aus dem Bild nehmen und wieder hinhalten.' : 'Jeder Scan nimmt 1 Packung aus dem Vorrat – z. B. beim Kochen.'; };
  hint();
  $$('[data-mode]', sheet).forEach((b) => b.addEventListener('click', () => {
    UI.scanMode = b.dataset.mode;
    $$('[data-mode]', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    hint();
  }));
  $('#scanManual').addEventListener('click', () => { stopScan(); openPantryForm(null, { fromScan: true }); });
  startCamera(sess);
}
async function startCamera(sess) {
  const msg = (t) => { const m = $('#scanMsg'); if (m && SCAN.sess === sess) m.textContent = t; };
  if (!navigator.mediaDevices?.getUserMedia) return msg('Dieser Browser erlaubt keinen Kamera-Zugriff (nur über https://). Tippe unten auf „Nummer eintippen“.');
  let det;
  try {
    [SCAN.stream, det] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
      getDetector(),
    ]);
  } catch (e) {
    stopScan();
    return msg(e.name === 'NotAllowedError' ? 'Kein Zugriff auf die Kamera. Bitte in den Browser-Einstellungen für diese Seite die Kamera erlauben.' : e.name === 'NotFoundError' ? 'Keine Kamera gefunden.' : 'Kamera oder Scanner startet nicht: ' + e.message);
  }
  if (SCAN.sess !== sess || !sheet.open) return stopScan();
  const video = $('#scanVideo');
  video.srcObject = SCAN.stream;
  try { await video.play(); } catch (e) { /* startet beim nächsten Bild */ }
  msg('Barcode in den Rahmen halten');
  const track = SCAN.stream.getVideoTracks()[0];
  if (track?.getCapabilities?.().torch) {
    const tb = $('#torchBtn');
    tb.hidden = false;
    tb.addEventListener('click', async () => {
      const on = tb.getAttribute('aria-pressed') !== 'true';
      try { await track.applyConstraints({ advanced: [{ torch: on }] }); tb.setAttribute('aria-pressed', String(on)); } catch (e) { toast('Taschenlampe geht hier nicht'); }
    });
  }
  const tick = async () => {
    if (SCAN.sess !== sess || !SCAN.stream) return;
    if (!SCAN.busy && video.readyState >= 2) {
      try {
        const codes = await det.detect(video);
        const c = codes.map((x) => String(x.rawValue || '').trim()).find(eanValid);
        // Dieselbe Packung zählt erst wieder, wenn sie kurz aus dem Bild war
        const again = c && c === SCAN.lastCode && Date.now() - SCAN.seenAt < 1200;
        if (c) SCAN.seenAt = Date.now();
        if (c && !again) {
          SCAN.lastCode = c;
          SCAN.busy = true;
          try { await onScan(c, sess); } finally { SCAN.busy = false; SCAN.seenAt = Date.now(); }
        }
      } catch (e) { /* einzelnes Bild nicht lesbar */ }
    }
    if (SCAN.sess === sess && SCAN.stream) SCAN.timer = setTimeout(tick, 160);
  };
  tick();
}
function scanFeedback(ok = true) {
  try { navigator.vibrate?.(ok ? 60 : [40, 60, 40]); } catch (e) { /* */ }
  const f = $('.scan-frame');
  if (f) { f.classList.remove('hit', 'miss'); void f.offsetWidth; f.classList.add(ok ? 'hit' : 'miss'); }
}
function showLast(html) {
  const el = $('#scanLast');
  if (!el) return;
  el.innerHTML = html; el.hidden = false;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
async function onScan(code, sess) {
  const ex = pantry().find((x) => x.ean === code), u0 = +ex?.used || 0;
  if (UI.scanMode === 'out') {
    if (!ex || +ex.qty <= 0) { scanFeedback(false); showLast(`<span class="ico-miss">!</span><span class="grow"><b>${ex ? h(ex.name) + ' ist schon aufgebraucht' : 'Nicht im Vorrat'}</b><small>${ex ? '' : 'Barcode ' + code}</small></span>`); return; }
    const q = +ex.qty - 1;
    scanFeedback();
    await save('pantry', { id: ex.id, qty: q });
    showLast(`${pThumb(ex)}<span class="grow"><b>${h(ex.name)}</b><small>${q ? `Noch ${q}× im Vorrat` : 'Aufgebraucht'}</small></span>${q ? `<button type="button" class="link" data-undo="${ex.id}:${q + 1}:${u0}">Rückgängig</button>` : `<button type="button" class="link" data-toshop="${ex.id}">Auf die Liste</button>`}`);
    bindLast();
    return;
  }
  if (ex) {
    const q = Math.max(0, +ex.qty) + 1;
    scanFeedback();
    await save('pantry', { id: ex.id, qty: q });
    showLast(`${pThumb(ex)}<span class="grow"><b>${h(ex.name)}</b><small>Jetzt ${q}× im Vorrat</small></span><button type="button" class="link" data-undo="${ex.id}:${q - 1}:${u0}">Rückgängig</button>`);
    bindLast();
    return;
  }
  // Neues Produkt: nachschlagen und Formular zeigen
  scanFeedback();
  const m = $('#scanMsg'); if (m) m.textContent = 'Suche Produkt …';
  const r = await lookupEan(code);
  if (SCAN.sess !== sess || !sheet.open) return;
  stopScan();
  openPantryForm(null, { ...(r.product || {}), ean: code, fromScan: true, found: r.product ? true : r.offline ? 'offline' : false });
}
function bindLast() {
  const el = $('#scanLast');
  el.onclick = async (ev) => {
    const u = ev.target.closest('[data-undo]'), t = ev.target.closest('[data-toshop]');
    if (u) { const [id, q, used] = u.dataset.undo.split(':'); await save('pantry', { id: +id, qty: +q, used: +used }); el.hidden = true; toast('Rückgängig gemacht'); }
    if (t) { await pantryToShop(+t.dataset.toshop); el.hidden = true; }
  };
}

/* Warnung beim Eintragen auf die Einkaufsliste */
function shopWarnHtml(name, hits) {
  const mine = pantryMine();
  return `<div class="card p-warn" role="alert">
    <div class="p-warn-top"><span class="p-warn-ico" aria-hidden="true">📦</span><div><b>Hast du schon: ${hits.map((x) => `${+x.qty}× ${h(x.name)}`).join(', ')}</b>
    <div class="meta">${mine ? hits.map((x) => [x.place, x.mhd ? 'MHD ' + mhdText(x.mhd) : ''].filter(Boolean).join(' · ')).join(' / ') : 'Laut Vorrat von ' + h(uname(S.pantry_owner))}</div></div></div>
    <div class="btns"><button type="button" class="btn" data-warn="no">Nicht kaufen</button><button type="button" class="btn warn" data-warn="yes">Trotzdem hinzufügen</button></div>
  </div>`;
}

/* Ablaufende Lebensmittel melden (nur beim Besitzer des Vorrats) */
function pantryDueHits(from, to, at) {
  if (!S || !pantryMine()) return [];
  return pantry().filter((x) => +x.qty > 0 && x.mhd).map((x) => {
    const d = addDays(x.mhd, -3);
    return d >= from && d <= to ? [at(d, '09:00'), 'Vorrat', `${x.name} läuft ${relDay(x.mhd)} ab (${fmtShort(x.mhd)})`] : null;
  }).filter(Boolean);
}
function pantrySettingsCard() {
  if (!pantryMine()) return '';
  return `<div class="card stack" style="gap:10px"><b>Vorrat</b>
    <span class="hint">Den Vorrat siehst nur du. Auf Wunsch bekommt ${h(uname(other()))} trotzdem eine Warnung, wenn sie etwas auf die Einkaufsliste setzt, das schon da ist – sie sieht dabei nur Name und Anzahl dieses einen Artikels, nicht den ganzen Vorrat.</span>
    <label class="li" style="padding:0;border:0"><input type="checkbox" class="check" id="pShare" ${S.pantry_share ? 'checked' : ''}><span class="grow">${h(uname(other()))} vor Doppelkäufen warnen</span></label></div>`;
}

/* ---------- Familienbudget aus der Konto-CSV (nur für eine Person sichtbar) ----------
   Buchungen kommen getrennt vom übrigen Stand und werden nicht auf dem Gerät gespeichert. */
const BG = { data: null, month: '', loading: false, error: '', imp: null, plan: null, skip: new Set(), pick: null, sub: '' };
const budgetMine = () => pantryMine();
const eur = (c, d = 2) => (c / 100).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' €';
const eurR = (c) => eur(c, c % 100 ? 2 : 0);
const bdSub = () => location.hash.slice(1).split('/').slice(1).map(decodeURIComponent);
const monthName = (m) => fmt(m + '-01', { month: 'long', year: 'numeric' });
const shiftMonth = (m, n) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); };
const bdCatName = (id) => (id === 'in' ? 'Einnahmen' : id === 'x' ? 'Zählt nicht mit' : id === '' ? 'Ohne Kategorie' : BG.data.cats.find((c) => c.id === id)?.name || '?');
/* Ausgaben sind in den Buchungen negativ; Erstattungen verringern die Ausgabe einer Kategorie */
const bdSpent = (id) => -(+BG.data.sums[id] || 0);

async function loadBudget(month = BG.month) {
  if (BG.loading) return;
  BG.loading = true; BG.error = '';
  try { setBudget(await api('budget&month=' + encodeURIComponent(month || today().slice(0, 7)))); }
  catch (e) { BG.error = e.offline ? 'Das Budget braucht Internet.' : e.message; }
  BG.loading = false;
  if (S && route() === 'budget') render();
}
function setBudget(d) { BG.data = d; BG.month = d.month; }
async function budgetPost(action, body) {
  try { const d = await api(action, { month: BG.month, ...body }); setBudget(d); return d; } catch (e) { toast(e.message); return null; }
}

/* CSV lesen: Trennzeichen, Zeichensatz und Kopfzeile sind bei jeder Bank anders */
function decodeCsv(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}
function parseCsv(text, sep) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}
function csvDate(v) {
  let m = /^(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})\b/.exec(v || '');
  let y, mo, d;
  if (m) [d, mo, y] = [m[1], m[2], m[3].length === 2 ? '20' + m[3] : m[3]];
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''))) [y, mo, d] = [m[1], m[2], m[3]];
  else return '';
  return +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${y}-${pad(+mo)}-${pad(+d)}` : '';
}
/* „-1.234,56“, „1,234.56“, „12,50-“, „34,90 €“ → Cent */
function csvCents(v) {
  let t = String(v || '').replace(/[−–]/g, '-').replace(/[^\d.,+-]/g, '');
  if (!/\d/.test(t)) return null;
  const neg = t.includes('-');
  t = t.replace(/[+-]/g, '');
  const i = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  const dec = i >= 0 && t.length - i - 1 <= 2 ? t.slice(i + 1) : '';
  const int = (dec || i === t.length - 1 ? t.slice(0, i) : t).replace(/[.,]/g, '');
  const n = (+int || 0) * 100 + (dec ? +dec.padEnd(2, '0') : 0);
  return neg ? -n : n;
}
const CSV_FIELDS = [['date', 'Datum'], ['who', 'Empfänger'], ['payer', 'Zahler (bei Eingängen)'], ['text', 'Verwendungszweck'], ['amount', 'Betrag'], ['credit', 'Haben (falls getrennt)'], ['sign', 'Soll/Haben-Kennung'], ['kind', 'Buchungsart']];
function guessCols(head) {
  const H = head.map((x) => x.toLowerCase().replace(/\s+/g, ' ').trim());
  const find = (...res) => { for (const re of res) { const i = H.findIndex((x) => re.test(x) && !/iban|bic|konto|saldo|w(ä|ae)hrung|gl(ä|ae)ubiger|referenz$/.test(x)); if (i >= 0) return i; } return -1; };
  const m = {
    date: find(/^buchungs(tag|datum)/, /^(buchung|datum|booking date|date)$/, /datum|date/, /^valuta|^wertstellung/),
    who: find(/name zahlungsbeteiligter/, /empf(ä|ae)nger/, /beg(ü|ue)nstigt/, /auftraggeber|partner name|payee|counterparty|merchant|^name$/, /zahlungspflichtig/),
    payer: -1,
    text: find(/^verwendungszweck/, /verwendungszweck|payment reference|^zweck/, /buchungstext|beschreibung|description/),
    amount: find(/^betrag/, /^umsatz($| in| \()/, /^amount/, /^soll/),
    credit: -1, kind: find(/^buchungstext|^umsatztyp|^umsatzart|^buchungsart|^vorgang/), sign: find(/^(soll\/haben|s\/h|soll-haben)/),
  };
  const payer = find(/^zahlungspflichtig/);
  if (payer >= 0 && payer !== m.who) m.payer = payer;
  if (m.amount >= 0 && /^soll/.test(H[m.amount]) && m.amount !== m.sign) m.credit = find(/^haben/);
  if (m.amount === m.sign) m.amount = -1;
  return m;
}
function readCsv(name, text) {
  text = text.replace(/^\uFEFF/, '');
  let best = null;
  for (const sep of [';', ',', '\t']) {
    const rows = parseCsv(text, sep);
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      if (rows[i].length < 3) continue;
      const g = guessCols(rows[i]);
      const score = (g.date >= 0) * 2 + (g.amount >= 0) * 2 + (g.who >= 0) + (g.text >= 0);
      // Erst die Zeile darunter zeigt, ob das wirklich die Kopfzeile ist
      const data = score >= 2 && rows.slice(i + 1, i + 6).some((r) => r.some(csvDate));
      if (data && (!best || score > best.score)) best = { score, i, rows, map: g };
    }
  }
  if (!best) return null;
  const head = best.rows[best.i];
  const sig = head.join('|').toLowerCase().split('').reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36) + '-' + head.length;
  const known = BG.data?.maps?.[sig];
  return { name, head, body: best.rows.slice(best.i + 1), sig, map: known ? { ...best.map, ...known } : best.map };
}
const stripIban = (t) => t.replace(/\bDE\d{2}(?: ?\d{4}){4} ?\d{2}\b/gi, '').replace(/\b[A-Z]{2}\d{2}(?=[A-Z0-9]*\d{6})[A-Z0-9]{11,30}\b/g, '').replace(/\s+/g, ' ').trim();
function csvRows(imp) {
  const m = imp.map, at = (r, i) => (i >= 0 ? r[i] || '' : '');
  const state = imp.head.map((x, i) => (/^(status|info)$/i.test(x) ? i : -1)).filter((i) => i >= 0);
  const out = [];
  for (const r of imp.body) {
    const d = csvDate(at(r, m.date));
    let a = csvCents(at(r, m.amount));
    if (m.credit >= 0) { const c = csvCents(at(r, m.credit)); a = c ? Math.abs(c) : a === null ? null : -Math.abs(a); }
    if (m.sign >= 0 && a !== null) a = /^s|^d/i.test(at(r, m.sign)) ? -Math.abs(a) : Math.abs(a);
    // Vorgemerkte Umsätze kommen später endgültig – sonst wären sie doppelt
    if (!d || !a || state.some((i) => /vorgemerkt|pending|offen/i.test(r[i] || ''))) continue;
    let t = at(r, m.text), w = a > 0 && m.payer >= 0 ? at(r, m.payer) : at(r, m.who);
    if (!w) w = /(?:Auftraggeber|Empfänger|Zahlungspflichtiger)\s*:\s*(.+?)(?=\s+(?:Buchungstext|Kto|Ref|IBAN|BLZ)|$)/i.exec(t)?.[1] || '';
    out.push({ d, w: stripIban(w).slice(0, 120), t: stripIban(t).slice(0, 300), a, b: at(r, m.kind ?? -1).slice(0, 60) });
  }
  return out;
}
async function pickCsv(file) {
  if (!file) return;
  if (file.size > 15e6) return toast('Die Datei ist zu groß');
  if (!BG.data) await loadBudget();
  let imp = null;
  try { imp = readCsv(file.name, decodeCsv(await file.arrayBuffer())); } catch (e) { /* unten gemeldet */ }
  BG.imp = imp || { name: file.name, bad: true };
  if (imp) await previewCsv();
  if (location.hash === '#budget/import') render(); else location.hash = '#budget/import';
}
async function previewCsv() {
  const imp = BG.imp;
  imp.rows = imp.map.date >= 0 && imp.map.amount >= 0 ? csvRows(imp) : [];
  imp.count = null; imp.err = '';
  if (!imp.rows.length) { imp.edit = true; return; }
  try { imp.count = await api('budget_import', { rows: imp.rows, dry: true }); } catch (e) { imp.err = e.message; }
}

const bdBack = (title, right = '', to = '#budget') => `<div class="bd-top"><a href="${to}" class="link">‹ Zurück</a><h1>${title}</h1><span>${right}</span></div>`;
const bdPick = (label, cls) => `<label class="${cls}"><input type="file" data-bdfile accept=".csv,.txt,text/csv,text/plain,text/comma-separated-values,application/csv,application/vnd.ms-excel">${label}</label>`;
function viewBudget() {
  if (!BG.data) {
    if (!BG.loading && !BG.error) setTimeout(() => loadBudget());
    return bdBack('Budget', '', '#start') + (BG.error ? `<div class="card stack" style="gap:12px"><b>${h(BG.error)}</b><button class="btn" data-act="bd" data-v="retry">Nochmal versuchen</button></div>` : '<div class="card rz-busy"><span class="spinner" aria-hidden="true"></span><b>Budget wird geladen …</b></div>');
  }
  const [sub, arg] = bdSub();
  if (sub === 'import') return budgetImportView();
  if (sub === 'plan') return budgetPlanView();
  if (sub === 'files') return budgetFilesView();
  if (sub === 'cat') return budgetCatView(arg || '');
  if (sub === 'sort') return budgetSortView(null);
  if (sub === 'tx') return budgetSortView(arg);
  return budgetHome();
}
function budgetHome() {
  const D = BG.data, now = today(), cur = D.month === now.slice(0, 7);
  const [y, m] = D.month.split('-').map(Number);
  const days = cur ? daysInMonth(y, m - 1) - +now.slice(8) + 1 : 0;
  const limit = D.cats.reduce((n, c) => n + c.limit, 0);
  const spent = D.cats.reduce((n, c) => n + bdSpent(c.id), 0) + bdSpent('');
  const left = limit - spent;
  const over = (c) => c.limit > 0 && bdSpent(c.id) > c.limit, full = (c) => c.limit > 0 && bdSpent(c.id) === c.limit;
  const cats = [...D.cats].map((c, i) => [c, i]).sort(([a, i], [b, j]) => over(b) - over(a) || full(a) - full(b) || i - j).map(([c]) => c);
  const link = (id, label, val) => `<a class="bd-line" href="#budget/cat/${id}"><span>${label}</span><b>${val} ›</b></a>`;
  return `<div class="head"><div><a href="#start" class="link">‹ Start</a><h1>Budget</h1><div class="sub">${LOCK_SVG} nur für dich sichtbar</div></div><a href="#budget/plan" class="btn">Budgets planen</a></div>
  <div class="card bd-sum">
    <div class="bd-month"><button data-act="bd" data-v="month" data-id="-1" aria-label="Vorheriger Monat">‹</button><b>${monthName(D.month)}</b><button data-act="bd" data-v="month" data-id="1" aria-label="Nächster Monat" ${cur ? 'disabled' : ''}>›</button></div>
    ${limit ? `<div class="bd-left"><b class="${left < 0 ? 'overdue' : ''}">${eur(Math.abs(left))}</b><span>${left < 0 ? 'über dem Budget' : 'übrig'}</span></div>
    <div class="bd-bar big"><i class="${left < 0 ? 'over' : ''}" style="width:${Math.max(0, Math.min(100, spent / limit * 100))}%"></i></div>
    <div class="bd-row meta"><span>${eur(spent)} ausgegeben</span><span>von ${eurR(limit)}</span></div>`
    : `<div class="bd-left"><b>${eur(spent)}</b><span>ausgegeben</span></div><a href="#budget/plan" class="hint bd-hint">Lege pro Kategorie einen Monatsbetrag fest, dann siehst du hier, was übrig ist. ›</a>`}
    <div class="bd-row bd-foot"><span>Einnahmen <b>${eurR(+D.sums.in || 0)}</b></span>${cur && limit ? `<span>${days === 1 ? 'letzter Tag' : `noch ${days} Tage`}${left > 0 ? ` · pro Tag <b>${eur(Math.floor(left / days / 100) * 100, 0)}</b>` : ''}</span>` : ''}</div>
  </div>
  ${D.openCount ? `<a href="#budget/sort" class="card p-soon bd-open"><span><b>${D.openCount} ${D.openCount === 1 ? 'Buchung' : 'Buchungen'}</b> unregelmäßig, wohin damit?</span><b>Zuordnen ›</b></a>` : ''}
  ${D.range[0] ? '' : emptyState('basket', 'Noch keine Buchungen', 'Lade im Online-Banking die Umsätze des Gemeinschaftskontos als CSV herunter und lies sie hier ein.')}
  <div class="card bd-cats">${cats.map((c) => {
    const x = bdSpent(c.id), o = over(c);
    const note = o ? `▲ ${eur(x - c.limit)} über Budget` : full(c) ? `${eurR(x)} · aufgebraucht` : c.limit ? `noch ${eur(c.limit - x)} von ${eurR(c.limit)}` : x ? `${eur(x)} · kein Budget` : 'kein Budget';
    return `<a href="#budget/cat/${c.id}" class="bd-cat"><span class="bd-row"><b>${h(c.name)}</b><span class="${o ? 'overdue' : 'meta'}">${note}</span></span><span class="bd-bar"><i class="${o ? 'over' : ''}" style="width:${c.limit ? Math.max(0, Math.min(100, x / c.limit * 100)) : 0}%"></i></span></a>`;
  }).join('')}</div>
  ${D.range[0] ? `<div class="card bd-cats">${link('in', 'Einnahmen', eur(+D.sums.in || 0))}${D.sums.x !== undefined ? link('x', 'Zählt nicht mit (Umbuchungen)', eur(+D.sums.x)) : ''}</div><a class="card bd-line bd-files" href="#budget/files"><span>Eingelesene CSV-Dateien</span><b>${D.files.length} ›</b></a>` : ''}
  ${bdPick('CSV vom Gemeinschaftskonto einlesen', 'scan-cta bd-cta')}`;
}
function budgetImportView() {
  const I = BG.imp;
  if (!I) return bdBack('CSV einlesen') + `<div class="card stack" style="gap:12px"><b>Wähle die CSV-Datei aus deinem Online-Banking</b>${bdPick('Datei auswählen', 'btn primary block')}</div>`;
  const fileCard = (sub) => `<div class="card bd-file"><span class="bd-csv" aria-hidden="true">CSV</span><span class="p-txt" style="flex:1"><b>${h(I.name)}</b><span class="meta">${sub}</span></span>${bdPick('Ändern', 'link')}</div>`;
  if (I.bad) return bdBack('CSV einlesen') + fileCard('nicht lesbar') + '<div class="card"><b>In dieser Datei habe ich keine Buchungen gefunden.</b><p class="hint" style="margin:6px 0 0">Bitte im Online-Banking den Export „CSV“ wählen (nicht PDF, MT940 oder Excel).</p></div>';
  const ds = I.rows.map((r) => r.d).sort(), f = (d) => fmt(d, { day: 'numeric', month: 'numeric', year: 'numeric' });
  const C = I.count, line = (a, b) => `<div class="bd-line"><span>${a}</span><b>${b}</b></div>`;
  const cols = I.edit
    ? CSV_FIELDS.map(([k, l]) => `<label class="bd-line"><span>${l}</span><select data-bdcol="${k}"><option value="-1">–</option>${I.head.map((x, i) => `<option value="${i}" ${I.map[k] === i ? 'selected' : ''}>${h(x || `Spalte ${i + 1}`)}</option>`).join('')}</select></label>`).join('')
    : CSV_FIELDS.filter(([k]) => I.map[k] >= 0).map(([k, l]) => line(l, h(I.head[I.map[k]]))).join('') + '<button class="link" data-act="bd" data-v="editcols">Spalten anders zuordnen</button>';
  const ex = I.rows[0];
  return `${bdBack('CSV einlesen')}
  ${fileCard(ds.length ? `${ds.length} Buchungen · ${f(ds[0])} bis ${f(ds[ds.length - 1])}` : 'Bitte Spalten zuordnen')}
  <div class="card bd-cats"><b>${ds.length ? 'Spalten erkannt' : 'Welche Spalte ist was?'}</b>${cols}
    ${ex ? `<p class="hint">Beispiel: ${f(ex.d)} · ${h(ex.w || ex.t.slice(0, 40))} · <b>${eur(ex.a)}</b></p>` : '<p class="hint">Datum und Betrag werden gebraucht.</p>'}</div>
  ${I.err ? `<div class="card"><b class="overdue">${h(I.err)}</b></div>` : ''}
  ${C ? `<div class="card bd-cats">${line('Neu', C.new)}${line('Schon eingelesen, wird übersprungen', C.dup)}${line('Automatisch zugeordnet', C.auto)}${line('Unregelmäßig, kurze Rückfrage', C.open)}</div>` : ''}
  <p class="hint bd-lock">${LOCK_SVG}<span>Die Buchungen bleiben auf eurem eigenen Server und gehen nicht an die KI. Kontonummern werden vorher entfernt.</span></p>
  ${C ? `<button class="btn primary block bd-go" data-act="bd" data-v="import" ${C.new && !BG.busy ? '' : 'disabled'}>${C.new ? `${C.new} ${C.new === 1 ? 'Buchung' : 'Buchungen'} übernehmen` : 'Nichts Neues in dieser Datei'}</button>` : ''}`;
}
function budgetSortView(id) {
  const D = BG.data;
  const queue = D.open.filter((t) => !BG.skip.has(t.id));
  const t = id ? [...D.tx, ...D.open].find((x) => x.id === id) : queue[0];
  const back = id ? `#budget/cat/${t?.c ?? ''}` : '#budget';
  if (!t) return bdBack('Zuordnen') + `<div class="card bd-done"><h2>${D.openCount ? 'Rest für später' : 'Alles zugeordnet'}</h2><p class="muted">${D.openCount ? `${D.openCount} ${D.openCount === 1 ? 'Buchung bleibt' : 'Buchungen bleiben'} ohne Kategorie.` : 'Dein Budget ist auf dem neuesten Stand.'}</p><a href="#budget" class="btn primary block">Zur Übersicht</a></div>`;
  if (BG.pick?.id !== t.id) BG.pick = { id: t.id, cat: t.c, remember: !/^paypal/i.test(t.w) && (!id || t.c === '' || t.c === 'sonst') };
  const P = BG.pick;
  const opts2 = [...D.cats.map((c) => [c.id, c.name]), ...(t.a > 0 ? [['in', 'Einnahme']] : []), ['x', 'Zählt nicht mit']];
  return `${bdBack(id ? 'Buchung' : 'Zuordnen', id ? '' : `noch ${D.openCount - BG.skip.size}`, back)}
  <div class="card bd-tx"><span class="muted">${fmtLong(t.d)}</span><b class="w">${h(t.w)}</b>${t.t && t.t !== t.w ? `<span class="muted t">${h(t.t)}</span>` : ''}<b class="a">${eur(t.a)}</b></div>
  ${id ? '' : `<p class="hint">Diese ${t.a > 0 ? 'Einnahme' : 'Ausgabe'} kommt nicht regelmäßig vor und ist der App unbekannt.</p>`}
  <b class="bd-q">Wohin gehört das?</b>
  <div class="bd-grid">${opts2.map(([k, n]) => `<button class="rz-chip ${P.cat === k ? 'on' : ''}" aria-pressed="${P.cat === k}" data-act="bd" data-v="pick" data-id="${k}">${h(n)}</button>`).join('')}</div>
  <p class="hint">„Zählt nicht mit“ ist für Umbuchungen zwischen euren eigenen Konten.</p>
  <label class="card bd-rem"><input type="checkbox" class="check" data-bdrem ${P.remember ? 'checked' : ''}><span class="p-txt"><b>Für „${h(t.w)}“ merken</b><span class="meta">${id ? 'Gilt auch für die anderen Buchungen mit diesem Namen' : 'Künftig automatisch. Ohne Haken fragt die App jedes Mal.'}</span></span></label>
  <div class="btns">${id ? '' : '<button class="btn" data-act="bd" data-v="later">Später</button>'}<button class="btn primary" style="flex:2" data-act="bd" data-v="assign" ${P.cat && !BG.busy ? '' : 'disabled'}>${id ? 'Speichern' : 'Weiter'}</button></div>`;
}
function budgetCatView(id) {
  const D = BG.data, list = D.tx.filter((t) => t.c === id);
  const c = D.cats.find((x) => x.id === id);
  const x = bdSpent(id);
  return `${bdBack(h(bdCatName(id)))}
  <p class="muted" style="text-align:center;margin:0 0 12px">${monthName(D.month)} · ${id === 'in' || id === 'x' ? eur(-x) : `${eur(x)}${c?.limit ? ` von ${eurR(c.limit)}` : ''}`}</p>
  ${list.length ? `<div class="list">${list.map((t) => `<a class="li bd-item" href="#budget/tx/${t.id}"><span class="p-txt" style="flex:1"><span class="name">${h(t.w)}</span><span class="meta">${fmtShort(t.d)}${t.t && t.t !== t.w ? ' · ' + h(t.t) : ''}</span></span><b>${eur(t.a)}</b></a>`).join('')}</div><p class="hint" style="text-align:center">Tippe auf eine Buchung, um sie anders zuzuordnen.</p>` : '<div class="card muted" style="text-align:center">Keine Buchungen in diesem Monat.</div>'}`;
}
function budgetFilesView() {
  const D = BG.data, f = (d) => fmt(d, { day: 'numeric', month: 'numeric', year: 'numeric' });
  return `${bdBack('CSV-Dateien')}
  ${D.files.length ? `<div class="list">${D.files.map((x) => `<div class="li bd-item"><span class="bd-csv" aria-hidden="true">CSV</span><span class="p-txt" style="flex:1"><span class="name">${h(x.name)}</span><span class="meta">${x.n} ${+x.n === 1 ? 'Buchung' : 'Buchungen'}${x.d1 ? ` · ${f(x.d1)} bis ${f(x.d2)}` : ''}</span></span><button class="btn danger" data-act="bd" data-v="delfile" data-id="${x.id}" aria-label="${h(x.name)} löschen">Löschen</button></div>`).join('')}</div>
  <p class="hint">Beim Löschen verschwinden die Buchungen aus dieser Datei. Was auch in einer anderen Datei steht, bleibt. Gemerkte Händler und Budgets bleiben ebenfalls.</p>` : '<div class="card muted" style="text-align:center">Keine CSV-Datei eingelesen.</div>'}
  ${bdPick('Neue CSV einlesen', 'btn primary block')}`;
}
const bdAvg = (id) => Math.max(0, -(+BG.data.avg[id] || 0));
function budgetPlanView() {
  const D = BG.data;
  if (!BG.plan) BG.plan = { income: D.income || Math.round((+D.avg.in || 0) / 100) * 100, cats: D.cats.map((c) => ({ ...c })) };
  const P = BG.plan, has = !!D.range[0], span = D.avgMonths === 1 ? 'Letzter Monat' : `Ø ${D.avgMonths} Monate`;
  const val = (c) => (c % 100 ? (c / 100).toFixed(2).replace('.', ',') : String(c / 100));
  return `${bdBack('Budgets planen')}
  <div class="card bd-cats"><label class="bd-line"><span>Einnahmen im Monat${has ? `<small class="meta">${span}: ${eur(+D.avg.in || 0, 0)}</small>` : ''}</span><span class="bd-euro"><input data-bdinc inputmode="decimal" value="${val(P.income)}" aria-label="Einnahmen im Monat in Euro">€</span></label>
    <div id="bdFree">${budgetFree()}</div></div>
  ${has ? '<button class="btn block" data-act="bd" data-v="suggest" style="margin-bottom:12px">Bisherige Ausgaben als Vorschlag übernehmen</button>' : ''}
  <div class="card bd-cats">${P.cats.map((c, i) => `<div class="bd-line bd-plan"><span class="p-txt" style="flex:1"><input class="bd-name" data-bdname="${i}" value="${h(c.name)}" maxlength="40" placeholder="Name" aria-label="Name der Kategorie">${has && c.id ? `<span class="meta">${span}: ${eur(bdAvg(c.id), 0)}</span>` : ''}</span>
    <span class="p-step"><button data-act="bd" data-v="step" data-id="${i}:-1" aria-label="${h(c.name)}: 10 € weniger">−</button><input data-bdlimit="${i}" inputmode="decimal" value="${val(c.limit)}" aria-label="${h(c.name)}: Budget in Euro"><button data-act="bd" data-v="step" data-id="${i}:1" aria-label="${h(c.name)}: 10 € mehr">+</button></span>
    <button class="x" data-act="bd" data-v="delcat" data-id="${i}" aria-label="${h(c.name)} löschen">×</button></div>`).join('')}
    <button class="link" data-act="bd" data-v="addcat">+ Kategorie anlegen</button></div>
  <button class="btn primary block bd-go" data-act="bd" data-v="saveplan">Speichern</button>
  ${has ? '<button class="btn danger block" data-act="bd" data-v="clear" style="margin-top:12px">Alle eingelesenen Buchungen löschen</button>' : ''}`;
}
function budgetFree() {
  const sum = BG.plan.cats.reduce((n, c) => n + c.limit, 0), free = BG.plan.income - sum;
  return `<div class="bd-line"><span>Verplant</span><b>${eurR(sum)}</b></div><div class="bd-line"><b>${free < 0 ? 'Zu viel verplant' : 'Noch frei'}</b><b style="color:${free < 0 ? 'var(--red)' : 'var(--primary)'}">${eurR(Math.abs(free))}</b></div>`;
}
async function budgetAction(v, id) {
  if (v === 'retry') { BG.error = ''; return render(); }
  if (v === 'month') return loadBudget(shiftMonth(BG.month, +id));
  if (v === 'editcols') { BG.imp.edit = true; return render(); }
  if (v === 'pick') { BG.pick.cat = id; return render(); }
  if (v === 'later') { BG.skip.add(BG.pick.id); return render(); }
  if (v === 'step') { const [i, d] = id.split(':').map(Number); const c = BG.plan.cats[i]; c.limit = Math.max(0, c.limit + d * 1000); return render(); }
  if (v === 'addcat') { BG.plan.cats.push({ id: '', name: '', limit: 0 }); render(); return $$('.bd-name').pop()?.focus(); }
  if (v === 'delcat') {
    const c = BG.plan.cats[+id];
    if (c.id && !confirm(`„${c.name}“ löschen? Die Buchungen darin müssen neu zugeordnet werden. Gelöscht wird erst beim Speichern.`)) return;
    BG.plan.cats.splice(+id, 1); return render();
  }
  if (v === 'suggest') { BG.plan.cats.forEach((c) => { if (c.id && bdAvg(c.id)) c.limit = Math.ceil(bdAvg(c.id) / 1000) * 1000; }); if (+BG.data.avg.in) BG.plan.income = Math.round(BG.data.avg.in / 100) * 100; return render(); }
  if (BG.busy) return;
  BG.busy = true;
  try {
    if (v === 'saveplan') { if (await budgetPost('budget_plan', { cats: BG.plan.cats, income: BG.plan.income })) { BG.plan = null; toast('Budgets gespeichert'); location.hash = '#budget'; } }
    if (v === 'clear' && confirm('Wirklich alle eingelesenen Buchungen löschen? Kategorien und Budgets bleiben.')) { if (await budgetPost('budget_clear', {})) { BG.plan = null; toast('Alle Buchungen gelöscht'); location.hash = '#budget'; } }
    if (v === 'delfile') {
      const F = BG.data.files.find((x) => x.id === id), own = +F.own, n = (k) => `${k} ${k === 1 ? 'Buchung' : 'Buchungen'}`;
      if (confirm(`„${F.name}“ löschen?\n\n${own ? `${n(own)} ${own === 1 ? 'wird' : 'werden'} gelöscht.` : 'Es wird keine Buchung gelöscht.'}${F.n - own ? ` ${n(F.n - own)} ${F.n - own === 1 ? 'bleibt' : 'bleiben'}, weil sie auch in einer anderen Datei ${F.n - own === 1 ? 'steht' : 'stehen'}.` : ''}`)) {
        const d = await budgetPost('budget_file_delete', { id });
        if (d) { BG.plan = null; BG.skip.clear(); toast(`Datei gelöscht, ${n(d.gone)} entfernt`); }
      }
    }
    if (v === 'import') {
      const I = BG.imp, d = await budgetPost('budget_import', { name: I.name, rows: I.rows, sig: I.sig, map: I.map });
      if (d) { BG.imp = null; BG.skip.clear(); toast(`${d.result.new} Buchungen übernommen, ${d.result.auto} automatisch zugeordnet`); location.hash = d.openCount ? '#budget/sort' : '#budget'; }
    }
    if (v === 'assign') {
      const P = BG.pick, single = bdSub()[0] === 'tx';
      const d = await budgetPost('budget_assign', P);
      if (d) {
        BG.pick = null;
        if (d.more) toast(`${d.more} weitere ${d.more === 1 ? 'Buchung' : 'Buchungen'} gleich mit zugeordnet`);
        if (single) location.hash = '#budget/cat/' + P.cat;
      }
    }
  } finally { BG.busy = false; }
  if (route() === 'budget') render();
}
function bindBudget() {
  const sub = location.hash;
  if (BG.sub !== sub) { BG.sub = sub; window.scrollTo(0, 0); if (bdSub()[0] !== 'plan' && BG.plan) BG.plan = null; }
  const free = () => { $('#bdFree').innerHTML = budgetFree(); };
  const cents = (el) => Math.max(0, csvCents(el.value) || 0);
  $('[data-bdinc]')?.addEventListener('input', (e) => { BG.plan.income = cents(e.target); free(); });
  $$('[data-bdlimit]').forEach((el) => el.addEventListener('input', () => { BG.plan.cats[+el.dataset.bdlimit].limit = cents(el); free(); }));
  $$('[data-bdname]').forEach((el) => el.addEventListener('input', () => { BG.plan.cats[+el.dataset.bdname].name = el.value; }));
}
async function budgetInput(el) {
  if (el.dataset.bdfile !== undefined) { const f = el.files[0]; await pickCsv(f); return; }
  if (el.dataset.bdrem !== undefined) BG.pick.remember = el.checked;
  if (el.dataset.bdcol) { BG.imp.map[el.dataset.bdcol] = +el.value; await previewCsv(); BG.imp.edit = true; render(); }
}
const budgetCard = () => (budgetMine() ? `<a href="#budget" class="card bd-start"><span class="bubble"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><path d="M17 14.5h.01"/></svg></span><span class="p-txt" style="flex:1"><b>Familienbudget</b><span class="meta">${LOCK_SVG} nur für dich sichtbar</span></span><b aria-hidden="true">›</b></a>` : '');

/* ---------- Aufgaben per Ziehen auf den Tag verteilen ----------
   Erst „einplanen“ speichert. Zeiten in Minuten seit Mitternacht. */
const PL_PX = 44, PL_SLOT = 30;
let PL = null;
const plMin = (t) => { const m = toMin(t); return m === 1439 ? 1440 : m; };
const plTask = (id) => PL?.fresh.get(+id) || S.tasks.find((t) => +t.id === +id);
const plDur = (m) => (m < 60 ? `${m} Min.` : `${String(m / 60).replace('.', ',')} Std.`);
function openPlan() {
  const date = UI.calDate;
  const mine = (b) => b.from_task && !b.done && b.date === date && (b.repeat || 'none') === 'none' && +b.id > 0 && linkedTask(b) && linkedTask(b).status !== 'erledigt';
  const items = (S.blocks || []).filter(mine).map((b) => ({ task: +b.task_id, block: +b.id, own: true, owner: +b.owner, s: plMin(b.start_time), e: plMin(b.end_time) }));
  PL = { date, items, own: items.map((x) => ({ ...x })), sel: 0, tab: 0, view: '', area: '', fresh: new Map() };
  if (!plTray().length) PL.tab = 1;
  openSheet('<div class="plan"></div>');
  sheet.guard = () => !plChanges() || confirm('Nicht gespeicherte Verteilung verwerfen?');
  const box = $('.plan', sheet);
  box.addEventListener('pointerdown', plDown);
  box.addEventListener('click', plClick);
  box.addEventListener('change', (ev) => { if (ev.target.id === 'plStart' && ev.target.value) plSet((x) => { const len = x.e - x.s; return plPut(x, x.owner, Math.round(toMin(ev.target.value) / PL_SLOT) * PL_SLOT, len); }); });
  plShow();
}
/* Grundgerüst des Tagesplans; auch nach der Liste „Vorschläge“ */
function plShow() {
  const cols = [me(), other()], { date, items } = PL;
  PL.view = '';
  $('.plan', sheet).innerHTML = `
    <div class="sheet-head"><div><h2>Aufgaben verteilen</h2><span class="meta">${fmtLong(date)}</span></div><button type="button" data-pa="close" id="plX" class="pl-x" aria-label="Schließen">×</button></div>
    <div class="pl-tray" id="plTray"></div>
    <div class="pl-heads">${cols.map((id) => `<span>${avatar(id)}<b>${h(ownerLabel(id))}</b><small id="plSum${id}"></small></span>`).join('')}</div>
    <div id="plAll"></div>
    <div class="pl-scroll" id="plScroll"><div class="pl-grid" id="plGrid"></div></div>
    <div id="plFoot"></div>`;
  plRender();
  const first = Math.min(...items.map((x) => x.s), date === today() ? new Date().getHours() * 60 : 480);
  $('#plScroll').scrollTop = Math.max(0, first / 60 * PL_PX - 20);
}
/* ---------- Haushaltsvorschläge: Erst beim Einplanen wird daraus eine Aufgabe ---------- */
const CHORE_AREAS = ['Küche', 'Bad', 'Wäsche', 'Böden', 'Wohnräume', 'Draußen', 'Sonstiges'];
const CHORE_EVERY = { 1: 'täglich', 2: 'alle 2 Tage', 3: 'etwa 2× pro Woche', 7: 'wöchentlich', 14: 'alle 2 Wochen', 30: 'monatlich', 60: 'alle 2 Monate', 90: 'alle 3 Monate', 180: 'halbjährlich', 365: 'jährlich' };
const choreEvery = (n) => CHORE_EVERY[n] || `alle ${n} Tage`;
const agoText = (n) => (n <= 0 ? 'heute' : n === 1 ? 'gestern' : n < 21 ? `vor ${n} Tagen` : n < 60 ? `vor ${Math.round(n / 7)} Wochen` : `vor ${Math.round(n / 30)} Monaten`);
/* Fällig am geplanten Tag? Ohne „zuletzt“ ist nur der übliche Abstand bekannt */
const choreRatio = (c) => (c.last ? diffDays(c.last, PL.date) / c.every : 0);
const choreDue = (c) => choreRatio(c) >= 1;
const choreSub = (c) => (c.last ? 'zuletzt ' + agoText(diffDays(c.last, today())) : choreEvery(+c.every));
const sameTitle = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const choreTasks = (c) => S.tasks.filter((t) => t.status !== 'erledigt' && (t.chore ? t.chore === c.key : sameTitle(t.title, c.title)));
const choreItem = (c) => PL.items.find((x) => { const t = plTask(x.task); return t && (t.chore ? t.chore === c.key : sameTitle(t.title, c.title)); });
const choreSort = (a, b) => choreDue(b) - choreDue(a) || (choreDue(a) ? choreRatio(b) - choreRatio(a) : a.every - b.every);
/* Vorläufige Nummer für den Tagesplan, bis der Server die Aufgabe anlegt */
function choreId(c) {
  for (const [id, t] of PL.fresh) if (t.chore === c.key) return id;
  const id = -(PL.fresh.size + 1);
  PL.fresh.set(id, { id, chore: c.key, title: c.title, mins: +c.mins, assigned_to: me(), status: 'offen' });
  return id;
}
function plIdeas() {
  const month = +PL.date.slice(5, 7);
  return (S.chores || []).filter((c) => !+c.hidden && (!c.last || choreDue(c)) && (!c.months?.length || c.months.includes(month)) && !choreItem(c) && !choreTasks(c).length)
    .sort(choreSort).slice(0, 12);
}
function plAll() {
  PL.view = 'all';
  const all = (S.chores || []).filter((c) => !+c.hidden), off = (S.chores || []).filter((c) => +c.hidden);
  const keep = $('#plList')?.scrollTop || 0, keepX = $('.pl-areas', sheet)?.scrollLeft || 0;
  const row = (c) => {
    const it = choreItem(c), open = choreTasks(c)[0], b = open && (S.blocks || []).find((x) => +x.task_id === +open.id && !x.done);
    const note = it ? `eingeplant ${minLabel(it.s)}` : b ? `schon geplant: ${relDay(b.date)}` : open ? 'steht in euren Aufgaben' : choreSub(c);
    const fix = !it && b && b.date === PL.date;
    return `<div class="pl-row"><span class="pl-ico" aria-hidden="true">${h(c.icon)}</span><button type="button" class="pl-name" data-pa="edit" data-k="${h(c.key)}" aria-label="${h(c.title)} anpassen"><b>${h(c.title)}</b><small class="${!it && !open && choreDue(c) ? 'due' : ''}">${note} · ${plDur(+c.mins)}</small></button>
      ${fix ? '' : `<button type="button" class="pl-plus ${it ? 'on' : ''}" data-pa="pick" data-k="${h(c.key)}" aria-pressed="${!!it}" aria-label="${h(c.title)} ${it ? 'zurücklegen' : 'einplanen'}">${it ? '✓' : '+'}</button>`}</div>`;
  };
  const part = (name, list) => (list.length ? `<div class="section-title">${name}</div><div class="list">${list.map(row).join('')}</div>` : '');
  const due = all.filter(choreDue).sort(choreSort);
  const body = PL.area ? part(PL.area, all.filter((c) => c.area === PL.area).sort(choreSort))
    : part('Gerade dran', due) + CHORE_AREAS.map((a) => part(a, all.filter((c) => c.area === a && !choreDue(c)).sort(choreSort))).join('');
  $('.plan', sheet).innerHTML = `<div class="sheet-head"><button type="button" data-pa="undo">Abbrechen</button><h2>Vorschläge</h2><button type="button" class="save" data-pa="done">Fertig</button></div>
    <div class="pl-areas">${['', ...CHORE_AREAS].map((a) => `<button type="button" data-pa="area" data-k="${a}" aria-pressed="${PL.area === a}">${a || 'Alle'}</button>`).join('')}</div>
    <div class="pl-list" id="plList">${body || '<p class="empty">Hier gibt es noch keine Vorschläge.</p>'}
      ${off.length && !PL.area ? `<div class="section-title">Ausgeblendet</div><div class="list">${off.map((c) => `<div class="pl-row"><span class="pl-ico" aria-hidden="true">${h(c.icon)}</span><span class="pl-name"><b>${h(c.title)}</b></span><button type="button" class="link" data-pa="show" data-k="${h(c.key)}">Einblenden</button></div>`).join('')}</div>` : ''}</div>
    <button type="button" class="btn block" data-pa="edit" data-k="">+ Eigenen Vorschlag anlegen</button>`;
  $('#plList').scrollTop = keep;
  $('.pl-areas', sheet).scrollLeft = keepX;
}
function plEdit(key) {
  PL.view = 'edit'; PL.key = key;
  const c = (S.chores || []).find((x) => x.key === key) || { title: '', area: PL.area || 'Sonstiges', every: 7, mins: 30 };
  const every = CHORE_EVERY[c.every] ? CHORE_EVERY : { ...CHORE_EVERY, [c.every]: choreEvery(c.every) };
  const mins = Object.fromEntries([...new Set([30, 60, 90, 120, 180, +c.mins])].sort((a, b) => a - b).map((m) => [m, plDur(m)]));
  $('.plan', sheet).innerHTML = `<div class="sheet-head"><button type="button" data-pa="list">Zurück</button><h2>${key ? 'Vorschlag anpassen' : 'Eigener Vorschlag'}</h2><button type="button" class="save" data-pa="keep">Speichern</button></div>
    <div class="stack pl-form">
      <label class="field"><span>Name</span><input id="chTitle" maxlength="80" value="${h(c.title)}" placeholder="z. B. Aquarium reinigen"></label>
      <label class="field"><span>Bereich</span><select id="chArea">${listOpts(CHORE_AREAS, c.area)}</select></label>
      <div class="frow"><label class="field"><span>Wie oft</span><select id="chEvery">${opts(every, c.every)}</select></label>
      <label class="field"><span>Dauer</span><select id="chMins">${opts(mins, c.mins)}</select></label></div>
      <span class="hint">Gilt für euch beide.${c.last ? ` Zuletzt erledigt: ${agoText(diffDays(c.last, today()))}.` : ''}</span>
      ${key ? `<button type="button" class="btn block" data-pa="hide">Ausblenden</button>${c.ref ? '' : '<button type="button" class="btn danger block" data-pa="drop">Löschen</button>'}` : ''}
    </div>`;
}
/* Änderungen an Vorschlägen gehen direkt an den Server, der Tagesplan bleibt offen */
async function choreSend(action, body) {
  if (PL.busy) return false;
  const p = PL;
  p.busy = true;
  try { S = await api(action, body); return PL === p && sheet.open; }
  catch (e) { toast(e.offline ? 'Dafür brauchst du Internet.' : e.message); return false; }
  finally { p.busy = false; }
}
function chorePick(key) {
  const c = S.chores.find((x) => x.key === key), it = choreItem(c);
  if (it) PL.items = PL.items.filter((x) => x !== it);
  else {
    const open = plTray().find((t) => choreTasks(c).includes(t));
    plAdd(open ? +open.id : choreId(c));
  }
  plAll();
}
/* Offene Aufgaben ohne Zeitblock; Liegengebliebenes von früheren Tagen lässt sich neu einplanen */
function plTray() {
  const placed = new Set(PL.items.map((x) => x.task)), own = new Set(PL.own.map((x) => x.task)), t0 = today();
  const active = new Map((S.blocks || []).filter((b) => +b.task_id && !b.done).map((b) => [+b.task_id, b]));
  const rank = { hoch: 0, normal: 1, niedrig: 2 };
  return S.tasks.filter((t) => {
    if (t.status === 'erledigt' || +t.id < 0 || placed.has(+t.id)) return false;
    const b = active.get(+t.id);
    return !b || own.has(+t.id) || (b.from_task && (b.repeat || 'none') === 'none' && b.date < t0);
  }).sort((a, b) => cmp(a.due_date || '9999', b.due_date || '9999') || rank[a.priority] - rank[b.priority] || a.id - b.id);
}
const plChanges = () => {
  const key = (x) => [x.task, x.owner, x.s, x.e].join();
  const a = new Set(PL.own.map(key)), b = new Set(PL.items.map(key));
  return PL.items.filter((x) => !a.has(key(x))).length + PL.own.filter((x) => !PL.items.some((y) => y.task === x.task)).length + (b.size - PL.items.length);
};
/* Was am Tag schon feststeht: Termine und andere Zeitblöcke */
function plFixed() {
  const own = new Set(PL.own.map((x) => x.block));
  return occurrences(PL.date, PL.date).filter((o) => o.start && (o.table === 'events' || o.table === 'blocks') && !(o.block && own.has(+o.item.id)))
    .map((o) => { const s = toMin(o.start); let e = o.end ? plMin(o.end) : s + 30; if (e <= s) e = Math.min(1440, s + 30); return { o, owner: o.owner, s, e }; });
}
const plMeets = (a, b) => a === b || a === 0 || b === 0;
/* Nächste freie Zeit für diese Person, null = kein Platz mehr */
function plFree(owner, s, len, task) {
  const all = [...plFixed(), ...PL.items.filter((x) => x.task !== task)].filter((x) => plMeets(x.owner, owner));
  const ok = (t) => t >= 0 && t + len <= 1440 && !all.some((x) => t < x.e && t + len > x.s);
  for (let d = 0; d <= 1440; d += PL_SLOT) { if (ok(s + d)) return s + d; if (ok(s - d)) return s - d; }
  return null;
}
function plPut(x, owner, s, len) {
  const f = plFree(owner, Math.max(0, Math.min(1440 - len, s)), len, x.task);
  if (f === null) { toast('An diesem Tag ist dafür kein Platz mehr'); return x; }
  return { ...x, owner, s: f, e: f + len };
}
function plNew(task) {
  const own = PL.own.find((x) => x.task === task), b = plannedBlock({ id: task });
  return { task, block: own?.block || (b ? +b.id : 0), own: !!own };
}
function plSet(fn) { PL.items = PL.items.map((x) => (x.task === PL.sel ? fn(x) : x)); plRender(); }
/* Lage in den zwei Spalten: links immer „Ich“ */
const plPos = (owner, s, e) => {
  const w = '(100% - 52px) / 2';
  return `top:${s / 60 * PL_PX + 1}px;height:${(e - s) / 60 * PL_PX - 2}px;left:${+owner === other() ? `calc(52px + ${w})` : '46px'};width:${+owner === 0 ? 'calc(100% - 46px)' : `calc(${w})`};--bc:${pcolor(owner)}`;
};
function plRender() {
  if (PL.view) return;
  const tray = plTray(), ideas = PL.tab ? plIdeas() : [], t0 = today(), keep = $('.pl-chips', sheet)?.scrollLeft || 0;
  const tabs = `<div class="pl-tabs" role="group" aria-label="Auswahl">${[`Offene Aufgaben${tray.length ? ' · ' + tray.length : ''}`, 'Vorschläge'].map((l, i) => `<button type="button" data-pa="tab" data-v="${i}" aria-pressed="${PL.tab === i}">${l}</button>`).join('')}</div>`;
  $('#plTray').innerHTML = tabs + (PL.tab ? `<div class="row-between"><b>${ideas.some(choreDue) ? 'Im Haushalt gerade dran' : 'Fällt im Haushalt an'}</b><button type="button" class="link" data-pa="all">Alle ansehen</button></div>
    ${ideas.length ? `<div class="pl-chips" style="--rows:${Math.min(innerHeight < 720 ? 2 : 3, Math.ceil(ideas.length / 2))}">${ideas.map((c) => `<button type="button" class="pl-chip" data-pt="${choreId(c)}"><span class="pl-ico" aria-hidden="true">${h(c.icon)}</span><span><b>${h(c.title)}</b><small class="${choreDue(c) ? 'due' : ''}">${choreSub(c)}</small></span></button>`).join('')}</div>` : '<p class="meta" style="margin:4px 0 0">Gerade ist nichts dran. Unter „Alle ansehen“ findest du alles.</p>'}`
    : `<div class="row-between"><b>${tray.length ? `${tray.length} offene ${tray.length === 1 ? 'Aufgabe' : 'Aufgaben'}` : 'Keine offenen Aufgaben übrig'}</b><span class="meta">${tray.length ? 'ziehen oder antippen' : ''}</span></div>
    ${tray.length ? `<div class="pl-chips" style="--rows:${Math.min(3, Math.ceil(tray.length / 2))}">${tray.map((t) => {
      const b = plannedBlock(t), late = t.due_date && t.due_date < t0;
      const sub = b && b.date < t0 ? `<span class="overdue">war ${relDay(b.date)} geplant</span>` : t.due_date ? `<span class="${late ? 'overdue' : ''}">${late ? 'überfällig' : 'fällig ' + relDay(t.due_date)}</span>` : 'ohne Datum';
      return `<button type="button" class="pl-chip" data-pt="${t.id}"><i aria-hidden="true"></i><span><b>${h(t.title)}</b><small>${sub}</small></span>${avatar(t.assigned_to)}</button>`;
    }).join('')}</div>` : ''}`);
  if (keep) $('.pl-chips', sheet).scrollLeft = keep;
  for (const id of [me(), other()]) {
    const n = PL.items.filter((x) => plMeets(x.owner, id)).reduce((a, x) => a + x.e - x.s, 0);
    $('#plSum' + id).textContent = n ? '+ ' + plDur(n) : '';
  }
  const all = occurrences(PL.date, PL.date).filter((o) => !o.start && !o.task);
  $('#plAll').innerHTML = all.length ? `<p class="meta pl-all">Ganztägig: ${all.map((o) => h(o.title)).join(', ')}</p>` : '';
  const seen = [];
  const fixed = plFixed().map((x) => {
    const n = seen.filter((y) => plMeets(y.owner, x.owner) && y.s < x.e && y.e > x.s).length; seen.push(x);
    return `<div class="pl-b fix ${x.o.done ? 'done' : ''}" style="${plPos(x.owner, x.s, x.e)};${n ? `margin-left:${n * 16}px;padding-right:${n * 16}px` : ''}"><b>${h(x.o.title)}</b><small>${timeLabel(x.o)}</small></div>`;
  }).join('');
  const items = PL.items.map((x) => {
    const t = plTask(x.task), o = PL.own.find((y) => y.task === x.task);
    const same = o && o.owner === x.owner && o.s === x.s && o.e === x.e;
    const ask = same ? t?.status === 'neu' : x.owner !== me();
    const time = `${minLabel(x.s)} – ${minLabel(x.e)}`;
    return `<button type="button" class="pl-b ${ask ? 'ask' : ''} ${PL.sel === x.task ? 'on' : ''}" data-pb="${x.task}" style="${plPos(x.owner, x.s, x.e)}" aria-label="${h(t?.title)}, ${time}, ${h(ownerLabel(x.owner))}"><b>${h(t?.title)}</b>${x.e - x.s >= 60 ? `<small>${time}${ask ? ' · angefragt' : ''}</small>` : ''}</button>`;
  }).join('');
  $('#plGrid').innerHTML = `<div class="pl-col" data-col="${me()}"></div><div class="pl-col b" data-col="${other()}"></div>
    ${Array.from({ length: 24 }, (_, i) => `<div class="pl-h" style="top:${i * PL_PX}px"><span>${pad(i)}:00</span></div>`).join('')}${fixed}${items}<div class="pl-drop" id="plDrop" hidden></div>`;
  const x = PL.items.find((i) => i.task === PL.sel);
  const fresh = PL.items.filter((i) => !i.own).length, n = plChanges();
  $('#plFoot').innerHTML = x ? `<div class="pl-edit">
      <div class="row-between"><b>${h(plTask(x.task)?.title)}</b><button type="button" class="link" data-pa="back" style="color:var(--red)">Zurücklegen</button></div>
      <div class="pl-3">${[me(), 0, other()].map((id) => `<button type="button" class="btn ${x.owner === id ? 'on' : ''}" style="--bc:${pcolor(id)}" aria-pressed="${x.owner === id}" data-pa="who" data-v="${id}">${h(ownerLabel(id))}</button>`).join('')}</div>
      <div class="pl-3"><input type="time" id="plStart" step="1800" value="${minToT(x.s)}" aria-label="Beginn"><button type="button" class="btn" data-pa="len" data-v="-30" ${x.e - x.s <= 30 ? 'disabled' : ''}>− 30 Min.</button><button type="button" class="btn" data-pa="len" data-v="30">+ 30 Min.</button></div>
      <button type="button" class="btn primary block" data-pa="ok">Fertig · ${minLabel(x.s)} – ${minLabel(x.e)}</button></div>`
    : `<button type="button" class="btn primary block pl-go" data-pa="save" ${n && !PL.busy ? '' : 'disabled'}>${!n ? (PL.own.length ? 'Keine Änderungen' : 'Noch nichts verteilt') : fresh === n ? `${n} ${n === 1 ? 'Zeitblock' : 'Zeitblöcke'} einplanen` : 'Änderungen speichern'}</button>`;
  if (x) $(`[data-pb="${x.task}"]`, sheet)?.scrollIntoView({ block: 'nearest' });
}
/* Antippen statt Ziehen: nächste freie Zeit, danach anpassen */
function plAdd(id) {
  const now = new Date(), t = plTask(id);
  const from = PL.date === today() ? Math.ceil((now.getHours() * 60 + now.getMinutes()) / PL_SLOT) * PL_SLOT : 540;
  const x = plPut(plNew(id), +t.assigned_to, from, t.mins || 60);
  if (x.e) PL.items.push(x);
  return !!x.e;
}
async function plClick(ev) {
  if (PL.noClick) return;
  const b = ev.target.closest('[data-pt],[data-pb],[data-pa]');
  if (!b) return;
  if (b.dataset.pb) { PL.sel = PL.sel === +b.dataset.pb ? 0 : +b.dataset.pb; return plRender(); }
  if (b.dataset.pt) {
    const id = +b.dataset.pt;
    if (plAdd(id)) { PL.sel = id; plRender(); }
    return;
  }
  const v = +b.dataset.v;
  switch (b.dataset.pa) {
    case 'who': return plSet((x) => plPut(x, v, x.s, x.e - x.s));
    case 'len': return plSet((x) => {
      const len = Math.max(30, x.e - x.s + v);
      if (v > 0 && (x.s + len > 1440 || plFree(x.owner, x.s, len, x.task) !== x.s)) { toast('Danach ist schon etwas eingetragen'); return x; }
      return { ...x, e: x.s + len };
    });
    case 'back': PL.items = PL.items.filter((x) => x.task !== PL.sel); PL.sel = 0; return plRender();
    case 'ok': PL.sel = 0; return plRender();
    case 'save': return plSave();
    case 'close': if (sheet.guard()) sheet.close(); return;
    case 'tab': PL.tab = v; return plRender();
    case 'all': PL.sel = 0; PL.area = ''; PL.before = [...PL.items]; return plAll();
    case 'undo': PL.items = PL.before; return plShow();
    case 'done': return plShow();
    case 'area': PL.area = b.dataset.k; $('#plList').scrollTop = 0; return plAll();
    case 'pick': return chorePick(b.dataset.k);
    case 'list': return plAll();
    case 'edit': return plEdit(b.dataset.k);
    case 'show': if (await choreSend('chore', { key: b.dataset.k, item: { hidden: 0 } })) plAll(); return;
    case 'hide': if (await choreSend('chore', { key: PL.key, item: { hidden: 1 } })) { toast('Ausgeblendet. Ganz unten in der Liste holst du es zurück.'); plAll(); } return;
    case 'keep': {
      const item = { title: $('#chTitle').value.trim(), area: $('#chArea').value, every: +$('#chEvery').value, mins: +$('#chMins').value };
      if (!item.title) return toast('Bitte einen Namen eingeben');
      if (await choreSend('chore', { key: PL.key, item })) {
        for (const t of PL.fresh.values()) if (t.chore === PL.key) Object.assign(t, { title: item.title, mins: item.mins });
        toast('Vorschlag gespeichert'); plAll();
      }
      return;
    }
    case 'drop': {
      const c = S.chores.find((x) => x.key === PL.key);
      if (!confirm(`Vorschlag „${c.title}“ löschen?`)) return;
      if (await choreSend('delete', { table: 'chores', id: c.id })) { PL.items = PL.items.filter((x) => PL.fresh.get(x.task)?.chore !== c.key); plAll(); }
      return;
    }
  }
}
async function plSave() {
  if (PL.busy) return;
  const p = PL, n = p.items.filter((x) => !x.own).length;
  p.busy = true; plRender();
  try {
    S = await api('plan_tasks', {
      date: p.date, remove: p.own.filter((x) => !p.items.some((y) => y.task === x.task)).map((x) => x.block),
      items: p.items.filter((x) => !p.own.some((y) => y.task === x.task && y.owner === x.owner && y.s === x.s && y.e === x.e))
        .map((x) => ({ ...(PL.fresh.has(x.task) ? { chore: PL.fresh.get(x.task).chore } : { task: x.task }), block: x.block, owner: x.owner, start_time: minToT(x.s), end_time: minToT(x.e) })),
    });
    render(); sheet.close();
    toast(n ? `${n} ${n === 1 ? 'Zeitblock' : 'Zeitblöcke'} eingeplant` : 'Tagesplan gespeichert');
  } catch (e) {
    p.busy = false;
    toast(e.offline ? 'Zum Einplanen brauchst du Internet. Deine Verteilung bleibt hier offen.' : e.message);
    // Inzwischen geändert: aktuellen Stand holen, damit die Liste stimmt
    if (!e.offline) try { S = await api('state'); p.items = p.items.filter((x) => plTask(x.task) && plTask(x.task).status !== 'erledigt' && (x.block || !(S.blocks || []).some((b) => +b.task_id === x.task && !b.done))); } catch (e2) { /* Liste bleibt */ }
    if (sheet.open && PL === p) plRender();
  }
}
function plDown(ev) {
  const el = ev.target.closest('[data-pt],[data-pb]');
  if (!el || ev.button || PL.drag || PL.busy) return;
  const task = +(el.dataset.pt || el.dataset.pb), cur = PL.items.find((x) => x.task === task);
  const len = cur ? cur.e - cur.s : plTask(task).mins || 60, x0 = ev.clientX, y0 = ev.clientY, pid = ev.pointerId;
  const grab = cur ? y0 - el.getBoundingClientRect().top : PL_PX / 2;
  const sc = $('#plScroll'), grid = $('#plGrid'), drop = $('#plDrop');
  let on = false, x = x0, y = y0, hit = null, ghost = null, raf = 0, edge = 0;
  const aim = () => {
    const r = sc.getBoundingClientRect(), g = grid.getBoundingClientRect();
    ghost.style.transform = `translate(${Math.max(6, Math.min(innerWidth - 176, x - 85))}px,${y - 66}px) rotate(-2deg)`;
    hit = null;
    if (y > r.top && y < r.bottom && x > r.left - 10) {
      const owner = cur?.owner === 0 ? 0 : x < g.left + 46 + (g.width - 46) / 2 ? me() : other();
      const want = Math.max(0, Math.min(1440 - len, Math.round((y - grab - g.top) / PL_PX * 60 / PL_SLOT) * PL_SLOT));
      const s = plFree(owner, want, len, task);
      if (s !== null) hit = { owner, s, e: s + len };
    }
    drop.hidden = !hit;
    if (hit) { drop.style.cssText = plPos(hit.owner, hit.s, hit.e); drop.textContent = `${minLabel(hit.s)} – ${minLabel(hit.e)}`; }
    $$('.pl-col', grid).forEach((c) => { c.classList.toggle('hot', !!hit && plMeets(+c.dataset.col, hit.owner)); c.style.setProperty('--bc', pcolor(+c.dataset.col)); });
    $('#plTray').classList.toggle('hot', !!cur && y < r.top);
  };
  const tick = () => {
    const r = sc.getBoundingClientRect();
    // Am Rand weiterrollen, aber erst nach kurzem Verweilen: Beim Hineinziehen soll nichts wegrutschen
    const dir = y > r.top && y < r.top + 34 ? -1 : y > r.bottom - 34 && y < r.bottom + 40 ? 1 : 0;
    if (!dir) edge = 0;
    else if (!edge) edge = performance.now();
    else if (performance.now() - edge > 300) sc.scrollTop += dir * 7;
    aim(); raf = requestAnimationFrame(tick);
  };
  const move = (e) => {
    if (e.pointerId !== pid) return;
    x = e.clientX; y = e.clientY;
    if (on || Math.hypot(x - x0, y - y0) < 7) return;
    // Seitliches Wischen über die Aufgaben blättert, erst nach unten ziehen hebt an
    if (!cur && e.pointerType === 'touch' && Math.abs(x - x0) > Math.abs(y - y0)) return;
    on = true; PL.drag = true;
    ghost = document.createElement('div'); ghost.className = 'pl-ghost'; ghost.textContent = plTask(task).title;
    sheet.append(ghost); el.classList.add('lift'); navigator.vibrate?.(12);
    tick();
  };
  const end = (e) => {
    if (e.pointerId !== undefined && e.pointerId !== pid) return;
    ['pointermove', 'pointerup', 'pointercancel'].forEach((n, i) => window.removeEventListener(n, i ? end : move));
    sheet.removeEventListener('close', end);
    cancelAnimationFrame(raf); PL.drag = false;
    if (!on) return;
    if (e.type === 'pointerup') aim();
    ghost.remove(); $('#plTray')?.classList.remove('hot');
    PL.noClick = true; setTimeout(() => { PL.noClick = false; }, 60);
    if (e.type === 'pointerup') {
      if (hit) { PL.items = [...PL.items.filter((i) => i.task !== task), { ...(cur || plNew(task)), ...hit }]; PL.sel = 0; }
      else if (cur && y < sc.getBoundingClientRect().top) { PL.items = PL.items.filter((i) => i.task !== task); PL.sel = 0; }
    }
    if (sheet.open) plRender();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  sheet.addEventListener('close', end);
}

setupSW();
boot();

'use strict';
/* CuteFit — cute workout tracker. All data lives on-device (IndexedDB). */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const COLORS = ['#FFB7C5', '#CDB4F6', '#B8E8D0', '#FFE8A3', '#FFCBA4', '#A9D6F5'];
const EMOJIS = ['💪', '🏃‍♀️', '🧘', '🦵', '🏋️', '🤸', '🚴', '🏊', '🥊', '🍑', '🔥', '🌸'];
const MOODS = ['😴', '😐', '🙂', '😄', '🔥'];
const CHEERS = ['Yay, set done! 🎉', 'Look at you go! 💖', 'So strong! 💪', 'Sparkly work! ✨', 'Another one! 🌸', 'You rock! 🪩', 'Cutie crushing it! 🍓'];
const QUOTES = ['Tiny sets, big sparkles ✨', 'Be kind to your body 🌷', 'Progress, not perfection 🍑', 'You showed up. That counts! 💖', 'One more set, bestie! 🔥', 'Hydrate & celebrate 💧'];

/* ---------- storage ---------- */
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('cutefit', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('exercises', { keyPath: 'id', autoIncrement: true });
      const l = d.createObjectStore('logs', { keyPath: 'id', autoIncrement: true });
      l.createIndex('date', 'date');
      d.createObjectStore('days', { keyPath: 'date' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const store = (n, m = 'readonly') => db.transaction(n, m).objectStore(n);
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const dbAll = n => req(store(n).getAll());
const dbPut = (n, v) => req(store(n, 'readwrite').put(v));
const dbDel = (n, k) => req(store(n, 'readwrite').delete(k));
const dbClear = n => req(store(n, 'readwrite').clear());

/* ---------- state ---------- */
let exercises = [], logs = [], days = {};
let tab = 'today';
let calMonth = new Date(); calMonth.setDate(1);
const mediaURLs = {};
const sheets = [];
const timer = { left: 0, total: 0, iv: null };

/* ---------- helpers ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const fmtDate = s => new Date(s + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const fmtTime = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtClock = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const sumReps = a => a.reduce((s, l) => s + (+l.reps || 0), 0);
const dayLogs = d => logs.filter(l => l.date === d);
const exById = id => exercises.find(e => e.id === id);
const goal = () => +localStorage.getItem('cf_goal') || 5;
const pick = a => a[Math.floor(Math.random() * a.length)];

function streak() {
  const set = new Set(logs.map(l => l.date));
  const d = new Date();
  if (!set.has(ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function bestStreak() {
  const ds = [...new Set(logs.map(l => l.date))].sort();
  let best = 0, cur = 0, prev = null;
  for (const s of ds) {
    if (prev) cur = Math.round((new Date(s) - new Date(prev)) / 864e5) === 1 ? cur + 1 : 1; else cur = 1;
    best = Math.max(best, cur); prev = s;
  }
  return best;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1900);
}
function mediaURL(ex) {
  if (!ex || !ex.media) return null;
  if (!mediaURLs[ex.id]) mediaURLs[ex.id] = URL.createObjectURL(ex.media);
  return mediaURLs[ex.id];
}
function dropURL(id) { if (mediaURLs[id]) { URL.revokeObjectURL(mediaURLs[id]); delete mediaURLs[id]; } }
const isVideo = ex => (ex.mediaType || '').startsWith('video');
function mediaHTML(ex, big) {
  const u = mediaURL(ex);
  if (!u) return `<div class="ph" style="background:${ex.color || COLORS[0]}">${esc(ex.emoji || '💪')}</div>`;
  if (isVideo(ex)) return big
    ? `<video src="${u}" controls loop muted playsinline></video>`
    : `<video src="${u}" muted loop playsinline autoplay></video>`;
  return `<img src="${u}" alt="">`;
}
const doodleIcon = (n, color) => `<svg class="dd" style="color:${color || 'var(--ink)'}" viewBox="0 0 48 48"><use href="#d-${n}"/></svg>`;
const mascot = () => `<svg class="mascot" viewBox="0 0 100 100" aria-hidden="true">
  <path d="M28 20 h44" stroke="#5B4B6B" stroke-width="4" stroke-linecap="round"/>
  <rect x="20" y="12" width="9" height="16" rx="4" fill="#CDB4F6" stroke="#5B4B6B" stroke-width="3"/>
  <rect x="71" y="12" width="9" height="16" rx="4" fill="#CDB4F6" stroke="#5B4B6B" stroke-width="3"/>
  <path d="M30 42 L26 22 M70 42 L74 22" stroke="#5B4B6B" stroke-width="3.5" stroke-linecap="round" fill="none"/>
  <ellipse cx="50" cy="64" rx="30" ry="29" fill="#FFB7C5" stroke="#5B4B6B" stroke-width="3"/>
  <circle cx="40" cy="58" r="3.6" fill="#5B4B6B"/><circle cx="60" cy="58" r="3.6" fill="#5B4B6B"/>
  <ellipse cx="33" cy="68" rx="5.5" ry="3.4" fill="#FF8FA3" opacity=".7"/><ellipse cx="67" cy="68" rx="5.5" ry="3.4" fill="#FF8FA3" opacity=".7"/>
  <path d="M44 67 q6 7 12 0" stroke="#5B4B6B" stroke-width="3" stroke-linecap="round" fill="none"/>
  <path d="M38 92 q-2 6 -8 5 M62 92 q2 6 8 5" stroke="#5B4B6B" stroke-width="3" stroke-linecap="round" fill="none"/>
</svg>`;

/* ---------- background doodles ---------- */
function paintBg() {
  const spots = [['star', 6, 10, '#FFB84D', 30], ['heart', 84, 7, '#FF8FA3', 34], ['cloud', 70, 30, '#A9D6F5', 44], ['sparkle', 10, 40, '#8E7CF0', 28],
    ['flower', 86, 52, '#FF8FA3', 38], ['squiggle', 4, 66, '#4FC3A1', 46], ['dumbbell', 80, 74, '#8E7CF0', 40], ['star', 20, 86, '#FFB84D', 26],
    ['moon', 58, 90, '#8E7CF0', 32], ['heart', 40, 6, '#FFB7C5', 24]];
  $('#bg').innerHTML = spots.map(([n, x, y, c, s], i) =>
    `<svg class="bgd" viewBox="0 0 48 48" width="${s}" height="${s}" style="left:${x}%;top:${y}%;color:${c};animation-delay:${-i * 0.9}s"><use href="#d-${n}"/></svg>`).join('');
}

/* ---------- sheets ---------- */
function openSheet(html) {
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="scrim" data-act="close"></div><div class="sheet"><div class="grab"></div>${html}</div>`;
  $('#sheetRoot').appendChild(el);
  sheets.push(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  return el;
}
function closeSheet(el) {
  el = el || sheets[sheets.length - 1];
  if (!el) return;
  const i = sheets.indexOf(el);
  if (i >= 0) sheets.splice(i, 1);
  el.classList.remove('in');
  setTimeout(() => el.remove(), 230);
}
function changed() {
  render();
  sheets.forEach(s => s._refresh && s._refresh());
}
window.__back = () => {
  if (sheets.length) { closeSheet(); return true; }
  if (tab !== 'today') { tab = 'today'; render(); return true; }
  return false;
};
function askConfirm(msg, yes = 'Yes, do it') {
  return new Promise(res => {
    const el = openSheet(`<h2>${esc(msg)}</h2><button class="btn danger" data-y>${esc(yes)}</button><button class="btn" data-n>Keep it 💖</button>`);
    el.addEventListener('click', e => {
      if (e.target.closest('[data-y]')) { closeSheet(el); res(true); }
      else if (e.target.closest('[data-n]') || e.target.classList.contains('scrim')) { closeSheet(el); res(false); }
    });
  });
}

/* ---------- views ---------- */
const app = $('#app');

function render() {
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const sc = app.scrollTop;
  app.innerHTML = `<div class="page">${{ today: viewToday, moves: viewMoves, cal: viewCal, me: viewMe }[tab]()}</div>`;
  app.scrollTop = sc;
}

function viewToday() {
  const t = today();
  const tl = dayLogs(t);
  const g = goal();
  const pct = Math.min(1, tl.length / g);
  const C = 2 * Math.PI * 38;
  const d = new Date();
  const q = QUOTES[(d.getDate() + d.getMonth()) % QUOTES.length];
  const list = exercises.map(ex => {
    const mine = tl.filter(l => l.exId === ex.id);
    return `<div class="exrow">
      <div class="thumb" data-act="openEx" data-id="${ex.id}">${mediaHTML(ex)}</div>
      <div class="info" data-act="openEx" data-id="${ex.id}"><b>${esc(ex.name)}</b>
        <span class="muted">${mine.length ? `${mine.length} set${mine.length > 1 ? 's' : ''} · ${sumReps(mine)} reps today ✨` : 'not done yet today'}</span></div>
      <button class="plus" data-act="logEx" data-id="${ex.id}" aria-label="Log a set">+</button></div>`;
  }).join('');
  const tmrText = timer.total ? (timer.left > 0 ? fmtClock(timer.left) : 'Ready!') : '0:00';
  return `
  <div class="top">${mascot()}<div class="grow"><h1>Hi, cutie! 🌷</h1><p class="muted">${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div></div>
  <div class="card pink hero">
    <div class="ring"><svg width="92" height="92" viewBox="0 0 92 92"><circle cx="46" cy="46" r="38" fill="none" stroke="#fff" stroke-width="10"/>
      <circle cx="46" cy="46" r="38" fill="none" stroke="#FF8FA3" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>
      <div class="n">${tl.length}<small>of ${g} sets</small></div></div>
    <div><h3>${pct >= 1 ? 'Goal smashed! 🎉' : 'Daily goal'}</h3><p class="muted" style="color:var(--ink);opacity:.7">${q}</p>
      <div class="pills"><span class="pill">🔥 ${streak()} day streak</span><span class="pill">💪 ${sumReps(tl)} reps</span></div></div>
  </div>
  <div class="minitimer">⏱️ <b id="tmr">${tmrText}</b>
    <div class="bar"><i id="tmrBar" style="width:${timer.total ? 100 * (1 - timer.left / timer.total) : 0}%"></i></div>
    <button class="btn small" data-act="timer" data-s="30">30s</button><button class="btn small" data-act="timer" data-s="60">1m</button>
    <button class="btn small" data-act="timer" data-s="90">1:30</button><button class="btn small" data-act="timer" data-s="0">✕</button>
  </div>
  <div class="sec"><h2>Today's moves ${doodleIcon('sparkle', '#8E7CF0')}</h2></div>
  ${exercises.length ? list : `<div class="card empty">${mascot()}<h3>No moves yet!</h3><p class="muted">Add your first exercise with a photo, video or gif.</p><button class="btn pink" data-act="addEx">Add a move 💪</button></div>`}`;
}

function viewMoves() {
  const t = today();
  const cards = exercises.map(ex => {
    const n = logs.filter(l => l.exId === ex.id && l.date === t).length;
    return `<button class="mv" data-act="openEx" data-id="${ex.id}">${n ? `<span class="badge">${n}×</span>` : ''}
      <div class="pic">${mediaHTML(ex)}</div><div class="nm">${esc(ex.name)}<small>${logs.filter(l => l.exId === ex.id).length} sets all-time</small></div></button>`;
  }).join('');
  return `<div class="top"><div class="grow"><h1>My moves ${doodleIcon('dumbbell', '#8E7CF0')}</h1><p class="muted">${exercises.length} exercise${exercises.length === 1 ? '' : 's'}</p></div>
    <button class="plus" data-act="addEx" aria-label="Add exercise">+</button></div>
    ${exercises.length ? `<div class="grid">${cards}</div>` : `<div class="card empty">${mascot()}<h3>Nothing here yet</h3><p class="muted">Tap + to add your first exercise.</p></div>`}`;
}

function viewCal() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const dim = new Date(y, m + 1, 0).getDate();
  const start = new Date(y, m, 1).getDay();
  const t = today();
  let cells = '';
  for (let i = 0; i < start; i++) cells += '<div class="day empty"></div>';
  let active = 0, sets = 0;
  for (let d = 1; d <= dim; d++) {
    const ds = `${y}-${pad(m + 1)}-${pad(d)}`;
    const n = dayLogs(ds).length;
    if (n) { active++; sets += n; }
    const lvl = n === 0 ? '' : n < 3 ? 'l1' : n < 6 ? 'l2' : 'l3';
    const dd = days[ds];
    cells += `<button class="day ${lvl} ${ds === t ? 'today' : ''}" data-act="calDay" data-date="${ds}">
      ${dd && dd.mood !== undefined ? `<span class="md">${MOODS[dd.mood]}</span>` : dd && dd.doodle ? '<span class="md">🎨</span>' : ''}
      ${d}${n ? `<span class="ct">${n} set${n > 1 ? 's' : ''}</span>` : ''}</button>`;
  }
  const title = calMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return `<div class="top"><div class="grow"><h1>Calendar ${doodleIcon('flower', '#FF8FA3')}</h1><p class="muted">Tap a day to see or add sets</p></div></div>
  <div class="card">
    <div class="calhead"><button class="rnd" data-act="calPrev" aria-label="Previous month">‹</button><h2>${title}</h2><button class="rnd" data-act="calNext" aria-label="Next month">›</button></div>
    <div class="dow">${'SMTWTFS'.split('').map(c => `<div>${c}</div>`).join('')}</div>
    <div class="days">${cells}</div>
    <div class="legend"><i style="background:#FFE3E9"></i>1-2 <i style="background:var(--pink)"></i>3-5 <i style="background:var(--pink2)"></i>6+ sets</div>
  </div>
  <div class="card mint"><h3>This month 🌿</h3><p class="muted" style="color:var(--ink);opacity:.75">${active} active day${active === 1 ? '' : 's'} · ${sets} set${sets === 1 ? '' : 's'}</p></div>
  <button class="btn lav" data-act="calToday">Jump to today</button>`;
}

function viewMe() {
  const totalReps = sumReps(logs);
  const uniqueDays = new Set(logs.map(l => l.date)).size;
  const counts = {};
  logs.forEach(l => counts[l.exId] = (counts[l.exId] || 0) + 1);
  const topId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const top = topId ? exById(+topId) : null;
  const wk = [];
  const d = new Date(); d.setDate(d.getDate() - 6);
  for (let i = 0; i < 7; i++) { wk.push({ ds: ymd(d), lab: 'SMTWTFS'[d.getDay()] }); d.setDate(d.getDate() + 1); }
  wk.forEach(w => w.n = dayLogs(w.ds).length);
  const mx = Math.max(1, ...wk.map(w => w.n));
  return `<div class="top">${mascot()}<div class="grow"><h1>Me ⭐</h1><p class="muted">Your cozy stats corner</p></div></div>
  <div class="tiles">
    <div class="tile" style="background:#FFE3E9"><b>${streak()}🔥</b><span>current streak</span></div>
    <div class="tile" style="background:#EDE3FF"><b>${bestStreak()}🏆</b><span>best streak</span></div>
    <div class="tile" style="background:#DDF5EA"><b>${logs.length}</b><span>total sets</span></div>
    <div class="tile" style="background:#FFF3C4"><b>${totalReps}</b><span>total reps</span></div>
  </div>
  <div class="card"><h3>Last 7 days ${doodleIcon('sparkle', '#FFB84D')}</h3>
    <div class="week">${wk.map(w => `<div><span>${w.n || ''}</span><i style="height:${Math.max(6, 78 * w.n / mx)}px;${w.ds === today() ? 'background:var(--pink2)' : ''}"></i><small>${w.lab}</small></div>`).join('')}</div>
    <p class="muted" style="margin-top:10px">${uniqueDays} active day${uniqueDays === 1 ? '' : 's'} overall${top ? ` · favourite: ${esc(top.emoji || '')} ${esc(top.name)}` : ''}</p></div>
  <div class="card lav"><h3>Daily goal</h3><p class="muted" style="color:var(--ink);opacity:.7">How many sets do you want per day?</p>
    <div class="goal" style="margin-top:8px"><button class="rnd" data-act="goalDown">−</button><div class="num">${goal()}</div><button class="rnd" data-act="goalUp">+</button></div></div>
  <div class="card"><h3>Backup 💾</h3><p class="muted">Save everything (including photos & videos) to a file, or restore from one.</p>
    <button class="btn mint" data-act="export">Export backup</button>
    <label class="btn butter" style="margin-top:10px">Import backup<input type="file" id="importFile" accept="application/json,.json" class="hidden"></label>
    <button class="btn danger" data-act="reset">Erase everything</button></div>
  <p class="muted" style="text-align:center">Made with 💖 · all data stays on your phone</p>`;
}

/* ---------- logging a set ---------- */
function logSheet(exId, date) {
  const ex = exById(exId); if (!ex) return;
  date = date || today();
  const last = logs.filter(l => l.exId === exId).sort((a, b) => b.ts - a.ts)[0];
  let reps = last ? last.reps : 10, weight = last && last.weight != null ? last.weight : '';
  const el = openSheet('<div id="lsBody"></div>');
  const body = $('#lsBody', el);
  const draw = () => {
    const mine = logs.filter(l => l.exId === exId && l.date === date).sort((a, b) => a.ts - b.ts);
    body.innerHTML = `
      <div class="sh-head"><div class="thumb">${mediaHTML(ex)}</div><div><h2>${esc(ex.name)}</h2>
        <p class="muted">${date === today() ? 'Today' : fmtDate(date)} · ${mine.length} set${mine.length === 1 ? '' : 's'} · ${sumReps(mine)} reps</p></div></div>
      <div class="stepper"><button class="rnd" data-s="-5">−5</button><button class="rnd" data-s="-1">−</button>
        <div class="big"><input id="repsIn" type="number" inputmode="numeric" min="0" value="${reps}"><span>reps</span></div>
        <button class="rnd" data-s="1">+</button><button class="rnd" data-s="5">+5</button></div>
      <div class="row2"><label class="fld">Weight (kg, optional)<input id="wIn" type="number" inputmode="decimal" step="0.5" min="0" value="${weight}"></label>
        <label class="fld">Note<input id="nIn" maxlength="60" placeholder="felt great!"></label></div>
      <button class="btn pink" id="addSet">Add set ✨</button>
      <p class="muted" style="margin-top:12px">Tap a set to edit or delete it</p>
      <div class="chips" style="margin-top:6px">${mine.map(l => `<button class="chip" data-act="editSet" data-id="${l.id}">${fmtTime(l.ts)} · ${l.reps}${l.weight != null ? ` × ${l.weight}kg` : ''}${l.note ? ' · ' + esc(l.note) : ''} <span class="pen">✎</span></button>`).join('') || '<span class="muted">No sets yet — you got this! 🌸</span>'}</div>
      <button class="btn" data-act="close">Done</button>`;
  };
  el._refresh = draw;
  draw();
  body.addEventListener('click', async e => {
    const s = e.target.closest('[data-s]');
    if (s) { const i = $('#repsIn', body); i.value = Math.max(0, (+i.value || 0) + +s.dataset.s); return; }
    if (e.target.closest('#addSet')) {
      const r = Math.round(+$('#repsIn', body).value);
      if (!r || r < 0) { toast('Pick some reps first 🌸'); return; }
      const w = $('#wIn', body).value;
      const now = new Date();
      const ts = date === today() ? Date.now() : new Date(`${date}T${pad(now.getHours())}:${pad(now.getMinutes())}`).getTime();
      const rec = { exId, date, ts, reps: r, weight: w === '' ? null : +w, note: $('#nIn', body).value.trim() };
      rec.id = await dbPut('logs', rec);
      logs.push(rec);
      reps = r; weight = rec.weight == null ? '' : rec.weight;
      toast(pick(CHEERS));
      changed();
    }
  });
}

/* ---------- edit / delete one set ---------- */
function setSheet(id) {
  const l = logs.find(x => x.id === id); if (!l) return;
  const ex = exById(l.exId);
  const el = openSheet(`<h2>Edit set</h2>
    <p class="muted">${ex ? esc(ex.name) : 'Move'} · ${fmtDate(l.date)} · ${fmtTime(l.ts)}</p>
    <div class="stepper" style="margin-top:12px"><button class="rnd" data-s="-5">−5</button><button class="rnd" data-s="-1">−</button>
      <div class="big"><input id="eReps" type="number" inputmode="numeric" min="1" value="${l.reps}"><span>reps</span></div>
      <button class="rnd" data-s="1">+</button><button class="rnd" data-s="5">+5</button></div>
    <div class="row2"><label class="fld">Weight (kg)<input id="eW" type="number" inputmode="decimal" step="0.5" min="0" value="${l.weight == null ? '' : l.weight}"></label>
      <label class="fld">Note<input id="eN" maxlength="60" value="${esc(l.note || '')}"></label></div>
    <button class="btn pink" id="eSave">Save changes</button>
    <button class="btn danger" id="eDel">Delete this set</button>`);
  el.addEventListener('click', async e => {
    const s = e.target.closest('[data-s]');
    if (s) { const i = $('#eReps', el); i.value = Math.max(1, (+i.value || 0) + +s.dataset.s); return; }
    if (e.target.closest('#eSave')) {
      const r = Math.round(+$('#eReps', el).value);
      if (!r || r < 1) { toast('Reps must be at least 1'); return; }
      const w = $('#eW', el).value;
      Object.assign(l, { reps: r, weight: w === '' ? null : +w, note: $('#eN', el).value.trim() });
      await dbPut('logs', l); closeSheet(el); toast('Saved ✨'); changed();
    }
    if (e.target.closest('#eDel')) {
      await dbDel('logs', l.id); logs = logs.filter(x => x.id !== l.id);
      closeSheet(el); toast('Set deleted'); changed();
    }
  });
}

/* ---------- exercise editor / detail ---------- */
function exSheet(ex) {
  const d = ex ? { ...ex } : { name: '', notes: '', emoji: EMOJIS[0], color: COLORS[0], media: null, mediaType: '' };
  let newBlob = null, newType = '', removeMedia = false, prevURL = null;
  const el = openSheet(`
    <h2>${ex ? 'Edit move' : 'New move'} ${doodleIcon('star', '#FFB84D')}</h2>
    <label class="fld" style="margin-top:10px">Name<input id="exName" maxlength="40" placeholder="e.g. Glute bridges" value="${esc(d.name)}"></label>
    <p class="fld" style="margin-top:12px">Icon</p>
    <div class="sw-row" id="emoRow">${EMOJIS.map(e => `<button class="emo ${e === d.emoji ? 'sel' : ''}" data-emoji="${e}">${e}</button>`).join('')}</div>
    <p class="fld">Colour</p>
    <div class="sw-row" id="colRow">${COLORS.map(c => `<button class="sw ${c === d.color ? 'sel' : ''}" data-color="${c}" style="background:${c}" aria-label="colour"></button>`).join('')}</div>
    <p class="fld">Photo / video / gif</p>
    <div class="mediabox" id="mPrev"></div>
    <div style="display:flex;gap:8px">
      <label class="btn lav small" style="flex:1;margin-top:6px">📸 Choose file<input type="file" id="mFile" accept="image/*,video/*" class="hidden"></label>
      <button class="btn small" id="mRem" style="margin-top:6px">Remove</button></div>
    <label class="fld" style="margin-top:12px">Notes / form tips<textarea id="exNotes" maxlength="500" placeholder="keep your back straight 🌿">${esc(d.notes)}</textarea></label>
    <button class="btn pink" id="exSave">Save ${ex ? 'changes' : 'move'} 💖</button>
    ${ex ? '<button class="btn danger" id="exDel">Delete this move</button>' : ''}`);
  const prev = () => {
    if (prevURL) { URL.revokeObjectURL(prevURL); prevURL = null; }
    const box = $('#mPrev', el);
    if (newBlob) {
      prevURL = URL.createObjectURL(newBlob);
      box.innerHTML = newType.startsWith('video') ? `<video src="${prevURL}" controls muted loop playsinline></video>` : `<img src="${prevURL}" alt="">`;
    } else if (d.media && !removeMedia) {
      box.innerHTML = mediaHTML(d, true);
    } else {
      box.innerHTML = `<div style="padding:22px"><div style="font-size:40px">${esc(d.emoji)}</div><p class="muted">No media yet — add one!</p></div>`;
    }
  };
  prev();
  el.addEventListener('click', async e => {
    const em = e.target.closest('[data-emoji]');
    if (em) { d.emoji = em.dataset.emoji; $$('.emo', el).forEach(b => b.classList.toggle('sel', b === em)); if (!newBlob && (!d.media || removeMedia)) prev(); return; }
    const co = e.target.closest('[data-color]');
    if (co) { d.color = co.dataset.color; $$('#colRow .sw', el).forEach(b => b.classList.toggle('sel', b === co)); return; }
    if (e.target.closest('#mRem')) { newBlob = null; removeMedia = true; prev(); return; }
    if (e.target.closest('#exSave')) {
      const name = $('#exName', el).value.trim();
      if (!name) { toast('Give your move a name 🌸'); return; }
      const rec = { ...(ex || {}), name, notes: $('#exNotes', el).value.trim(), emoji: d.emoji, color: d.color, createdAt: (ex && ex.createdAt) || Date.now() };
      if (newBlob) { rec.media = newBlob; rec.mediaType = newType; }
      else if (removeMedia) { rec.media = null; rec.mediaType = ''; }
      else { rec.media = d.media || null; rec.mediaType = d.mediaType || ''; }
      const id = await dbPut('exercises', rec);
      rec.id = id;
      dropURL(id);
      const i = exercises.findIndex(x => x.id === id);
      if (i >= 0) exercises[i] = rec; else exercises.push(rec);
      closeSheet(el);
      toast(ex ? 'Saved! ✨' : 'New move added! 🎉');
      changed();
      return;
    }
    if (e.target.closest('#exDel')) {
      if (await askConfirm(`Delete "${ex.name}" and its history?`)) {
        await dbDel('exercises', ex.id);
        for (const l of logs.filter(l => l.exId === ex.id)) await dbDel('logs', l.id);
        logs = logs.filter(l => l.exId !== ex.id);
        exercises = exercises.filter(x => x.id !== ex.id);
        dropURL(ex.id);
        sheets.slice().forEach(s => { if (s !== el) closeSheet(s); });
        closeSheet(el);
        changed();
      }
    }
  });
  el.addEventListener('change', e => {
    if (e.target.id !== 'mFile') return;
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    let type = f.type || (['mp4', 'mov', 'webm', 'm4v', '3gp'].includes(ext) ? 'video/mp4' : ext === 'gif' ? 'image/gif' : 'image/jpeg');
    newBlob = f.slice(0, f.size, type); newType = type; removeMedia = false;
    prev();
  });
}

function exDetail(id) {
  const ex = exById(id); if (!ex) return;
  const el = openSheet('<div id="exBody"></div>');
  const body = $('#exBody', el);
  const draw = () => {
    const e2 = exById(id); if (!e2) return;
    const hist = logs.filter(l => l.exId === id).sort((a, b) => b.ts - a.ts).slice(0, 8);
    body.innerHTML = `<div class="bigmedia">${mediaHTML(e2, true)}</div>
      <h2>${esc(e2.emoji)} ${esc(e2.name)}</h2>
      ${e2.notes ? `<p class="muted" style="margin-top:6px;color:var(--ink);opacity:.8;white-space:pre-wrap">${esc(e2.notes)}</p>` : ''}
      <button class="btn pink" data-act="logEx" data-id="${id}">Log a set ✨</button>
      <button class="btn lav" data-act="editEx" data-id="${id}">Edit</button>
      <h3 style="margin-top:16px">Recent sets <span class="muted">(tap to edit or delete)</span></h3>
      <div class="chips">${hist.map(l => `<button class="chip" data-act="editSet" data-id="${l.id}">${fmtDate(l.date)} · ${l.reps}${l.weight != null ? ` × ${l.weight}kg` : ''} <span class="pen">✎</span></button>`).join('') || '<span class="muted">Nothing logged yet 🌱</span>'}</div>`;
  };
  el._refresh = draw; draw();
}

/* ---------- day sheet & doodle pad ---------- */
function daySheet(date) {
  const el = openSheet('<div id="dyBody"></div>');
  const body = $('#dyBody', el);
  const draw = () => {
    const dl = dayLogs(date).sort((a, b) => a.ts - b.ts);
    const dd = days[date] || {};
    const byEx = {};
    dl.forEach(l => (byEx[l.exId] = byEx[l.exId] || []).push(l));
    const groups = Object.keys(byEx).map(k => {
      const ex = exById(+k); const ls = byEx[k];
      return `<div class="grp"><b><span>${ex ? esc(ex.emoji) + ' ' + esc(ex.name) : 'Deleted move'}</span><span>${ls.length} × · ${sumReps(ls)} reps</span></b>
        <div class="chips">${ls.map(l => `<button class="chip" data-act="editSet" data-id="${l.id}">${fmtTime(l.ts)} · ${l.reps}${l.weight != null ? ` × ${l.weight}kg` : ''} <span class="pen">✎</span></button>`).join('')}</div></div>`;
    }).join('');
    body.innerHTML = `<h2>${date === today() ? 'Today · ' : ''}${fmtDate(date)} ${doodleIcon('heart', '#FF8FA3')}</h2>
      <p class="muted">${dl.length} set${dl.length === 1 ? '' : 's'} · ${sumReps(dl)} reps</p>
      <p class="fld" style="margin-top:12px">How did it feel?</p>
      <div class="moods">${MOODS.map((m, i) => `<button class="mood ${dd.mood === i ? 'sel' : ''}" data-mood="${i}">${m}</button>`).join('')}</div>
      ${groups || '<div class="grp"><span class="muted">Nothing logged this day.</span></div>'}
      ${exercises.length ? `<div class="grp"><b>Add a set to this day</b>
        <div style="display:flex;gap:8px;margin-top:8px"><select id="dyEx">${exercises.map(x => `<option value="${x.id}">${esc(x.emoji)} ${esc(x.name)}</option>`).join('')}</select>
        <button class="btn pink small" id="dyAdd">Add</button></div></div>` : ''}
      ${dd.doodle ? `<img class="doodleimg" src="${dd.doodle}" alt="doodle">` : ''}
      <button class="btn mint" data-act="doodle" data-date="${date}">${dd.doodle ? 'Edit' : 'Draw'} today's doodle 🎨</button>
      <button class="btn" data-act="close">Close</button>`;
  };
  el._refresh = draw; draw();
  body.addEventListener('click', async e => {
    const m = e.target.closest('[data-mood]');
    if (m) {
      const i = +m.dataset.mood;
      const rec = { ...(days[date] || {}), date };
      if (rec.mood === i) delete rec.mood; else rec.mood = i;
      days[date] = rec; await dbPut('days', rec); changed(); return;
    }
    if (e.target.closest('#dyAdd')) logSheet(+$('#dyEx', body).value, date);
  });
}

function doodleSheet(date) {
  const COLS = ['#5B4B6B', '#FF8FA3', '#8E7CF0', '#4FC3A1', '#FFB84D', '#4AA3E8'];
  const el = openSheet(`<h2>Doodle time 🎨</h2><p class="muted" style="margin-bottom:10px">${fmtDate(date)} — draw anything!</p>
    <canvas id="cv" width="640" height="520"></canvas>
    <div class="pal">${COLS.map((c, i) => `<button class="sw ${i === 1 ? 'sel' : ''}" data-c="${c}" style="background:${c}" aria-label="colour"></button>`).join('')}
      <button class="sw" data-c="erase" aria-label="eraser">🧽</button><button class="sw" data-clear aria-label="clear">🗑️</button></div>
    <button class="btn pink" id="svD">Save doodle 💖</button>`);
  const cv = $('#cv', el), ctx = cv.getContext('2d');
  let color = COLS[1], erase = false, drawing = false, lx = 0, ly = 0;
  const dd = days[date];
  if (dd && dd.doodle) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, cv.width, cv.height); im.src = dd.doodle; }
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.addEventListener('pointerdown', e => { drawing = true; [lx, ly] = pos(e); cv.setPointerCapture(e.pointerId); stroke(lx, ly); });
  cv.addEventListener('pointermove', e => { if (drawing) stroke(...pos(e)); });
  const end = () => { drawing = false; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  function stroke(x, y) {
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = color; ctx.lineWidth = erase ? 30 : 6; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x + 0.01, y); ctx.stroke(); lx = x; ly = y;
  }
  el.addEventListener('click', async e => {
    const c = e.target.closest('[data-c]');
    if (c) { erase = c.dataset.c === 'erase'; if (!erase) color = c.dataset.c; $$('.pal .sw', el).forEach(b => b.classList.toggle('sel', b === c)); return; }
    if (e.target.closest('[data-clear]')) { ctx.clearRect(0, 0, cv.width, cv.height); return; }
    if (e.target.closest('#svD')) {
      const rec = { ...(days[date] || {}), date, doodle: cv.toDataURL('image/png') };
      days[date] = rec; await dbPut('days', rec);
      closeSheet(el); toast('Doodle saved! 🖍️'); changed();
    }
  });
}

/* ---------- timer ---------- */
function startTimer(s) {
  clearInterval(timer.iv); timer.iv = null;
  if (!s) { timer.left = timer.total = 0; updTimer(); return; }
  timer.total = timer.left = s;
  timer.iv = setInterval(() => {
    timer.left--; updTimer();
    if (timer.left <= 0) {
      clearInterval(timer.iv); timer.iv = null;
      try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { /* ignore */ }
      toast('Rest done — next set! 💪');
    }
  }, 1000);
  updTimer();
}
function updTimer() {
  const t = $('#tmr'); if (t) t.textContent = timer.total ? (timer.left > 0 ? fmtClock(timer.left) : 'Ready!') : '0:00';
  const b = $('#tmrBar'); if (b) b.style.width = timer.total ? `${100 * (1 - Math.max(0, timer.left) / timer.total)}%` : '0%';
}

/* ---------- backup ---------- */
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const blobToData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
function dataToBlob(u) {
  const [h, b] = u.split(','); const mime = (h.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
  const bin = atob(b), a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: mime });
}
async function exportData() {
  toast('Packing your backup… 📦');
  const ex = await Promise.all(exercises.map(async e => ({ ...e, media: e.media ? await blobToData(e.media) : null })));
  const json = JSON.stringify({ app: 'cutefit', v: 1, exercises: ex, logs, days: Object.values(days), goal: goal() });
  const name = `cutefit-backup-${today()}.json`;
  if (window.AndroidBridge) {
    const bytes = new TextEncoder().encode(json), CH = 3 * 170000;
    AndroidBridge.beginSave(name);
    for (let i = 0; i < bytes.length; i += CH) AndroidBridge.appendChunk(b64(bytes.subarray(i, i + CH)));
    AndroidBridge.finishSave();
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; a.click();
    toast('Backup downloaded 💾');
  }
}
async function importData(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { toast('That file is not a CuteFit backup 😿'); return; }
  if (!data || data.app !== 'cutefit') { toast('That file is not a CuteFit backup 😿'); return; }
  if (!(await askConfirm('Replace everything with this backup?', 'Yes, restore'))) return;
  for (const n of ['exercises', 'logs', 'days']) await dbClear(n);
  Object.keys(mediaURLs).forEach(dropURL);
  for (const e of data.exercises || []) { if (e.media) e.media = dataToBlob(e.media); await dbPut('exercises', e); }
  for (const l of data.logs || []) await dbPut('logs', l);
  for (const d of data.days || []) await dbPut('days', d);
  if (data.goal) localStorage.setItem('cf_goal', data.goal);
  await loadAll(); changed(); toast('Backup restored! 🎉');
}

/* ---------- actions ---------- */
const acts = {
  tab: d => { tab = d.t; render(); app.scrollTop = 0; },
  close: (d, el) => closeSheet(el.closest('.sheet-wrap')),
  addEx: () => exSheet(),
  openEx: d => exDetail(+d.id),
  editEx: d => exSheet(exById(+d.id)),
  logEx: d => logSheet(+d.id, d.date),
  editSet: d => setSheet(+d.id),
  timer: d => startTimer(+d.s),
  calPrev: () => { calMonth.setMonth(calMonth.getMonth() - 1); render(); },
  calNext: () => { calMonth.setMonth(calMonth.getMonth() + 1); render(); },
  calToday: () => { calMonth = new Date(); calMonth.setDate(1); render(); },
  calDay: d => daySheet(d.date),
  doodle: d => doodleSheet(d.date),
  goalUp: () => { localStorage.setItem('cf_goal', Math.min(50, goal() + 1)); render(); },
  goalDown: () => { localStorage.setItem('cf_goal', Math.max(1, goal() - 1)); render(); },
  export: () => exportData(),
  reset: async () => {
    if (!(await askConfirm('Erase ALL moves, sets and doodles?', 'Yes, erase all'))) return;
    for (const n of ['exercises', 'logs', 'days']) await dbClear(n);
    Object.keys(mediaURLs).forEach(dropURL);
    await loadAll(); changed(); toast('All clean 🧼');
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && acts[el.dataset.act]) acts[el.dataset.act](el.dataset, el, e);
});
document.addEventListener('change', e => {
  if (e.target.id === 'importFile' && e.target.files[0]) { importData(e.target.files[0]); e.target.value = ''; }
});

/* ---------- boot ---------- */
async function loadAll() {
  exercises = await dbAll('exercises');
  logs = await dbAll('logs');
  days = {};
  (await dbAll('days')).forEach(d => days[d.date] = d);
}
(async () => {
  paintBg();
  try {
    db = await openDB();
    await loadAll();
  } catch (err) {
    app.innerHTML = `<div class="card empty"><h3>Oops 😿</h3><p class="muted">Storage isn't available here, so CuteFit can't save anything.</p></div>`;
    return;
  }
  render();
})();

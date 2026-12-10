/* Conto — spese di famiglia. Nessun backend: i dati stanno nel localStorage del browser. */
'use strict';

const APP_VERSION = '1.0.0';
const STORAGE_KEY = 'conto.data.v1';

// ---------- Utilità ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const fmt = (cents) => euro.format(cents / 100);
const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const pad = (n) => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const normTag = (t) => t.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase();

function parseAmount(str) {
  if (typeof str !== 'string') return NaN;
  let s = str.replace(/[€\s]/g, '');
  // "1.234,56" -> "1234.56"; "12,5" -> "12.5"; "12.50" -> "12.50"
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
const centsToInput = (c) => (c / 100).toFixed(2).replace('.', ',');

function formatDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const t = todayISO();
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  const yISO = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;
  if (iso === t) return 'Oggi';
  if (iso === yISO) return 'Ieri';
  return date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: y === new Date().getFullYear() ? undefined : 'numeric' });
}

// ---------- Dati ----------
const DEFAULT_CATEGORIES = [
  ['Spesa alimentare', '🛒', 'out'], ['Casa', '🏠', 'out'], ['Bollette', '💡', 'out'], ['Trasporti', '🚗', 'out'],
  ['Salute', '💊', 'out'], ['Scuola', '🎒', 'out'], ['Abbigliamento', '👕', 'out'], ['Ristoranti', '🍕', 'out'],
  ['Svago', '🎉', 'out'], ['Animali', '🐾', 'out'], ['Regali', '🎁', 'out'], ['Altro', '📦', 'out'],
  ['Stipendio', '💼', 'in'], ['Pensione', '🧓', 'in'], ['Rimborsi', '↩️', 'in'], ['Regali ricevuti', '🎁', 'in'], ['Altre entrate', '💰', 'in'],
].map(([name, icon, type]) => ({ id: uid(), name, icon, type }));

function emptyData() {
  return { version: 1, transactions: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), folders: [], settings: { lastBackup: null, hintDismissed: false } };
}

function validateData(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.transactions) || !Array.isArray(d.categories) || !Array.isArray(d.folders)) {
    throw new Error('File non valido: mancano movimenti, categorie o cartelle.');
  }
  d.settings = { lastBackup: null, hintDismissed: false, ...(d.settings || {}) };
  d.transactions = d.transactions.filter((t) => t && t.id && Number.isFinite(t.amount) && t.date).map((t) => ({
    id: String(t.id), type: t.type === 'in' ? 'in' : 'out', amount: Math.abs(Math.round(t.amount)), date: String(t.date).slice(0, 10),
    description: String(t.description || ''), categoryId: t.categoryId || null, folderId: t.folderId || null,
    tags: Array.isArray(t.tags) ? [...new Set(t.tags.map(String).map(normTag).filter(Boolean))] : [],
    createdAt: t.createdAt || Date.now(),
  }));
  d.categories = d.categories.filter((c) => c && c.id && c.name).map((c) => ({ id: String(c.id), name: String(c.name), icon: c.icon || '📦', type: c.type === 'in' ? 'in' : 'out' }));
  d.folders = d.folders.filter((f) => f && f.id && f.name).map((f) => ({ id: String(f.id), name: String(f.name) }));
  d.version = 1;
  return d;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return validateData(JSON.parse(raw));
  } catch (e) { console.error(e); }
  return emptyData();
}
let data = load();
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
  catch (e) { toast('Impossibile salvare: spazio esaurito?'); console.error(e); }
}

const catById = (id) => data.categories.find((c) => c.id === id);
const folderById = (id) => data.folders.find((f) => f.id === id);
function allTags() {
  const counts = new Map();
  data.transactions.forEach((t) => t.tags.forEach((g) => counts.set(g, (counts.get(g) || 0) + 1)));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// ---------- Stato UI ----------
const now = new Date();
const state = {
  tab: 'movimenti',
  period: { mode: 'month', y: now.getFullYear(), m: now.getMonth() }, // mode: month | year | all
  folder: 'all', // all | none | <id>
  category: null,
  tag: null,
  search: '',
};

function inPeriod(t) {
  const p = state.period;
  if (p.mode === 'all') return true;
  const [y, m] = t.date.split('-').map(Number);
  if (p.mode === 'year') return y === p.y;
  return y === p.y && m - 1 === p.m;
}
function periodLabel() {
  const p = state.period;
  if (p.mode === 'all') return 'Tutti i movimenti';
  if (p.mode === 'year') return `Anno ${p.y}`;
  return `${MONTHS[p.m]} ${p.y}`;
}
function shiftPeriod(delta) {
  const p = state.period;
  if (p.mode === 'all') return;
  if (p.mode === 'year') p.y += delta;
  else { p.m += delta; if (p.m < 0) { p.m = 11; p.y--; } if (p.m > 11) { p.m = 0; p.y++; } }
  render();
}

function filtered() {
  const q = state.search.trim().toLowerCase();
  return data.transactions.filter((t) => {
    if (!inPeriod(t)) return false;
    if (state.folder === 'none' && t.folderId) return false;
    if (state.folder !== 'all' && state.folder !== 'none' && t.folderId !== state.folder) return false;
    if (state.category && t.categoryId !== state.category) return false;
    if (state.tag && !t.tags.includes(state.tag)) return false;
    if (q) {
      const c = catById(t.categoryId);
      const f = folderById(t.folderId);
      const hay = [t.description, c?.name, f?.name, ...t.tags, centsToInput(t.amount)].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => (b.date.localeCompare(a.date)) || (b.createdAt - a.createdAt));
}
function totals(list) {
  let inc = 0, out = 0;
  list.forEach((t) => (t.type === 'in' ? (inc += t.amount) : (out += t.amount)));
  return { inc, out, bal: inc - out };
}

// ---------- Render ----------
function render() {
  $$('.view').forEach((v) => (v.hidden = v.dataset.view !== state.tab));
  $$('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  $('#month-label').textContent = periodLabel();
  $('#month-label-2').textContent = periodLabel();
  const showArrows = state.period.mode !== 'all';
  ['#month-prev', '#month-next', '#month-prev-2', '#month-next-2'].forEach((s) => ($(s).style.visibility = showArrows ? 'visible' : 'hidden'));
  if (state.tab === 'movimenti') renderMovimenti();
  if (state.tab === 'riepilogo') renderRiepilogo();
  if (state.tab === 'cartelle') renderCartelle();
  if (state.tab === 'altro') renderAltro();
}

function renderMovimenti() {
  const list = filtered();
  const tot = totals(list);
  $('#summary').innerHTML = `
    <div class="stat in"><div class="label">Entrate</div><div class="value">${fmt(tot.inc)}</div></div>
    <div class="stat out"><div class="label">Uscite</div><div class="value">${fmt(tot.out)}</div></div>
    <div class="stat"><div class="label">Saldo</div><div class="value">${fmt(tot.bal)}</div></div>`;

  const chips = [['all', 'Tutte'], ['none', 'Senza cartella'], ...data.folders.map((f) => [f.id, '🗂️ ' + f.name])];
  $('#folder-chips').innerHTML = chips.map(([id, name]) => `<button class="chip ${state.folder === id ? 'active' : ''}" data-folder="${esc(id)}">${esc(name)}</button>`).join('');

  const active = [];
  if (state.category) { const c = catById(state.category); active.push(`<button class="chip" data-clear="category">${esc(c ? c.icon + ' ' + c.name : 'Categoria')} ✕</button>`); }
  if (state.tag) active.push(`<button class="chip" data-clear="tag">#${esc(state.tag)} ✕</button>`);
  $('#active-filters').innerHTML = active.join('');

  $('#swipe-hint').hidden = data.settings.hintDismissed || data.transactions.length === 0;

  const ul = $('#tx-list');
  if (!list.length) {
    const none = data.transactions.length === 0;
    ul.innerHTML = `<li class="empty"><div class="big">${none ? '👛' : '🔍'}</div>${none ? 'Nessun movimento ancora.<br>Tocca <b>+</b> per aggiungere la prima spesa.' : 'Nessun movimento per questi filtri.'}</li>`;
    return;
  }
  const byDay = new Map();
  list.forEach((t) => { if (!byDay.has(t.date)) byDay.set(t.date, []); byDay.get(t.date).push(t); });
  let html = '';
  for (const [day, items] of byDay) {
    const dt = totals(items);
    html += `<li class="day-header"><span>${esc(formatDay(day))}</span><span>${dt.bal >= 0 ? '+' : ''}${fmt(dt.bal)}</span></li>`;
    html += `<li><ul class="tx-group tx-list">${items.map(txHTML).join('')}</ul></li>`;
  }
  ul.innerHTML = html;
}

function txHTML(t) {
  const c = catById(t.categoryId);
  const f = folderById(t.folderId);
  const title = t.description || c?.name || (t.type === 'in' ? 'Entrata' : 'Uscita');
  const meta = [];
  if (t.description && c) meta.push(`<span>${esc(c.name)}</span>`);
  if (!c) meta.push('<span>Senza categoria</span>');
  if (f) meta.push(`<span class="folder-badge">🗂️ ${esc(f.name)}</span>`);
  t.tags.forEach((g) => meta.push(`<span class="tag">#${esc(g)}</span>`));
  return `<li class="tx" data-id="${esc(t.id)}">
    <div class="tx-bg"><span class="left">🗂️ Sposta</span><span class="right">Elimina 🗑️</span></div>
    <div class="tx-row">
      <div class="tx-icon">${esc(c?.icon || (t.type === 'in' ? '💰' : '📦'))}</div>
      <div class="tx-main"><div class="tx-title">${esc(title)}</div><div class="tx-meta">${meta.join('')}</div></div>
      <div class="tx-amount ${t.type}">${t.type === 'in' ? '+' : '−'}${fmt(t.amount)}</div>
    </div></li>`;
}

function barsHTML(rows, cls, base) {
  // base: totale su cui calcolare la percentuale (per i tag è il totale uscite, perché un movimento può avere più tag)
  const total = base || rows.reduce((s, r) => s + r.value, 0);
  if (!total) return '<p class="footnote">Nessun dato.</p>';
  const max = Math.max(...rows.map((r) => r.value));
  return rows.map((r) => `
    <div class="bar-row" ${r.attr || ''}>
      <span class="name">${esc(r.label)}</span>
      <span class="val">${fmt(r.value)}<span class="pct">${Math.round((r.value / total) * 100)}%</span></span>
      <div class="bar ${cls}" title="${esc(r.label)}: ${fmt(r.value)}"><div style="width:${Math.max(2, (r.value / max) * 100)}%"></div></div>
    </div>`).join('');
}

function renderRiepilogo() {
  const list = data.transactions.filter(inPeriod);
  const tot = totals(list);
  const group = (type, keyFn, labelFn) => {
    const m = new Map();
    list.filter((t) => t.type === type).forEach((t) => { const k = keyFn(t); m.set(k, (m.get(k) || 0) + t.amount); });
    return [...m.entries()].map(([k, v]) => ({ key: k, label: labelFn(k), value: v })).sort((a, b) => b.value - a.value);
  };
  const catLabel = (id) => { const c = catById(id); return c ? `${c.icon} ${c.name}` : 'Senza categoria'; };
  const outCats = group('out', (t) => t.categoryId, catLabel).map((r) => ({ ...r, attr: r.key ? `data-goto-cat="${esc(r.key)}"` : '' }));
  const inCats = group('in', (t) => t.categoryId, catLabel).map((r) => ({ ...r, attr: r.key ? `data-goto-cat="${esc(r.key)}"` : '' }));
  const folders = group('out', (t) => t.folderId || '', (id) => (id ? '🗂️ ' + (folderById(id)?.name || '?') : 'Senza cartella'));
  const tagMap = new Map();
  list.filter((t) => t.type === 'out').forEach((t) => t.tags.forEach((g) => tagMap.set(g, (tagMap.get(g) || 0) + t.amount)));
  const tags = [...tagMap.entries()].map(([k, v]) => ({ label: '#' + k, value: v, attr: `data-goto-tag="${esc(k)}"` })).sort((a, b) => b.value - a.value).slice(0, 10);

  $('#report').innerHTML = `
    <div class="summary">
      <div class="stat in"><div class="label">Entrate</div><div class="value">${fmt(tot.inc)}</div></div>
      <div class="stat out"><div class="label">Uscite</div><div class="value">${fmt(tot.out)}</div></div>
      <div class="stat"><div class="label">Saldo</div><div class="value">${fmt(tot.bal)}</div></div>
    </div>
    <div class="card"><h3>Uscite per categoria</h3>${barsHTML(outCats, 'out')}</div>
    <div class="card"><h3>Entrate per categoria</h3>${barsHTML(inCats, 'in')}</div>
    <div class="card"><h3>Uscite per cartella</h3>${barsHTML(folders, '')}</div>
    <div class="card"><h3>Uscite per tag</h3>${tags.length ? barsHTML(tags, '', tot.out) : '<p class="footnote">Nessun tag usato in questo periodo.</p>'}</div>
    <p class="footnote">Tocca una categoria o un tag per vedere i movimenti.</p>`;
}

function renderCartelle() {
  const ul = $('#folder-list');
  const count = (id) => data.transactions.filter((t) => (id ? t.folderId === id : !t.folderId));
  const row = (id, name) => {
    const items = count(id);
    const tot = totals(items);
    return `<li class="clickable" data-open-folder="${esc(id || 'none')}">
      <span>🗂️</span><span class="grow">${esc(name)}</span>
      <span class="sub">${items.length} · ${fmt(tot.bal)}</span>
      ${id ? `<span class="actions"><button data-rename-folder="${esc(id)}">Rinomina</button><button class="del" data-del-folder="${esc(id)}">Elimina</button></span>` : ''}
    </li>`;
  };
  ul.innerHTML = data.folders.map((f) => row(f.id, f.name)).join('') + row(null, 'Senza cartella');
}

function renderAltro() {
  const used = (id) => data.transactions.filter((t) => t.categoryId === id).length;
  const catRow = (c) => `<li><span>${esc(c.icon)}</span><span class="grow">${esc(c.name)}</span><span class="sub">${used(c.id)}</span>
    <span class="actions"><button data-edit-cat="${esc(c.id)}">Modifica</button><button class="del" data-del-cat="${esc(c.id)}">Elimina</button></span></li>`;
  $('#cat-list-out').innerHTML = data.categories.filter((c) => c.type === 'out').map(catRow).join('');
  $('#cat-list-in').innerHTML = data.categories.filter((c) => c.type === 'in').map(catRow).join('');
  const tags = allTags();
  $('#tag-list').innerHTML = tags.length
    ? tags.map(([g, n]) => `<li><span class="grow tag">#${esc(g)}</span><span class="sub">${n}</span>
        <span class="actions"><button data-rename-tag="${esc(g)}">Rinomina</button><button class="del" data-del-tag="${esc(g)}">Elimina</button></span></li>`).join('')
    : '<li><span class="grow sub">I tag che aggiungi ai movimenti compaiono qui.</span></li>';
  const lb = data.settings.lastBackup;
  $('#last-backup').textContent = lb ? `Ultimo backup: ${new Date(lb).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' })}` : 'Non hai ancora fatto nessun backup.';
  $('#app-version').textContent = APP_VERSION;
}

// ---------- Sheet (finestre dal basso) ----------
let sheetOnClose = null;
function openSheet(html, onClose) {
  const sheet = $('#sheet');
  // Contenitore nuovo a ogni apertura: così i listener dello sheet precedente spariscono con lui
  const inner = document.createElement('div');
  inner.innerHTML = `<div class="grabber"></div>${html}`;
  sheet.replaceChildren(inner);
  sheet.hidden = false;
  $('#toast').hidden = true;
  $('#backdrop').hidden = false;
  sheet.scrollTop = 0;
  sheetOnClose = onClose || null;
  document.body.style.overflow = 'hidden';
  return inner;
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#backdrop').hidden = true;
  $('#sheet').innerHTML = '';
  document.body.style.overflow = '';
  const cb = sheetOnClose; sheetOnClose = null;
  if (cb) cb();
}
$('#backdrop').addEventListener('click', closeSheet);

function askText({ title, value = '', placeholder = '', ok = 'Salva', emoji = null }) {
  return new Promise((resolve) => {
    let result = null;
    const emojis = ['🛒', '🏠', '💡', '🚗', '⛽', '💊', '🎒', '👕', '🍕', '☕', '🎉', '🐾', '🎁', '📦', '💼', '💰', '↩️', '🧓', '✈️', '📱', '💳', '🏦', '🧾', '🛠️', '👶', '⚽', '📚', '🏥', '🚌', '🍷'];
    let chosen = emoji;
    const s = openSheet(`
      <div class="sheet-head"><button data-act="cancel">Annulla</button><h2>${esc(title)}</h2><button class="primary" data-act="ok">${esc(ok)}</button></div>
      ${emoji !== null ? `<div class="emoji-row">${emojis.map((e) => `<button data-emoji="${e}" class="${e === emoji ? 'active' : ''}">${e}</button>`).join('')}</div>` : ''}
      <input class="text-field" id="ask-input" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" enterkeyhint="done">
    `, () => resolve(result));
    const input = $('#ask-input', s);
    setTimeout(() => input.focus(), 50);
    const submit = () => { const v = input.value.trim(); if (!v) { input.focus(); return; } result = emoji !== null ? { text: v, emoji: chosen } : v; closeSheet(); };
    s.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'cancel') closeSheet();
      if (b.dataset.act === 'ok') submit();
      if (b.dataset.emoji) { chosen = b.dataset.emoji; $$('[data-emoji]', s).forEach((x) => x.classList.toggle('active', x === b)); }
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  });
}

function askConfirm({ title, message, ok = 'Conferma', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const s = openSheet(`
      <div class="sheet-head"><h2>${esc(title)}</h2></div>
      ${message ? `<p class="lead">${esc(message)}</p>` : ''}
      <button class="big-btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(ok)}</button>
      <button class="big-btn" data-act="cancel">Annulla</button>`, () => resolve(result));
    s.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'ok') { result = true; closeSheet(); }
      if (b.dataset.act === 'cancel') closeSheet();
    });
  });
}

let toastTimer = null;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action.label)}</button>` : ''}`;
  el.hidden = false;
  if (action) $('button', el).onclick = () => { el.hidden = true; action.run(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), action ? 5000 : 2500);
}

// ---------- Creazione rapida di cartelle e categorie ----------
async function createFolder() {
  const name = await askText({ title: 'Nuova cartella', placeholder: 'Es. Vacanze 2026, Casa al mare' });
  if (!name) return null;
  const existing = data.folders.find((f) => f.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  const f = { id: uid(), name };
  data.folders.push(f); save();
  return f.id;
}
async function createCategory(type) {
  const r = await askText({ title: type === 'in' ? 'Nuova categoria di entrata' : 'Nuova categoria di uscita', placeholder: 'Nome categoria', emoji: type === 'in' ? '💰' : '📦' });
  if (!r) return null;
  const c = { id: uid(), name: r.text, icon: r.emoji, type };
  data.categories.push(c); save();
  return c.id;
}

// ---------- Editor dei tag (riutilizzato) ----------
function mountTagEditor(container, tags) {
  const draw = () => {
    const suggestions = allTags().map(([g]) => g).filter((g) => !tags.includes(g)).slice(0, 12);
    container.innerHTML = `
      <div class="field tags-field"><label>Tag</label>
        <div class="tags-box">
          ${tags.map((g) => `<span class="tag-chip">#${esc(g)}<button type="button" data-rm-tag="${esc(g)}" aria-label="Rimuovi">✕</button></span>`).join('')}
          <input type="text" class="tag-input" placeholder="${tags.length ? '' : 'Aggiungi tag…'}" autocomplete="off" autocapitalize="none" enterkeyhint="done">
        </div>
      </div>
      <div class="suggestions">${suggestions.map((g) => `<button type="button" data-add-tag="${esc(g)}">#${esc(g)}</button>`).join('')}</div>`;
  };
  const add = (raw) => {
    raw.split(',').map(normTag).filter(Boolean).forEach((g) => { if (!tags.includes(g)) tags.push(g); });
  };
  container.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm-tag]');
    const ad = e.target.closest('[data-add-tag]');
    if (rm) { tags.splice(tags.indexOf(rm.dataset.rmTag), 1); draw(); }
    if (ad) { add(ad.dataset.addTag); draw(); }
  });
  container.addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('tag-input')) return;
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (e.target.value.trim()) { add(e.target.value); draw(); $('.tag-input', container).focus(); }
    } else if (e.key === 'Backspace' && !e.target.value && tags.length) { tags.pop(); draw(); $('.tag-input', container).focus(); }
  });
  container.addEventListener('focusout', (e) => {
    if (e.target.classList.contains('tag-input') && e.target.value.trim()) { add(e.target.value); e.target.value = ''; setTimeout(draw, 0); }
  });
  draw();
  // Restituisce una funzione che consegna anche il testo non ancora confermato
  return () => { const i = $('.tag-input', container); if (i && i.value.trim()) add(i.value); return tags; };
}

function categoryOptions(type, selected) {
  const cats = data.categories.filter((c) => c.type === type);
  return `<option value="">Senza categoria</option>` +
    cats.map((c) => `<option value="${esc(c.id)}" ${c.id === selected ? 'selected' : ''}>${esc(c.icon + ' ' + c.name)}</option>`).join('') +
    `<option value="__new">＋ Nuova categoria…</option>`;
}
function folderOptions(selected) {
  return `<option value="">Nessuna cartella</option>` +
    data.folders.map((f) => `<option value="${esc(f.id)}" ${f.id === selected ? 'selected' : ''}>${esc(f.name)}</option>`).join('') +
    `<option value="__new">＋ Nuova cartella…</option>`;
}

// Le select con "Nuova…" aprono un secondo sheet: salviamo lo stato del form e lo riapriamo.
async function handleNewInSelect(select, draft, reopen) {
  if (select.value !== '__new') return false;
  const isCat = select.name === 'category';
  draft.collect();
  const id = isCat ? await createCategory(draft.t.type) : await createFolder();
  if (isCat) draft.t.categoryId = id || draft.t.categoryId; else draft.t.folderId = id || draft.t.folderId;
  reopen(draft.t);
  return true;
}

// ---------- Nuovo / modifica movimento ----------
function openEditor(existing) {
  const t = existing ? { ...existing, tags: [...existing.tags] } : {
    id: null, type: 'out', amount: 0, date: todayISO(), description: '',
    categoryId: null, tags: state.tag ? [state.tag] : [],
    folderId: state.folder !== 'all' && state.folder !== 'none' ? state.folder : null,
  };
  renderEditor(t, !!existing);
}

function renderEditor(t, isEdit) {
  const s = openSheet(`
    <div class="sheet-head"><button data-act="cancel">Annulla</button><h2>${isEdit ? 'Modifica' : 'Nuovo movimento'}</h2><button class="primary" data-act="save">Salva</button></div>
    <div class="segmented">
      <button type="button" data-type="out" class="${t.type === 'out' ? 'active' : ''}">Uscita</button>
      <button type="button" data-type="in" class="${t.type === 'in' ? 'active' : ''}">Entrata</button>
    </div>
    <input class="amount-input" id="f-amount" inputmode="decimal" placeholder="0,00 €" value="${t.amount ? centsToInput(t.amount) : ''}" autocomplete="off">
    <div class="form">
      <div class="field"><label for="f-desc">Descrizione</label><input id="f-desc" value="${esc(t.description)}" placeholder="Es. Spesa Esselunga" autocomplete="off" enterkeyhint="done"></div>
      <div class="field"><label for="f-date">Data</label><input id="f-date" type="date" value="${esc(t.date)}"></div>
      <div class="field"><label for="f-cat">Categoria</label><select id="f-cat" name="category">${categoryOptions(t.type, t.categoryId)}</select></div>
      <div class="field"><label for="f-folder">Cartella</label><select id="f-folder" name="folder">${folderOptions(t.folderId)}</select></div>
      <div id="f-tags"></div>
    </div>
    ${isEdit ? '<button class="big-btn danger" data-act="delete">Elimina movimento</button>' : ''}
  `);
  const getTags = mountTagEditor($('#f-tags', s), t.tags);
  const draft = {
    t,
    collect() {
      const a = parseAmount($('#f-amount', s).value);
      t.amount = Number.isFinite(a) ? Math.abs(a) : 0;
      t.description = $('#f-desc', s).value.trim();
      t.date = $('#f-date', s).value || todayISO();
      const c = $('#f-cat', s).value; if (c !== '__new') t.categoryId = c || null;
      const f = $('#f-folder', s).value; if (f !== '__new') t.folderId = f || null;
      t.tags = getTags();
    },
  };
  if (!isEdit) setTimeout(() => $('#f-amount', s).focus(), 80);

  s.addEventListener('change', (e) => {
    if (e.target.matches('select')) handleNewInSelect(e.target, draft, (nt) => renderEditor(nt, isEdit));
  });
  s.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.type) {
      draft.collect();
      if (t.type !== b.dataset.type) { t.type = b.dataset.type; const c = catById(t.categoryId); if (c && c.type !== t.type) t.categoryId = null; }
      $$('.segmented button', s).forEach((x) => x.classList.toggle('active', x === b));
      $('#f-cat', s).innerHTML = categoryOptions(t.type, t.categoryId);
    }
    if (b.dataset.act === 'cancel') closeSheet();
    if (b.dataset.act === 'delete') { closeSheet(); deleteTx(t.id); }
    if (b.dataset.act === 'save') {
      draft.collect();
      if (!t.amount) { toast('Inserisci un importo'); $('#f-amount', s).focus(); return; }
      if (isEdit) {
        const i = data.transactions.findIndex((x) => x.id === t.id);
        if (i >= 0) data.transactions[i] = { ...data.transactions[i], ...t };
      } else {
        data.transactions.push({ ...t, id: uid(), createdAt: Date.now() });
      }
      save(); closeSheet();
      // Porta la vista sul mese del movimento appena salvato
      const [y, m] = t.date.split('-').map(Number);
      if (state.period.mode === 'month' && (state.period.y !== y || state.period.m !== m - 1)) state.period = { mode: 'month', y, m: m - 1 };
      render();
      toast(isEdit ? 'Movimento aggiornato' : 'Movimento aggiunto');
    }
  });
}

// ---------- Swipe a destra: cartella, categoria, tag ----------
function openMoveSheet(id) {
  const orig = data.transactions.find((x) => x.id === id);
  if (!orig) return;
  renderMoveSheet({ ...orig, tags: [...orig.tags] });
}
function renderMoveSheet(t) {
  const s = openSheet(`
    <div class="sheet-head"><button data-act="cancel">Annulla</button><h2>Dove la metto?</h2><button class="primary" data-act="save">Salva</button></div>
    <p class="lead">${esc(t.description || catById(t.categoryId)?.name || 'Movimento')} · ${t.type === 'in' ? '+' : '−'}${fmt(t.amount)}</p>
    <h2 class="section-title">In quale cartella</h2>
    <ul class="pick-list" id="m-folders">
      ${[{ id: '', name: 'Nessuna cartella' }, ...data.folders].map((f) => `<li><button data-folder-pick="${esc(f.id)}" class="${(t.folderId || '') === f.id ? 'active' : ''}"><span>${f.id ? '🗂️ ' : ''}${esc(f.name)}</span><span>${(t.folderId || '') === f.id ? '✓' : ''}</span></button></li>`).join('')}
      <li><button data-act="new-folder"><span style="color:var(--accent)">＋ Crea nuova cartella</span><span></span></button></li>
    </ul>
    <h2 class="section-title">In quale categoria</h2>
    <div class="form"><div class="field"><label for="m-cat">Categoria</label><select id="m-cat" name="category">${categoryOptions(t.type, t.categoryId)}</select></div></div>
    <h2 class="section-title">Con quale tag</h2>
    <div class="form" id="m-tags"></div>
  `);
  const getTags = mountTagEditor($('#m-tags', s), t.tags);
  const draft = { t, collect() { const c = $('#m-cat', s).value; if (c !== '__new') t.categoryId = c || null; t.tags = getTags(); } };
  s.addEventListener('change', (e) => { if (e.target.matches('select')) handleNewInSelect(e.target, draft, renderMoveSheet); });
  s.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.folderPick !== undefined) {
      t.folderId = b.dataset.folderPick || null;
      $$('[data-folder-pick]', s).forEach((x) => { const on = x === b; x.classList.toggle('active', on); x.lastElementChild.textContent = on ? '✓' : ''; });
    }
    if (b.dataset.act === 'new-folder') { draft.collect(); const id = await createFolder(); if (id) t.folderId = id; renderMoveSheet(t); }
    if (b.dataset.act === 'cancel') closeSheet();
    if (b.dataset.act === 'save') {
      draft.collect();
      const i = data.transactions.findIndex((x) => x.id === t.id);
      if (i >= 0) data.transactions[i] = { ...data.transactions[i], folderId: t.folderId, categoryId: t.categoryId, tags: t.tags };
      save(); closeSheet(); render();
      const f = folderById(t.folderId);
      toast(f ? `Spostato in “${f.name}”` : 'Movimento aggiornato');
    }
  });
}

// ---------- Eliminazione con annulla ----------
function deleteTx(id) {
  const i = data.transactions.findIndex((x) => x.id === id);
  if (i < 0) return;
  const [removed] = data.transactions.splice(i, 1);
  save(); render();
  toast('Movimento eliminato', { label: 'Annulla', run: () => { data.transactions.push(removed); save(); render(); } });
}

// ---------- Gesti di swipe ----------
(function setupSwipe() {
  const list = $('#tx-list');
  const THRESHOLD = 90;
  let cur = null; // { li, row, x0, y0, dx, swiping, id }
  let suppressClick = false;

  const reset = (row) => {
    row.classList.add('animating');
    row.style.transform = '';
    setTimeout(() => { row.classList.remove('animating'); row.closest('.tx')?.classList.remove('swipe-left', 'swipe-right'); }, 230);
  };

  list.addEventListener('pointerdown', (e) => {
    const row = e.target.closest('.tx-row');
    if (!row || (e.pointerType === 'mouse' && e.button !== 0)) return;
    cur = { li: row.closest('.tx'), row, x0: e.clientX, y0: e.clientY, dx: 0, swiping: false, pid: e.pointerId };
  });
  list.addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== cur.pid) return;
    const dx = e.clientX - cur.x0, dy = e.clientY - cur.y0;
    if (!cur.swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { cur = null; return; } // scroll verticale
      if (Math.abs(dx) > 10) { cur.swiping = true; try { cur.row.setPointerCapture(e.pointerId); } catch (_) {} }
      else return;
    }
    e.preventDefault();
    cur.dx = dx;
    cur.row.style.transform = `translateX(${dx}px)`;
    cur.li.classList.toggle('swipe-right', dx > 0);
    cur.li.classList.toggle('swipe-left', dx < 0);
  });
  const end = (e) => {
    if (!cur || e.pointerId !== cur.pid) return;
    const { li, row, dx, swiping } = cur;
    cur = null;
    if (!swiping) return;
    suppressClick = true; setTimeout(() => (suppressClick = false), 50);
    const id = li.dataset.id;
    dismissHint();
    if (dx <= -THRESHOLD) {
      row.classList.add('animating');
      row.style.transform = `translateX(-${li.offsetWidth}px)`;
      setTimeout(() => deleteTx(id), 200);
    } else if (dx >= THRESHOLD) {
      reset(row);
      openMoveSheet(id);
    } else reset(row);
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', (e) => { if (cur && cur.swiping) { const r = cur.row; cur = null; reset(r); } else end(e); });

  list.addEventListener('click', (e) => {
    if (suppressClick) return;
    const li = e.target.closest('.tx');
    if (li) { const t = data.transactions.find((x) => x.id === li.dataset.id); if (t) openEditor(t); }
  });
})();
function dismissHint() { if (!data.settings.hintDismissed) { data.settings.hintDismissed = true; save(); $('#swipe-hint').hidden = true; } }

// ---------- Backup ----------
function backupFile() {
  const d = new Date();
  const name = `conto-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
  const json = JSON.stringify({ app: 'conto', exportedAt: d.toISOString(), ...data }, null, 2);
  return new File([json], name, { type: 'application/json' });
}
function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function markBackup() { data.settings.lastBackup = new Date().toISOString(); save(); render(); }

function openBackupSheet() {
  const s = openSheet(`
    <div class="sheet-head"><h2>Dove vuoi salvare il backup?</h2></div>
    <p class="lead">Il backup è un file con tutti i movimenti, le categorie, i tag e le cartelle.</p>
    <button class="big-btn primary" data-dest="icloud">☁️ Su iCloud Drive<small>Nel menu che si apre scegli “Salva su File” e poi la cartella iCloud Drive</small></button>
    <button class="big-btn" data-dest="iphone">📱 Su iPhone<small>Il file viene scaricato nell’app File (cartella Download)</small></button>
    <button class="big-btn" data-act="cancel">Annulla</button>`);
  s.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'cancel') return closeSheet();
    const dest = b.dataset.dest; if (!dest) return;
    const file = backupFile();
    closeSheet();
    if (dest === 'icloud') {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Backup Conto' });
          markBackup(); toast('Backup pronto: controlla che sia in iCloud Drive');
        } catch (err) { if (err.name !== 'AbortError') { downloadFile(file); markBackup(); toast('Condivisione non riuscita: file scaricato'); } }
      } else {
        downloadFile(file); markBackup();
        toast('Questo browser non apre il menu Condividi: file scaricato');
      }
    } else {
      downloadFile(file); markBackup(); toast('Backup salvato nella cartella Download');
    }
  });
}

async function restoreFromFile(file) {
  try {
    const text = await file.text();
    const parsed = validateData(JSON.parse(text));
    const ok = await askConfirm({
      title: 'Ripristinare il backup?',
      message: `Il file contiene ${parsed.transactions.length} movimenti, ${parsed.folders.length} cartelle e ${parsed.categories.length} categorie. I dati attuali su questo iPhone verranno sostituiti.`,
      ok: 'Ripristina', danger: true,
    });
    if (!ok) return;
    delete parsed.app; delete parsed.exportedAt;
    data = parsed; save();
    state.folder = 'all'; state.category = null; state.tag = null;
    render(); toast('Backup ripristinato');
  } catch (err) {
    console.error(err);
    toast(err.message.startsWith('File non valido') ? err.message : 'Impossibile leggere il file di backup');
  }
}

function exportCSV() {
  const rows = [['Data', 'Tipo', 'Importo', 'Descrizione', 'Categoria', 'Cartella', 'Tag']];
  [...data.transactions].sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => rows.push([
    t.date, t.type === 'in' ? 'Entrata' : 'Uscita', (t.type === 'in' ? '' : '-') + centsToInput(t.amount),
    t.description, catById(t.categoryId)?.name || '', folderById(t.folderId)?.name || '', t.tags.join(', '),
  ]));
  const csv = '﻿' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const file = new File([csv], `conto-movimenti-${todayISO()}.csv`, { type: 'text/csv' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
  else downloadFile(file);
}

// ---------- Eventi ----------
$('.tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  state.tab = b.dataset.tab; render(); window.scrollTo(0, 0);
});
['#month-prev', '#month-prev-2'].forEach((s) => $(s).addEventListener('click', () => shiftPeriod(-1)));
['#month-next', '#month-next-2'].forEach((s) => $(s).addEventListener('click', () => shiftPeriod(1)));
['#month-label', '#month-label-2'].forEach((sel) => $(sel).addEventListener('click', () => {
  const p = state.period;
  const s = openSheet(`
    <div class="sheet-head"><h2>Periodo</h2></div>
    <ul class="pick-list">
      <li><button data-p="month" class="${p.mode === 'month' ? 'active' : ''}"><span>Per mese</span><span>${p.mode === 'month' ? '✓' : ''}</span></button></li>
      <li><button data-p="year" class="${p.mode === 'year' ? 'active' : ''}"><span>Per anno</span><span>${p.mode === 'year' ? '✓' : ''}</span></button></li>
      <li><button data-p="all" class="${p.mode === 'all' ? 'active' : ''}"><span>Tutti i movimenti</span><span>${p.mode === 'all' ? '✓' : ''}</span></button></li>
      <li><button data-p="today"><span>Torna al mese corrente</span><span></span></button></li>
    </ul>`);
  s.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const d = new Date();
    const y = state.period.y ?? d.getFullYear(), m = state.period.m ?? d.getMonth();
    if (b.dataset.p === 'month') state.period = { mode: 'month', y, m };
    if (b.dataset.p === 'year') state.period = { mode: 'year', y, m };
    if (b.dataset.p === 'all') state.period = { mode: 'all', y, m };
    if (b.dataset.p === 'today') state.period = { mode: 'month', y: d.getFullYear(), m: d.getMonth() };
    closeSheet(); render();
  });
}));

$('#add-btn').addEventListener('click', () => openEditor(null));
$('#search').addEventListener('input', (e) => { state.search = e.target.value; renderMovimenti(); });
$('#folder-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-folder]'); if (b) { state.folder = b.dataset.folder; renderMovimenti(); } });
$('#active-filters').addEventListener('click', (e) => { const b = e.target.closest('[data-clear]'); if (b) { state[b.dataset.clear] = null; renderMovimenti(); } });

$('#report').addEventListener('click', (e) => {
  const c = e.target.closest('[data-goto-cat]'); const g = e.target.closest('[data-goto-tag]');
  if (!c && !g) return;
  state.category = c ? c.dataset.gotoCat : null;
  state.tag = g ? g.dataset.gotoTag : null;
  state.folder = 'all'; state.tab = 'movimenti'; render(); window.scrollTo(0, 0);
});

$('#new-folder-btn').addEventListener('click', async () => { if (await createFolder()) render(); });
$('#folder-list').addEventListener('click', async (e) => {
  const ren = e.target.closest('[data-rename-folder]');
  const del = e.target.closest('[data-del-folder]');
  const open = e.target.closest('[data-open-folder]');
  if (ren) {
    const f = folderById(ren.dataset.renameFolder);
    const name = await askText({ title: 'Rinomina cartella', value: f.name });
    if (name) { f.name = name; save(); render(); }
  } else if (del) {
    const f = folderById(del.dataset.delFolder);
    const n = data.transactions.filter((t) => t.folderId === f.id).length;
    const ok = await askConfirm({ title: `Eliminare “${f.name}”?`, message: n ? `I ${n} movimenti della cartella non verranno cancellati: resteranno senza cartella.` : '', ok: 'Elimina cartella', danger: true });
    if (ok) {
      data.transactions.forEach((t) => { if (t.folderId === f.id) t.folderId = null; });
      data.folders = data.folders.filter((x) => x.id !== f.id);
      if (state.folder === f.id) state.folder = 'all';
      save(); render();
    }
  } else if (open) {
    state.folder = open.dataset.openFolder; state.category = null; state.tag = null;
    state.period = { ...state.period, mode: 'all' };
    state.tab = 'movimenti'; render(); window.scrollTo(0, 0);
  }
});

$('#view-altro').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.newCat) { if (await createCategory(b.dataset.newCat)) render(); }
  if (b.dataset.editCat) {
    const c = catById(b.dataset.editCat);
    const r = await askText({ title: 'Modifica categoria', value: c.name, emoji: c.icon });
    if (r) { c.name = r.text; c.icon = r.emoji; save(); render(); }
  }
  if (b.dataset.delCat) {
    const c = catById(b.dataset.delCat);
    const n = data.transactions.filter((t) => t.categoryId === c.id).length;
    const ok = await askConfirm({ title: `Eliminare “${c.name}”?`, message: n ? `${n} movimenti resteranno senza categoria.` : '', ok: 'Elimina categoria', danger: true });
    if (ok) {
      data.transactions.forEach((t) => { if (t.categoryId === c.id) t.categoryId = null; });
      data.categories = data.categories.filter((x) => x.id !== c.id);
      if (state.category === c.id) state.category = null;
      save(); render();
    }
  }
  if (b.dataset.renameTag) {
    const old = b.dataset.renameTag;
    const name = await askText({ title: 'Rinomina tag', value: old });
    const nt = name && normTag(name);
    if (nt && nt !== old) {
      data.transactions.forEach((t) => { if (t.tags.includes(old)) t.tags = [...new Set(t.tags.map((g) => (g === old ? nt : g)))]; });
      if (state.tag === old) state.tag = nt;
      save(); render();
    }
  }
  if (b.dataset.delTag) {
    const g = b.dataset.delTag;
    const ok = await askConfirm({ title: `Eliminare il tag #${g}?`, message: 'Il tag verrà tolto da tutti i movimenti. I movimenti restano.', ok: 'Elimina tag', danger: true });
    if (ok) { data.transactions.forEach((t) => (t.tags = t.tags.filter((x) => x !== g))); if (state.tag === g) state.tag = null; save(); render(); }
  }
  if (b.id === 'backup-btn') openBackupSheet();
  if (b.id === 'restore-btn') $('#restore-file').click();
  if (b.id === 'csv-btn') exportCSV();
  if (b.id === 'reset-btn') {
    const ok = await askConfirm({ title: 'Cancellare tutti i dati?', message: 'Movimenti, cartelle, tag e categorie personalizzate verranno eliminati da questo iPhone. Fai prima un backup se vuoi conservarli.', ok: 'Cancella tutto', danger: true });
    if (ok) { data = emptyData(); save(); Object.assign(state, { folder: 'all', category: null, tag: null, search: '' }); $('#search').value = ''; render(); toast('Dati cancellati'); }
  }
});
$('#restore-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreFromFile(f); });

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

// ---------- Avvio ----------
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e)));
}
render();

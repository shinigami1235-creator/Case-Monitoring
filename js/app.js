// Case Monitor: screens, routing and events.
import * as store from './store.js';
import { S } from './store.js';
import { esc, fmtDate, monthLabel, todayISO, daysBetween, fmtBytes, uid, exifDate, resize, saveBlob, isPhone } from './util.js';

const VERSION = '1.0.0';
const DEFAULT_INSTITUTION = 'Medical Skin Health Training Foundation, Inc.';
const TAGS = ['Before', 'During', 'After', 'Proof', 'Other'];
const $app = document.getElementById('app');

// ---------- icons ----------
const I = {
  tally: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  cases: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/></svg>',
  export: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>',
  settings: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  down: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  camera: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  image: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/></svg>',
};

// ---------- object URLs for thumbnails ----------
const urls = new Map();
function thumbURL(p) {
  if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.thumb || p.blob));
  return urls.get(p.id);
}
function dropURL(id) {
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
}

// ---------- small UI helpers ----------
function toast(msg, ms = 3200) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

// Returns the value of the pressed button, or null when dismissed.
function ask({ title, body = '', buttons }) {
  return new Promise(resolve => {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <h2 id="dlg-t">${esc(title)}</h2>${body ? `<div class="muted">${body}</div>` : ''}
      <div class="actions">${buttons.map((b, i) => `<button class="btn ${b.kind || 'secondary'}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
    const close = v => { scrim.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') close(null); };
    scrim.addEventListener('click', e => {
      if (e.target === scrim) return close(null);
      const b = e.target.closest('[data-i]');
      if (b) close(buttons[+b.dataset.i].value);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(scrim);
    scrim.querySelector('.btn:last-child').focus();
  });
}

function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  return { parts, q };
}

function shell(active, inner, { fab = true } = {}) {
  const p = store.program();
  const tabs = [['tally', 'Tally', I.tally], ['cases', 'Cases', I.cases], ['export', 'Export', I.export], ['settings', 'Settings', I.settings]];
  return `
  <header class="top">
    <img class="mark" src="assets/cygnus-swan.png" alt="">
    <span class="name">Case Monitor</span>
    ${p ? `<button class="prog" data-act="switch-program" aria-label="Program: ${esc(p.name)}. Switch program"><span>${esc(p.name)}</span>${I.down}</button>` : ''}
  </header>
  <nav class="nav" aria-label="Main">
    ${tabs.map(([k, label, icon]) => `<a href="#/${k}" ${active === k ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></a>`).join('')}
  </nav>
  <main id="main">${inner}</main>
  ${fab && p ? `<a class="btn primary fab" href="#/case/new">${I.plus}Log a case</a>` : ''}`;
}

// ---------- render ----------
let cleanup = null;
function render() {
  if (cleanup) { cleanup(); cleanup = null; }
  const { parts, q } = route();
  const needsSetup = !S.profile || !S.programs.length;
  if (needsSetup) return renderSetup();
  const [a, b, c] = parts;
  if (!a || a === 'tally') return renderTally();
  if (a === 'cases') return renderCases(q);
  if (a === 'case' && b === 'new') return renderCaseForm(null, q);
  if (a === 'case' && b && c === 'edit') return renderCaseForm(b);
  if (a === 'case' && b) return renderCase(b);
  if (a === 'export') return renderExport();
  if (a === 'settings') return renderSettings();
  if (a === 'program') return renderProgramForm(b === 'new' ? null : b);
  renderTally();
}

// ---------- setup ----------
function reqRowsHTML(rows) {
  const eg = ['Botulinum toxin', 'Dermal filler', 'Thread lift', 'Chemical peel', 'Laser resurfacing'];
  const start = document.querySelectorAll('.req-row').length;
  return rows.map((r, i) => `<div class="req-row" data-rid="${esc(r.id || '')}">
    <input type="text" class="rq-name" value="${esc(r.name)}" placeholder="${eg[(start + i) % eg.length]}" aria-label="Procedure">
    <input type="number" class="rq-target" value="${esc(r.target ?? '')}" min="1" inputmode="numeric" placeholder="10" aria-label="Cases needed">
    <button type="button" class="x" data-act="rm-req" aria-label="Remove">×</button></div>`).join('');
}

function readReqRows(root) {
  return [...root.querySelectorAll('.req-row')].map(row => ({
    id: row.dataset.rid || null,
    name: row.querySelector('.rq-name').value.trim(),
    target: parseInt(row.querySelector('.rq-target').value, 10),
    el: row,
  })).filter(r => r.name || !isNaN(r.target));
}

function validateReqs(rows, errEl) {
  document.querySelectorAll('.req-row input.invalid').forEach(i => i.classList.remove('invalid'));
  const bad = rows.find(r => !r.name || !(r.target > 0));
  if (bad) {
    if (!bad.name) bad.el.querySelector('.rq-name').classList.add('invalid');
    else bad.el.querySelector('.rq-target').classList.add('invalid');
    errEl.textContent = !bad.name ? 'Name the procedure on this row.' : `Set how many ${bad.name} cases are needed.`;
    return false;
  }
  const names = rows.map(r => r.name.toLowerCase());
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) { errEl.textContent = `${rows.find(r => r.name.toLowerCase() === dup).name} is listed twice.`; return false; }
  if (!rows.length) { errEl.textContent = 'Add at least one procedure.'; return false; }
  errEl.textContent = '';
  return true;
}

function renderSetup() {
  const hasProfile = !!S.profile;
  $app.innerHTML = `
  <div class="setup-hero">
    <img class="logo" src="assets/cygnus-logo.png" alt="Cygnus Solutions">
    <div class="partner"><span>in partnership with</span><img src="assets/mshtfi-seal.png" alt=""><div><b>Medical Skin Health</b>Training Foundation, Inc.</div></div>
  </div>
  <div class="setup-body">
    <form class="card" id="setup" novalidate>
      <h1>Case Monitor</h1>
      <p class="muted">Log each case with its photos as you finish it, and the app keeps count of what the program still needs. When the deadline comes, export everything in one file for your institution. Set up your name and program to start.</p>
      ${hasProfile ? '' : `<label class="field"><span class="label">Doctor's name</span>
        <input type="text" id="s-name" autocomplete="name" placeholder="Dr. Maria Santos">
        <span class="hint">Write it the way it should appear on your submissions.</span></label>`}
      <label class="field"><span class="label">Program</span>
        <input type="text" id="s-prog" placeholder="Diploma in Aesthetic Medicine">
        <span class="hint">What is the training program called?</span></label>
      <label class="field"><span class="label">Institution</span>
        <input type="text" id="s-inst" value="${esc(DEFAULT_INSTITUTION)}"></label>
      <label class="field"><span class="label">Submission deadline</span>
        <input type="date" id="s-dead">
        <span class="hint">Leave it blank if there is no date yet.</span></label>
      <div class="field"><span class="label">Required cases</span>
        <span class="hint" style="margin:0 0 8px">List each procedure and how many cases of it the program requires.</span>
        <div class="req-head"><span>Procedure</span><span>Cases needed</span><span></span></div>
        <div id="req-rows">${reqRowsHTML([{ name: '', target: '' }, { name: '', target: '' }])}</div>
        <button type="button" class="btn quiet" data-act="add-req">${I.plus}Add procedure</button>
        <span class="err" id="s-err"></span></div>
      <button class="btn primary block" type="submit">Start</button>
    </form>
    ${hasProfile ? '' : `<div class="card" style="margin-top:12px">
      <h3>Moving from your phone?</h3>
      <p class="muted" style="margin:4px 0 12px">Import the backup file from your phone and every case and photo comes with it.</p>
      <button class="btn secondary" data-act="import">Import a backup</button>
    </div>`}
  </div>`;
  const form = $app.querySelector('#setup');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const err = form.querySelector('#s-err');
    const name = hasProfile ? S.profile.name : form.querySelector('#s-name').value.trim();
    const progName = form.querySelector('#s-prog').value.trim();
    form.querySelectorAll('.invalid').forEach(i => i.classList.remove('invalid'));
    if (!name) { form.querySelector('#s-name').classList.add('invalid'); err.textContent = 'Add your name.'; form.querySelector('#s-name').focus(); return; }
    if (!progName) { form.querySelector('#s-prog').classList.add('invalid'); err.textContent = 'Add the program name.'; form.querySelector('#s-prog').focus(); return; }
    const rows = readReqRows(form);
    if (!validateReqs(rows, err)) return;
    if (!hasProfile) await store.saveProfile({ name });
    const p = await store.saveProgram({ name: progName, institution: form.querySelector('#s-inst').value.trim(), deadline: form.querySelector('#s-dead').value || '' }, rows);
    await store.setCurrentProgram(p.id);
    go('#/tally');
  });
}

// ---------- tally ----------
function ringSVG(frac) {
  const r = 38, c = 2 * Math.PI * r;
  const done = frac >= 1;
  return `<svg class="ring" viewBox="0 0 88 88" aria-hidden="true">
    <circle cx="44" cy="44" r="${r}" fill="none" stroke="#E4E8ED" stroke-width="8"/>
    <circle cx="44" cy="44" r="${r}" fill="none" stroke="${done ? '#0E6B4F' : '#14497A'}" stroke-width="8" stroke-linecap="round"
      stroke-dasharray="${(c * Math.min(1, frac)).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 44 44)"/>
    <text x="44" y="50" text-anchor="middle" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="18" fill="#1B222C">${Math.round(Math.min(1, frac) * 100)}%</text></svg>`;
}

function paceText(p, t) {
  if (!t.needed) return '';
  if (t.left === 0) return 'Every required case is done.';
  const s = t.left === 1 ? 'case' : 'cases';
  if (!p.deadline) return `${t.left} ${s} left. Add a deadline in Settings to see the pace you need.`;
  const days = daysBetween(todayISO(), p.deadline);
  if (days < 0) return `The deadline was ${fmtDate(p.deadline)} with ${t.left} ${s} still needed.`;
  if (days === 0) return `The deadline is today with ${t.left} ${s} still needed.`;
  const perWeek = t.left / (days / 7);
  const rate = perWeek >= 1 ? `about ${perWeek < 10 ? perWeek.toFixed(1).replace(/\.0$/, '') : Math.round(perWeek)} a week` : `about 1 every ${Math.round(days / t.left)} days`;
  return `${t.left} ${s} left and ${days} ${days === 1 ? 'day' : 'days'} until ${fmtDate(p.deadline)}, so ${rate}.`;
}

function backupBanner() {
  if (!S.cases.length) return '';
  const last = S.lastBackupAt;
  const days = last ? Math.floor((Date.now() - new Date(last)) / 86400000) : null;
  if (last && days < 14) return '';
  const msg = last ? `Last backup was ${days} days ago.` : 'No backup yet.';
  return `<div class="banner"><span>${msg}</span><button class="btn secondary small" data-act="backup">Back up</button></div>`;
}

function renderTally() {
  const p = store.program();
  const t = store.tally();
  const frac = t.needed ? t.counted / t.needed : 0;
  const rows = t.rows.map(r => {
    const complete = r.done >= r.needed;
    const extra = r.done - r.needed;
    return `<a class="req-item" href="#/cases?req=${r.req.id}">
      <div class="req-top"><span class="nm">${esc(r.req.name)}</span><span class="ct">${r.done} <small>/ ${r.needed}</small></span></div>
      <div class="bar ${complete ? 'done' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="${r.needed}" aria-valuenow="${Math.min(r.done, r.needed)}" aria-label="${esc(r.req.name)}"><i style="width:${Math.min(100, r.needed ? (r.done / r.needed) * 100 : 0)}%"></i></div>
      <div class="req-foot">${complete ? `<span class="ok">✓ Complete${extra > 0 ? `, ${extra} extra` : ''}</span>` : `<span>${r.left} left</span>`}<span>View cases</span></div>
    </a>`;
  }).join('');
  $app.innerHTML = shell('tally', `
    <div class="page-head"><div><h1>${esc(p.name)}</h1><div class="meta sub">${esc(p.institution || '')}${p.deadline ? ` · Due ${fmtDate(p.deadline)}` : ''}</div></div></div>
    ${backupBanner()}
    <div class="card">
      <div class="summary">${ringSVG(frac)}
        <div><div class="big">${t.counted} <span class="meta" style="font-size:17px">of ${t.needed}</span></div>
        <div class="muted">required cases done${t.logged > t.counted ? `, ${t.logged} logged in total` : ''}</div></div></div>
      ${t.needed ? `<div class="pace muted">${esc(paceText(p, t))}</div>` : ''}
    </div>
    <div class="section-title">By procedure</div>
    ${t.rows.length ? `<div class="req-list">${rows}</div>` : `<div class="card empty"><h2>No procedures yet</h2><p>Add the procedures this program requires and how many of each.</p><a class="btn primary" href="#/program/${p.id}">Add procedures</a></div>`}
    <div class="lockup"><img class="cy" src="assets/cygnus-logo.png" alt="Cygnus Solutions"><span class="sep"></span><img class="seal" src="assets/mshtfi-seal.png" alt=""><span>In partnership with<br>Medical Skin Health<br>Training Foundation, Inc.</span></div>
  `);
}

// ---------- cases list ----------
function caseTitle(c) {
  const r = S.requirements.find(x => x.id === c.requirementId);
  return `${r ? r.name : 'Procedure removed'} · Case ${store.caseNumber(c)}`;
}

function renderCases(q) {
  const reqs = store.reqsOf();
  const reqId = q.req || '';
  const sort = q.sort || 'new';
  const term = (q.q || '').toLowerCase();
  let list = store.casesOf().filter(c => !reqId || c.requirementId === reqId);
  if (term) {
    list = list.filter(c => [c.patient, c.area, c.notes, c.supervisor, ...(c.custom || []).map(f => f.value)].join(' ').toLowerCase().includes(term));
  }
  list.sort(store.byDate);
  if (sort === 'new') list.reverse();
  let lastMonth = '';
  const body = list.map(c => {
    const ph = store.photosOf(c.id);
    const m = monthLabel(c.date);
    const head = m !== lastMonth ? `${lastMonth ? '</div>' : ''}<div class="month">${m}</div><div class="case-list">` : '';
    lastMonth = m;
    return `${head}<a class="case-item" href="#/case/${c.id}">
      ${ph[0] ? `<img class="thumb" src="${thumbURL(ph[0])}" alt="" loading="lazy">` : `<span class="thumb">${I.image}</span>`}
      <div><div class="t">${esc(caseTitle(c))}</div>
      <div class="m">${fmtDate(c.date)}${c.patient ? ' · ' + esc(c.patient) : ''} · ${ph.length} ${ph.length === 1 ? 'photo' : 'photos'}</div></div></a>`;
  }).join('') + (list.length ? '</div>' : '');
  const reqName = reqs.find(r => r.id === reqId)?.name;
  $app.innerHTML = shell('cases', `
    <div class="page-head"><div><h1>Cases</h1><div class="meta sub">${list.length} ${list.length === 1 ? 'case' : 'cases'}${reqName ? ' of ' + esc(reqName) : ''}</div></div></div>
    <div class="toolbar">
      <input type="search" class="q" id="f-q" placeholder="Search patient, area, notes" value="${esc(q.q || '')}" aria-label="Search">
      <select id="f-req" aria-label="Procedure"><option value="">All procedures</option>${reqs.map(r => `<option value="${r.id}" ${r.id === reqId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
      <select id="f-sort" aria-label="Order"><option value="new" ${sort === 'new' ? 'selected' : ''}>Newest first</option><option value="old" ${sort === 'old' ? 'selected' : ''}>Oldest first</option></select>
    </div>
    ${list.length ? body : `<div class="card empty"><h2>${term || reqId ? 'No matching cases' : 'No cases yet'}</h2><p>${term || reqId ? 'Clear the search or pick another procedure.' : 'Press Log a case to add your first one.'}</p></div>`}
  `);
  const update = () => {
    const params = new URLSearchParams();
    const v = id => $app.querySelector(id).value;
    if (v('#f-req')) params.set('req', v('#f-req'));
    if (v('#f-sort') !== 'new') params.set('sort', v('#f-sort'));
    if (v('#f-q')) params.set('q', v('#f-q'));
    history.replaceState(null, '', '#/cases' + (params.toString() ? '?' + params : ''));
    const had = document.activeElement && document.activeElement.id === 'f-q';
    const pos = $app.querySelector('#f-q').selectionStart;
    renderCases(Object.fromEntries(params));
    if (had) { const qi = $app.querySelector('#f-q'); qi.focus(); qi.setSelectionRange(pos, pos); }
  };
  $app.querySelector('#f-req').addEventListener('change', update);
  $app.querySelector('#f-sort').addEventListener('change', update);
  let tmr;
  $app.querySelector('#f-q').addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(update, 250); });
}

// ---------- case detail ----------
function renderCase(id) {
  const c = S.cases.find(x => x.id === id);
  if (!c) return go('#/cases');
  const r = S.requirements.find(x => x.id === c.requirementId);
  const ph = store.photosOf(c.id);
  const fields = [['Date performed', fmtDate(c.date)], ['Patient', c.patient], ['Age', c.age], ['Sex', c.sex], ['Area treated', c.area], ['Supervising doctor', c.supervisor],
    ...(c.custom || []).map(f => [f.label, f.value])].filter(([, v]) => v !== '' && v != null);
  $app.innerHTML = shell('cases', `
    <div class="page-head"><div><a href="#/cases" class="meta">Cases</a><h1>${esc(r ? r.name : 'Procedure removed')}</h1><div class="meta sub">Case ${store.caseNumber(c)}${r ? ` of ${r.target}` : ''}</div></div>
      <div class="row"><a class="btn secondary small" href="#/case/${c.id}/edit">Edit</a><button class="btn danger small" data-act="del-case">Delete</button></div></div>
    <div class="card detail"><dl>${fields.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${c.notes ? `<div style="margin-top:12px"><div class="meta">Notes</div><div class="notes">${esc(c.notes)}</div></div>` : ''}</div>
    <div class="section-title">Photos (${ph.length})</div>
    ${ph.length ? `<div class="photo-grid">${ph.map((p, i) => `<div class="ph"><img src="${thumbURL(p)}" alt="${esc(p.tag)}" data-view="${i}"><div class="cap">${esc(p.tag)}</div></div>`).join('')}</div>`
      : `<div class="card empty"><p>No photos on this case.</p><a class="btn secondary" href="#/case/${c.id}/edit">Add photos</a></div>`}
  `, { fab: false });
  $app.querySelectorAll('[data-view]').forEach(img => img.addEventListener('click', () => openViewer(ph, +img.dataset.view)));
  $app.querySelector('[data-act="del-case"]').addEventListener('click', async () => {
    const ok = await ask({
      title: 'Delete this case?',
      body: esc(`${r ? r.name : 'Case'}, ${fmtDate(c.date)}${c.patient ? ', ' + c.patient : ''}, and its ${ph.length} ${ph.length === 1 ? 'photo' : 'photos'} will be removed from this device.`),
      buttons: [{ label: 'Keep', value: false }, { label: 'Delete', kind: 'danger solid', value: true }],
    });
    if (!ok) return;
    ph.forEach(p => dropURL(p.id));
    await store.deleteCase(c.id);
    toast('Case deleted.');
    go('#/cases');
  });
}

function openViewer(photos, start) {
  let i = start;
  let full = null;
  const v = document.createElement('div');
  v.className = 'viewer';
  v.setAttribute('role', 'dialog');
  v.setAttribute('aria-label', 'Photo');
  const show = () => {
    if (full) URL.revokeObjectURL(full);
    full = URL.createObjectURL(photos[i].blob);
    v.innerHTML = `<div class="vbar"><span class="lbl">${esc(photos[i].tag)} · ${i + 1} of ${photos.length}</span>
      <button class="close" aria-label="Close">×</button></div>
      <div class="stage">${photos.length > 1 ? '<button class="prev" aria-label="Previous">‹</button>' : ''}<img src="${full}" alt="${esc(photos[i].tag)}">${photos.length > 1 ? '<button class="next" aria-label="Next">›</button>' : ''}</div>`;
  };
  const step = d => { i = (i + d + photos.length) % photos.length; show(); };
  const close = () => { if (full) URL.revokeObjectURL(full); v.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
  v.addEventListener('click', e => {
    if (e.target.closest('.close')) close();
    else if (e.target.closest('.prev')) step(-1);
    else if (e.target.closest('.next')) step(1);
  });
  let x0 = null;
  v.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  v.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); x0 = null; });
  document.addEventListener('keydown', key);
  show();
  document.body.appendChild(v);
}

// ---------- case form ----------
function renderCaseForm(id, q = {}) {
  const editing = id ? S.cases.find(x => x.id === id) : null;
  if (id && !editing) return go('#/cases');
  const reqs = store.reqsOf(editing ? editing.programId : S.currentProgramId);
  const d = editing || { ...store.newCaseDefaults(), requirementId: q.req || (reqs.length === 1 ? reqs[0].id : '') };
  const photos = editing ? store.photosOf(editing.id).map(p => ({ ...p })) : [];
  const custom = (d.custom || []).map(f => ({ ...f }));
  let dateTouched = !!editing;
  let dirty = false;

  const labels = store.customLabels();
  const sups = store.supervisors();
  $app.innerHTML = shell('cases', `
    <div class="page-head"><div><a href="${editing ? '#/case/' + editing.id : '#/cases'}" class="meta">Cancel</a><h1>${editing ? 'Edit case' : 'New case'}</h1></div></div>
    <form id="cf" class="card" novalidate>
      <label class="field"><span class="label">Procedure</span>
        <select id="c-req"><option value="">Pick a procedure</option>${reqs.map(r => `<option value="${r.id}" ${r.id === d.requirementId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
      <label class="field"><span class="label">Date performed</span>
        <input type="date" id="c-date" value="${esc(d.date || '')}" max="${todayISO()}"><span class="hint" id="c-date-hint"></span></label>
      <div class="grid3">
        <label class="field"><span class="label">Patient</span><input type="text" id="c-patient" value="${esc(d.patient || '')}" autocomplete="off" placeholder="J.D.C."><span class="hint">Initials or record number</span></label>
        <label class="field"><span class="label">Age</span><input type="number" id="c-age" value="${esc(d.age ?? '')}" min="0" max="120" inputmode="numeric"></label>
        <label class="field"><span class="label">Sex</span><select id="c-sex"><option value=""></option>${['Female', 'Male'].map(s => `<option ${d.sex === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span class="label">Area treated</span><input type="text" id="c-area" value="${esc(d.area || '')}" placeholder="Glabella and forehead"></label>
      <label class="field"><span class="label">Supervising doctor</span><input type="text" id="c-sup" value="${esc(d.supervisor || '')}" list="sup-list" autocomplete="off">
        <datalist id="sup-list">${sups.map(s => `<option value="${esc(s)}">`).join('')}</datalist></label>
      <label class="field"><span class="label">Notes</span><textarea id="c-notes" placeholder="Units used, technique, complications, follow-up">${esc(d.notes || '')}</textarea></label>

      <div class="field"><span class="label">Other fields</span>
        <span class="hint" style="margin:0 0 8px">Anything else your institution asks for. Example: Product used, Botox 50 units.</span>
        <div id="custom"></div>
        <datalist id="label-list">${labels.map(l => `<option value="${esc(l)}">`).join('')}</datalist>
        <button type="button" class="btn quiet" id="add-custom">${I.plus}Add field</button></div>

      <div class="field"><span class="label">Photos</span>
        <div class="add-photos">
          <label class="btn secondary">${I.camera}Take photo<input type="file" accept="image/*" capture="environment" class="file-hidden" id="p-cam"></label>
          <label class="btn secondary">${I.image}Choose photos<input type="file" accept="image/*" multiple class="file-hidden" id="p-pick"></label>
        </div>
        <div class="photo-grid" id="pgrid"></div>
        <div class="progress-line hidden" id="p-busy"><span class="spin"></span><span>Adding photos</span></div></div>

      <span class="err" id="c-err" style="color:var(--bad);font-weight:500;display:block;margin-bottom:8px"></span>
      <div class="row end"><button class="btn primary" type="submit" id="c-save">${editing ? 'Save changes' : 'Save case'}</button></div>
    </form>
  `, { fab: false });

  const f = $app.querySelector('#cf');
  const $ = s => f.querySelector(s);
  f.addEventListener('input', () => { dirty = true; });

  const drawCustom = () => {
    $('#custom').innerHTML = custom.map((c, i) => `<div class="custom-row" data-i="${i}">
      <input type="text" class="cl" list="label-list" value="${esc(c.label)}" placeholder="Field" aria-label="Field name">
      <input type="text" class="cv" value="${esc(c.value)}" placeholder="Value" aria-label="Value">
      <button type="button" class="x" aria-label="Remove field">×</button></div>`).join('');
  };
  $('#custom').addEventListener('input', e => {
    const row = e.target.closest('.custom-row'); if (!row) return;
    const c = custom[+row.dataset.i];
    if (e.target.classList.contains('cl')) c.label = e.target.value; else c.value = e.target.value;
  });
  $('#custom').addEventListener('click', e => {
    if (!e.target.closest('.x')) return;
    custom.splice(+e.target.closest('.custom-row').dataset.i, 1); dirty = true; drawCustom();
  });
  $('#add-custom').addEventListener('click', () => {
    custom.push({ label: '', value: '' }); drawCustom();
    $('#custom').lastElementChild.querySelector('.cl').focus();
  });
  drawCustom();

  const drawPhotos = () => {
    $('#pgrid').innerHTML = photos.map((p, i) => `<div class="ph" data-i="${i}">
      <img src="${p.id ? thumbURL(p) : p.url}" alt="${esc(p.tag)}" data-view="${i}">
      <button type="button" class="rm" aria-label="Remove photo">×</button>
      <select class="tagsel" aria-label="Photo type">${TAGS.map(t => `<option ${t === p.tag ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('');
  };
  $('#pgrid').addEventListener('change', e => {
    if (!e.target.classList.contains('tagsel')) return;
    photos[+e.target.closest('.ph').dataset.i].tag = e.target.value; dirty = true;
  });
  $('#pgrid').addEventListener('click', e => {
    if (e.target.closest('.rm')) {
      const i = +e.target.closest('.ph').dataset.i;
      const [p] = photos.splice(i, 1);
      if (p.url) URL.revokeObjectURL(p.url);
      dirty = true; drawPhotos();
    } else if (e.target.dataset.view) {
      openViewer(photos, +e.target.dataset.view);
    }
  });
  drawPhotos();

  const addFiles = async files => {
    if (!files.length) return;
    $('#p-busy').classList.remove('hidden');
    const dates = [];
    for (const file of files) {
      if (!file.type.startsWith('image/') && !/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) continue;
      let thumb = null;
      try { thumb = (await resize(file, 400, 0.78)).blob; } catch (e) { thumb = null; }
      const taken = await exifDate(file);
      if (taken) dates.push(taken);
      const tag = photos.some(p => p.tag === 'Before') ? 'After' : 'Before';
      photos.push({ blob: file, thumb, url: URL.createObjectURL(thumb || file), name: file.name, type: file.type || 'image/jpeg', size: file.size, tag, takenAt: taken });
    }
    $('#p-busy').classList.add('hidden');
    dirty = true;
    drawPhotos();
    if (!dateTouched && dates.length) {
      const earliest = dates.sort()[0];
      if (earliest <= todayISO()) {
        $('#c-date').value = earliest;
        $('#c-date-hint').textContent = `Set from the photo date, ${fmtDate(earliest)}.`;
      }
    }
  };
  ['#p-cam', '#p-pick'].forEach(sel => $(sel).addEventListener('change', async e => { await addFiles([...e.target.files]); e.target.value = ''; }));
  $('#c-date').addEventListener('input', () => { dateTouched = true; $('#c-date-hint').textContent = ''; });

  const beforeUnload = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);
  cleanup = () => {
    window.removeEventListener('beforeunload', beforeUnload);
    photos.forEach(p => { if (p.url) URL.revokeObjectURL(p.url); });
  };

  f.addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#c-err');
    f.querySelectorAll('.invalid').forEach(i => i.classList.remove('invalid'));
    const reqId = $('#c-req').value;
    const date = $('#c-date').value;
    if (!reqId) { $('#c-req').classList.add('invalid'); err.textContent = 'Pick a procedure.'; $('#c-req').focus(); return; }
    if (!date) { $('#c-date').classList.add('invalid'); err.textContent = 'Add the date performed.'; $('#c-date').focus(); return; }
    const ageRaw = $('#c-age').value.trim();
    const data = {
      ...(editing ? { id: editing.id } : {}),
      programId: editing ? editing.programId : S.currentProgramId,
      requirementId: reqId, date,
      patient: $('#c-patient').value.trim(), age: ageRaw === '' ? '' : Number(ageRaw), sex: $('#c-sex').value,
      area: $('#c-area').value.trim(), supervisor: $('#c-sup').value.trim(), notes: $('#c-notes').value.trim(),
      custom: custom.map(c => ({ label: c.label.trim(), value: c.value.trim() })).filter(c => c.label || c.value),
    };
    $('#c-save').disabled = true;
    $('#c-save').textContent = 'Saving';
    try {
      const saved = await store.saveCase(data, photos);
      dirty = false;
      requestPersist();
      const r = S.requirements.find(x => x.id === reqId);
      const done = S.cases.filter(x => x.requirementId === reqId).length;
      toast(editing ? 'Changes saved.' : `Saved. ${r.name}: ${done} of ${r.target}.`);
      go('#/case/' + saved.id);
    } catch (ex) {
      console.error(ex);
      err.textContent = ex && ex.name === 'QuotaExceededError' ? 'The device is out of storage for photos. Free up space or back up and remove old programs.' : 'The case could not be saved. ' + (ex.message || '');
      $('#c-save').disabled = false;
      $('#c-save').textContent = editing ? 'Save changes' : 'Save case';
    }
  });
}

async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch (e) { /* not supported */ }
}

// ---------- export ----------
function renderExport() {
  const p = store.program();
  const reqs = store.reqsOf();
  const t = store.tally();
  $app.innerHTML = shell('export', `
    <div class="page-head"><div><h1>Export</h1><div class="meta sub">${esc(p.name)} · ${t.logged} ${t.logged === 1 ? 'case' : 'cases'}</div></div></div>
    <form class="card" id="xf" novalidate>
      <p class="muted">This builds one ZIP file for your institution with everything sorted by procedure and case number.</p>
      <div class="section-title" style="margin-top:8px">Include</div>
      <label class="check"><input type="checkbox" id="x-xlsx" checked><span><b>Case log</b><span class="meta">Excel file with a summary sheet, every case, and one sheet per procedure</span></span></label>
      <label class="check"><input type="checkbox" id="x-pdf" checked><span><b>Case report</b><span class="meta">PDF with a cover page and one page per case with its photos</span></span></label>
      <label class="check"><input type="checkbox" id="x-photos" checked><span><b>Photo folders</b><span class="meta">Original photos in Photos / Procedure / Case folders</span></span></label>
      <div class="section-title">Cases</div>
      <div class="grid2">
        <label class="field"><span class="label">From</span><input type="date" id="x-from"></label>
        <label class="field"><span class="label">To</span><input type="date" id="x-to"></label>
      </div>
      <details><summary class="meta" style="cursor:pointer;min-height:40px;display:flex;align-items:center">Procedures (${reqs.length} of ${reqs.length})</summary>
        ${reqs.map(r => `<label class="check"><input type="checkbox" class="x-req" value="${r.id}" checked><span>${esc(r.name)}</span></label>`).join('')}</details>
      <span class="err" id="x-err" style="color:var(--bad);font-weight:500;display:block;margin:8px 0"></span>
      <div class="row"><button class="btn primary" type="submit" id="x-go">Build ZIP</button>
        <button class="btn secondary" type="button" data-only="xlsx">Excel only</button>
        <button class="btn secondary" type="button" data-only="pdf">PDF only</button></div>
      <div class="progress-line hidden" id="x-busy"><span class="spin"></span><span id="x-msg">Starting</span></div>
    </form>
    <div class="section-title">Backup</div>
    <div class="card">
      <p class="muted">A backup file holds every program, case and photo on this device. Import it on your desktop to view and keep the cases there.</p>
      <div class="row"><button class="btn secondary" data-act="backup">Back up now</button><span class="meta">${S.lastBackupAt ? 'Last backup ' + fmtDate(S.lastBackupAt.slice(0, 10)) : 'No backup yet'}</span></div>
    </div>
  `, { fab: false });

  const f = $app.querySelector('#xf');
  const $ = s => f.querySelector(s);
  f.querySelectorAll('.x-req').forEach(cb => cb.addEventListener('change', () => {
    const n = f.querySelectorAll('.x-req:checked').length;
    f.querySelector('summary').textContent = `Procedures (${n} of ${reqs.length})`;
  }));
  const opts = () => {
    const reqIds = [...f.querySelectorAll('.x-req:checked')].map(c => c.value);
    return { programId: p.id, from: $('#x-from').value || '', to: $('#x-to').value || '', reqIds: reqIds.length === reqs.length ? null : reqIds };
  };
  const busy = on => {
    $('#x-busy').classList.toggle('hidden', !on);
    f.querySelectorAll('button').forEach(b => { b.disabled = on; });
  };
  const run = async kind => {
    const o = opts();
    const err = $('#x-err');
    err.textContent = '';
    const X = await import('./export.js');
    const count = X.selectCases(o).length;
    if (o.reqIds && !o.reqIds.length) { err.textContent = 'Tick at least one procedure.'; return; }
    if (!count) { err.textContent = 'No cases match these dates and procedures.'; return; }
    busy(true);
    const msg = m => { $('#x-msg').textContent = m; };
    try {
      const base = X.submissionBaseName(p.id);
      if (kind === 'xlsx') {
        msg('Case log');
        await saveBlob(await X.buildExcel(o), `${base} - Case log.xlsx`, isPhone());
      } else if (kind === 'pdf') {
        msg('Report');
        await saveBlob(await X.buildPDF(o, msg), `${base} - Case report.pdf`, isPhone());
      } else {
        o.excel = $('#x-xlsx').checked; o.pdf = $('#x-pdf').checked; o.photos = $('#x-photos').checked;
        if (!o.excel && !o.pdf && !o.photos) { err.textContent = 'Tick at least one item to include.'; busy(false); return; }
        const out = await X.buildSubmission(o, msg);
        await saveBlob(out.blob, out.filename, isPhone());
        toast(`${out.filename} is ready with ${out.caseCount} ${out.caseCount === 1 ? 'case' : 'cases'}.`, 5000);
      }
    } catch (ex) {
      console.error(ex);
      err.textContent = 'The export stopped. ' + (ex.message || '');
    }
    busy(false);
  };
  f.addEventListener('submit', e => { e.preventDefault(); run('zip'); });
  f.querySelectorAll('[data-only]').forEach(b => b.addEventListener('click', () => run(b.dataset.only)));
}

// ---------- backup and import ----------
async function doBackup() {
  if (!S.photos.length && !S.cases.length) { toast('There are no cases to back up yet.'); return; }
  toast('Packing backup', 60000);
  try {
    const X = await import('./export.js');
    const out = await X.buildBackup();
    const how = await saveBlob(out.blob, out.filename, isPhone());
    document.querySelectorAll('.toast').forEach(t => t.remove());
    if (how === 'cancelled') return;
    await store.markBackup();
    toast(`${out.filename} saved.`, 5000);
    render();
  } catch (ex) {
    console.error(ex);
    document.querySelectorAll('.toast').forEach(t => t.remove());
    toast('The backup could not be made. ' + (ex.message || ''), 6000);
  }
}

function pickFile(accept) {
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.className = 'file-hidden';
    inp.addEventListener('change', () => { resolve(inp.files[0] || null); inp.remove(); });
    document.body.appendChild(inp);
    inp.click();
  });
}

async function doImport() {
  const file = await pickFile('.zip,application/zip');
  if (!file) return;
  toast('Reading ' + file.name, 60000);
  try {
    const X = await import('./export.js');
    const { data, blobs } = await X.readBackup(file);
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const theirs = data.profile?.name || '';
    if (S.profile && theirs && theirs.trim().toLowerCase() !== S.profile.name.trim().toLowerCase()) {
      const go2 = await ask({
        title: 'Import another doctor\'s cases?',
        body: esc(`This backup is ${theirs}'s while this app is set up for ${S.profile.name}. Their cases would be added under ${S.profile.name}'s name on every export.`),
        buttons: [{ label: 'Cancel', value: false }, { label: 'Import anyway', kind: 'primary', value: true }],
      });
      if (!go2) return;
    }
    const res = await store.merge(data, blobs);
    toast(`Imported ${res.added} new ${res.added === 1 ? 'case' : 'cases'}${res.updated ? ` and updated ${res.updated}` : ''}.`, 5000);
    go('#/tally');
  } catch (ex) {
    console.error(ex);
    document.querySelectorAll('.toast').forEach(t => t.remove());
    toast(ex.message || `${file.name} could not be imported.`, 6000);
  }
}

// ---------- settings ----------
async function renderSettings() {
  $app.innerHTML = shell('settings', `
    <div class="page-head"><div><h1>Settings</h1></div></div>
    <form class="card" id="nf" novalidate>
      <label class="field" style="margin-bottom:12px"><span class="label">Doctor's name</span><input type="text" id="n-name" value="${esc(S.profile.name)}">
        <span class="hint">Every export carries this name.</span></label>
      <button class="btn secondary small" type="submit">Save name</button>
    </form>
    <div class="section-title">Programs</div>
    <div class="req-list">${S.programs.map(p => {
      const t = store.tally(p.id);
      return `<a class="req-item" href="#/program/${p.id}"><div class="req-top"><span class="nm">${esc(p.name)}</span><span class="ct">${t.counted} <small>/ ${t.needed}</small></span></div>
        <div class="meta">${esc(p.institution || '')}${p.deadline ? ' · Due ' + fmtDate(p.deadline) : ''} · Edit procedures and deadline</div></a>`;
    }).join('')}</div>
    <div class="row" style="margin-top:8px"><a class="btn quiet" href="#/program/new">${I.plus}Add program</a></div>

    <div class="section-title">Backup</div>
    <div class="card">
      <p class="muted">Back up to your desktop or Google Drive since cases and photos are stored only on this device.</p>
      <div class="row"><button class="btn secondary" data-act="backup">Back up now</button><button class="btn secondary" data-act="import">Import a backup</button></div>
      <p class="meta" style="margin:12px 0 0">${S.lastBackupAt ? 'Last backup ' + fmtDate(S.lastBackupAt.slice(0, 10)) : 'No backup yet'}</p>
    </div>

    <div class="section-title">Storage</div>
    <div class="card" id="storage"><span class="meta">Checking</span></div>

    <div class="section-title">About</div>
    <div class="card">
      <div class="lockup" style="padding:4px 0 12px;justify-content:flex-start"><img class="cy" src="assets/cygnus-logo.png" alt="Cygnus Solutions"><span class="sep"></span><img class="seal" src="assets/mshtfi-seal.png" alt=""><span>In partnership with<br>Medical Skin Health<br>Training Foundation, Inc.</span></div>
      <p class="meta" style="margin:0">Case Monitor ${VERSION} by Cygnus Solutions</p>
    </div>

    <div class="section-title">This device</div>
    <div class="card">
      <p class="muted">Erase removes every program, case and photo from this device. Back up first if you want to keep them.</p>
      <button class="btn danger" data-act="erase">Erase everything</button>
    </div>
  `, { fab: false });

  $app.querySelector('#nf').addEventListener('submit', async e => {
    e.preventDefault();
    const v = $app.querySelector('#n-name').value.trim();
    if (!v) { $app.querySelector('#n-name').classList.add('invalid'); return; }
    await store.saveProfile({ name: v });
    toast('Name saved.');
  });

  const box = $app.querySelector('#storage');
  let used = S.photos.reduce((s, p) => s + (p.size || p.blob?.size || 0) + (p.thumb?.size || 0), 0);
  let quota = null, persisted = null;
  try {
    if (navigator.storage?.estimate) { const est = await navigator.storage.estimate(); used = est.usage || used; quota = est.quota; }
    if (navigator.storage?.persisted) persisted = await navigator.storage.persisted();
  } catch (e) { /* not supported */ }
  if (!box.isConnected) return;
  box.innerHTML = `<p style="margin:0 0 6px"><b>${fmtBytes(used)}</b> <span class="meta">used by ${S.photos.length} photos and ${S.cases.length} cases${quota ? `, ${fmtBytes(quota)} available to the app` : ''}</span></p>
    <p class="meta" style="margin:0">${persisted ? 'The browser will keep this data when the device runs low on space.' : 'The browser can clear this data when the device runs low on space. Install Case Monitor to your home screen and back up often.'}</p>`;
}

// ---------- program form ----------
function renderProgramForm(id) {
  const p = id ? store.program(id) : null;
  if (id && !p) return go('#/settings');
  const reqs = p ? store.reqsOf(p.id) : [{ name: '', target: '' }];
  $app.innerHTML = shell('settings', `
    <div class="page-head"><div><a href="#/settings" class="meta">Settings</a><h1>${p ? 'Edit program' : 'New program'}</h1></div></div>
    <form class="card" id="pf" novalidate>
      <label class="field"><span class="label">Program</span><input type="text" id="p-name" value="${esc(p?.name || '')}" placeholder="Diploma in Aesthetic Medicine"></label>
      <label class="field"><span class="label">Institution</span><input type="text" id="p-inst" value="${esc(p ? p.institution : DEFAULT_INSTITUTION)}"></label>
      <label class="field"><span class="label">Submission deadline</span><input type="date" id="p-dead" value="${esc(p?.deadline || '')}"><span class="hint">Leave it blank if there is no date yet.</span></label>
      <div class="field"><span class="label">Required cases</span>
        <div class="req-head" style="margin-top:8px"><span>Procedure</span><span>Cases needed</span><span></span></div>
        <div id="req-rows">${reqRowsHTML(reqs)}</div>
        <button type="button" class="btn quiet" data-act="add-req">${I.plus}Add procedure</button>
        <span class="err" id="p-err"></span></div>
      <div class="row"><button class="btn primary" type="submit">${p ? 'Save program' : 'Add program'}</button>
        ${p ? '<span class="spacer"></span><button class="btn danger" type="button" id="p-del">Delete program</button>' : ''}</div>
    </form>
  `, { fab: false });
  const f = $app.querySelector('#pf');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const err = f.querySelector('#p-err');
    const name = f.querySelector('#p-name').value.trim();
    if (!name) { f.querySelector('#p-name').classList.add('invalid'); err.textContent = 'Add the program name.'; return; }
    const rows = readReqRows(f);
    if (!validateReqs(rows, err)) return;
    if (p) {
      const kept = new Set(rows.map(r => r.id).filter(Boolean));
      const blocked = store.reqsOf(p.id).find(r => !kept.has(r.id) && S.cases.some(c => c.requirementId === r.id));
      if (blocked) {
        const n = S.cases.filter(c => c.requirementId === blocked.id).length;
        err.textContent = `${blocked.name} has ${n} logged ${n === 1 ? 'case' : 'cases'}. Delete or move ${n === 1 ? 'it' : 'them'} before removing the procedure.`;
        return;
      }
    }
    const saved = await store.saveProgram({ ...(p ? { id: p.id } : {}), name, institution: f.querySelector('#p-inst').value.trim(), deadline: f.querySelector('#p-dead').value || '' }, rows);
    if (!p) await store.setCurrentProgram(saved.id);
    toast(p ? 'Program saved.' : `${saved.name} added.`);
    go(p ? '#/settings' : '#/tally');
  });
  const del = f.querySelector('#p-del');
  if (del) del.addEventListener('click', async () => {
    const cases = S.cases.filter(c => c.programId === p.id);
    const nPh = S.photos.filter(ph => cases.some(c => c.id === ph.caseId)).length;
    const ok = await ask({
      title: `Delete ${p.name}?`,
      body: esc(cases.length ? `Its ${cases.length} ${cases.length === 1 ? 'case' : 'cases'} and ${nPh} ${nPh === 1 ? 'photo' : 'photos'} will be removed from this device. Back up first if you want to keep them.` : 'The program has no cases.'),
      buttons: [{ label: 'Keep', value: false }, { label: 'Delete program', kind: 'danger solid', value: true }],
    });
    if (!ok) return;
    await store.deleteProgram(p.id);
    toast('Program deleted.');
    go(S.programs.length ? '#/settings' : '#/');
  });
}

// ---------- global events ----------
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act;
  if (act === 'add-req') {
    const box = document.getElementById('req-rows');
    box.insertAdjacentHTML('beforeend', reqRowsHTML([{ name: '', target: '' }]));
    box.lastElementChild.querySelector('.rq-name').focus();
  } else if (act === 'rm-req') {
    const rows = document.querySelectorAll('.req-row');
    if (rows.length > 1) a.closest('.req-row').remove();
    else a.closest('.req-row').querySelectorAll('input').forEach(i => { i.value = ''; });
  } else if (act === 'switch-program') {
    switchProgram();
  } else if (act === 'backup') {
    doBackup();
  } else if (act === 'import') {
    doImport();
  } else if (act === 'erase') {
    const ok = await ask({
      title: 'Erase everything on this device?',
      body: esc(`${S.programs.length} ${S.programs.length === 1 ? 'program' : 'programs'}, ${S.cases.length} cases and ${S.photos.length} photos will be removed and cannot be recovered without a backup.`),
      buttons: [{ label: 'Keep', value: false }, { label: 'Erase', kind: 'danger solid', value: true }],
    });
    if (!ok) return;
    urls.forEach((u, id) => dropURL(id));
    await store.reset();
    go('#/');
  }
});

function switchProgram() {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sp-t"><h2 id="sp-t">Programs</h2>
    ${S.programs.map(p => { const t = store.tally(p.id); return `<button class="prog-opt" data-id="${p.id}" aria-current="${p.id === S.currentProgramId}"><b>${esc(p.name)}</b><div class="meta">${t.counted} of ${t.needed} done${p.deadline ? ' · Due ' + fmtDate(p.deadline) : ''}</div></button>`; }).join('')}
    <div class="actions"><button class="btn quiet" data-new>${I.plus}Add program</button></div></div>`;
  const close = () => scrim.remove();
  scrim.addEventListener('click', async e => {
    if (e.target === scrim) return close();
    const opt = e.target.closest('.prog-opt');
    if (opt) { await store.setCurrentProgram(opt.dataset.id); close(); go('#/tally'); }
    if (e.target.closest('[data-new]')) { close(); go('#/program/new'); }
  });
  document.body.appendChild(scrim);
}

window.addEventListener('hashchange', render);

// ---------- start ----------
(async () => {
  try {
    await store.load();
  } catch (e) {
    $app.innerHTML = `<main><div class="card"><h2>Case Monitor could not open its storage.</h2><p class="muted">${esc(e.message || '')}</p><p class="muted">Private browsing blocks app storage. Open the app in a normal window.</p></div></main>`;
    return;
  }
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();

// Exposed for the browser test.
window.__cm = { store, S, uid };

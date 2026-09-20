// In-memory copy of the database plus every write the app makes.
import * as db from './db.js';
import { uid, todayISO } from './util.js';

export const S = {
  profile: null,          // {name}
  currentProgramId: null,
  lastBackupAt: null,     // ISO datetime
  programs: [],
  requirements: [],
  cases: [],
  photos: [],             // records include blob and thumb
};

export async function load() {
  const [profile, cur, lastBackupAt, programs, requirements, cases, photos] = await Promise.all([
    db.getMeta('profile'), db.getMeta('currentProgramId'), db.getMeta('lastBackupAt'),
    db.getAll('programs'), db.getAll('requirements'), db.getAll('cases'), db.getAll('photos'),
  ]);
  Object.assign(S, { profile: profile || null, currentProgramId: cur || null, lastBackupAt: lastBackupAt || null, programs, requirements, cases, photos });
  if (!S.programs.find(p => p.id === S.currentProgramId)) S.currentProgramId = S.programs[0]?.id || null;
}

const now = () => new Date().toISOString();

export function program(id = S.currentProgramId) {
  return S.programs.find(p => p.id === id) || null;
}

export function reqsOf(programId = S.currentProgramId) {
  return S.requirements.filter(r => r.programId === programId).sort((a, b) => a.order - b.order);
}

export function casesOf(programId = S.currentProgramId) {
  return S.cases.filter(c => c.programId === programId);
}

export function photosOf(caseId) {
  return S.photos.filter(p => p.caseId === caseId).sort((a, b) => a.order - b.order);
}

export function byDate(a, b) {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0);
}

// Case number within its procedure, counted in date order.
export function caseNumber(c) {
  const list = S.cases.filter(x => x.requirementId === c.requirementId).sort(byDate);
  return list.findIndex(x => x.id === c.id) + 1;
}

export function tally(programId = S.currentProgramId) {
  const reqs = reqsOf(programId);
  const cases = casesOf(programId);
  const rows = reqs.map(r => {
    const done = cases.filter(c => c.requirementId === r.id).length;
    return { req: r, done, needed: r.target, left: Math.max(0, r.target - done) };
  });
  const needed = rows.reduce((s, r) => s + r.needed, 0);
  const counted = rows.reduce((s, r) => s + Math.min(r.done, r.needed), 0);
  const logged = cases.length;
  return { rows, needed, counted, logged, left: needed - counted };
}

export async function saveProfile(profile) {
  S.profile = { ...S.profile, ...profile };
  await db.setMeta('profile', S.profile);
}

export async function setCurrentProgram(id) {
  S.currentProgramId = id;
  await db.setMeta('currentProgramId', id);
}

export async function markBackup() {
  S.lastBackupAt = now();
  await db.setMeta('lastBackupAt', S.lastBackupAt);
}

// reqs: [{id?, name, target}] in display order
export async function saveProgram(data, reqs) {
  const existing = data.id && program(data.id);
  const p = existing ? { ...existing, ...data, updatedAt: now() } : { id: uid(), createdAt: now(), updatedAt: now(), ...data };
  const ops = [{ store: 'programs', put: p }];
  const keep = new Set();
  const nextReqs = reqs.map((r, i) => {
    const old = r.id && S.requirements.find(x => x.id === r.id);
    const rec = old ? { ...old, name: r.name, target: r.target, order: i, updatedAt: now() }
      : { id: uid(), programId: p.id, name: r.name, target: r.target, order: i, createdAt: now(), updatedAt: now() };
    keep.add(rec.id);
    ops.push({ store: 'requirements', put: rec });
    return rec;
  });
  const removed = S.requirements.filter(r => r.programId === p.id && !keep.has(r.id));
  removed.forEach(r => ops.push({ store: 'requirements', del: r.id }));
  await db.write(ops);
  S.programs = S.programs.filter(x => x.id !== p.id).concat(p);
  S.requirements = S.requirements.filter(r => r.programId !== p.id).concat(nextReqs);
  if (!S.currentProgramId) await setCurrentProgram(p.id);
  return p;
}

export async function deleteProgram(id) {
  const cases = S.cases.filter(c => c.programId === id);
  const caseIds = new Set(cases.map(c => c.id));
  const photos = S.photos.filter(p => caseIds.has(p.caseId));
  const reqs = S.requirements.filter(r => r.programId === id);
  await db.write([
    { store: 'programs', del: id },
    ...reqs.map(r => ({ store: 'requirements', del: r.id })),
    ...cases.map(c => ({ store: 'cases', del: c.id })),
    ...photos.map(p => ({ store: 'photos', del: p.id })),
  ]);
  S.programs = S.programs.filter(p => p.id !== id);
  S.requirements = S.requirements.filter(r => r.programId !== id);
  S.cases = S.cases.filter(c => c.programId !== id);
  S.photos = S.photos.filter(p => !caseIds.has(p.caseId));
  if (S.currentProgramId === id) await setCurrentProgram(S.programs[0]?.id || null);
}

// photos: [{id?, blob?, thumb?, name, type, size, tag, takenAt}] in display order.
export async function saveCase(data, photos) {
  const existing = data.id && S.cases.find(c => c.id === data.id);
  const c = existing ? { ...existing, ...data, updatedAt: now() }
    : { id: uid(), createdAt: now(), updatedAt: now(), ...data };
  const ops = [{ store: 'cases', put: c }];
  const keep = new Set();
  const recs = photos.map((p, i) => {
    const old = p.id && S.photos.find(x => x.id === p.id);
    const rec = old ? { ...old, tag: p.tag, order: i, updatedAt: now() }
      : { id: uid(), caseId: c.id, blob: p.blob, thumb: p.thumb, name: p.name, type: p.type, size: p.size, tag: p.tag, takenAt: p.takenAt || null, order: i, createdAt: now(), updatedAt: now() };
    keep.add(rec.id);
    ops.push({ store: 'photos', put: rec });
    return rec;
  });
  const removed = S.photos.filter(p => p.caseId === c.id && !keep.has(p.id));
  removed.forEach(p => ops.push({ store: 'photos', del: p.id }));
  await db.write(ops);
  S.cases = S.cases.filter(x => x.id !== c.id).concat(c);
  S.photos = S.photos.filter(p => p.caseId !== c.id).concat(recs);
  return c;
}

export async function deleteCase(id) {
  const photos = S.photos.filter(p => p.caseId === id);
  await db.write([{ store: 'cases', del: id }, ...photos.map(p => ({ store: 'photos', del: p.id }))]);
  S.cases = S.cases.filter(c => c.id !== id);
  S.photos = S.photos.filter(p => p.caseId !== id);
}

// Labels used in "Other fields" before, most used first.
export function customLabels() {
  const count = {};
  S.cases.forEach(c => (c.custom || []).forEach(f => { if (f.label) count[f.label] = (count[f.label] || 0) + 1; }));
  return Object.keys(count).sort((a, b) => count[b] - count[a]);
}

export function supervisors() {
  const seen = new Map();
  [...S.cases].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).forEach(c => {
    if (c.supervisor && !seen.has(c.supervisor)) seen.set(c.supervisor, 1);
  });
  return [...seen.keys()];
}

export function newCaseDefaults() {
  const last = [...S.cases].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
  return { date: todayISO(), supervisor: last?.supervisor || '' };
}

// Merge records from a backup. The newer updatedAt wins for anything present in both.
export async function merge(data, photoBlobs) {
  const ops = [];
  let added = 0, updated = 0;
  const mergeStore = (store, list, cur) => {
    const next = [...cur];
    for (const rec of list) {
      const i = next.findIndex(x => x.id === rec.id);
      if (i === -1) { next.push(rec); ops.push({ store, put: rec }); if (store === 'cases') added++; }
      else if ((rec.updatedAt || '') > (next[i].updatedAt || '')) {
        const keepBlob = store === 'photos' ? { blob: next[i].blob, thumb: next[i].thumb } : {};
        const merged = { ...rec, ...keepBlob };
        next[i] = merged; ops.push({ store, put: merged }); if (store === 'cases') updated++;
      }
    }
    return next;
  };
  S.programs = mergeStore('programs', data.programs || [], S.programs);
  S.requirements = mergeStore('requirements', data.requirements || [], S.requirements);
  S.cases = mergeStore('cases', data.cases || [], S.cases);
  const photoRecs = (data.photos || []).map(p => ({ ...p, blob: photoBlobs[p.id]?.blob, thumb: photoBlobs[p.id]?.thumb })).filter(p => p.blob);
  S.photos = mergeStore('photos', photoRecs, S.photos);
  if (!S.profile && data.profile) { S.profile = data.profile; ops.push({ store: 'meta', key: 'profile', put: data.profile }); }
  await db.write(ops);
  if (!program(S.currentProgramId)) await setCurrentProgram(S.programs[0]?.id || null);
  return { added, updated };
}

export async function reset() {
  await db.wipe();
  Object.assign(S, { profile: null, currentProgramId: null, lastBackupAt: null, programs: [], requirements: [], cases: [], photos: [] });
}

// Submission ZIP (Excel log, PDF report, photo folders), backup file, backup reader.
import { S, program, reqsOf, casesOf, photosOf, caseNumber, tally, byDate } from './store.js';
import { fmtDate, safeName, extOf, resize, assetDataURL, todayISO, isoOf } from './util.js';
import { downloadZip } from '../vendor/client-zip.js';
import { SEAL } from './seal-data.js';

const loaded = {};
function loadScript(src) {
  if (!loaded[src]) {
    loaded[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(src + ' could not be loaded.'));
      document.head.appendChild(s);
    });
  }
  return loaded[src];
}

const pad = (n, w) => String(n).padStart(w, '0');

// ---------- selection and names ----------

export function selectCases({ programId, from, to, reqIds }) {
  const reqs = reqsOf(programId);
  const order = new Map(reqs.map((r, i) => [r.id, i]));
  return casesOf(programId)
    .filter(c => (!from || c.date >= from) && (!to || c.date <= to) && (!reqIds || reqIds.includes(c.requirementId)))
    .sort((a, b) => (order.get(a.requirementId) - order.get(b.requirementId)) || byDate(a, b));
}

function reqFolder(r) {
  return `${pad(r.order + 1, 2)} ${safeName(r.name, 50)}`;
}

function caseFolder(c) {
  const who = c.patient ? ' - ' + safeName(c.patient, 30) : '';
  return `Case ${pad(caseNumber(c), 3)} - ${c.date}${who}`;
}

function photoNames(c) {
  const count = {};
  return photosOf(c.id).map(p => {
    const tag = p.tag || 'Photo';
    count[tag] = (count[tag] || 0) + 1;
    return { photo: p, label: `${tag} ${count[tag]}`, file: `${tag} ${count[tag]}.${extOf(p)}` };
  });
}

export function submissionBaseName(programId) {
  const p = program(programId);
  return safeName(`${S.profile?.name || 'Doctor'} - ${p?.name || 'Program'} - ${fmtDate(todayISO())}`, 120);
}

function customLabelsFor(cases) {
  const labels = [];
  cases.forEach(c => (c.custom || []).forEach(f => { if (f.label && !labels.includes(f.label)) labels.push(f.label); }));
  return labels;
}

// ---------- Excel ----------

export async function buildExcel(opts) {
  await loadScript('vendor/exceljs.min.js');
  const p = program(opts.programId);
  const reqs = reqsOf(opts.programId);
  const cases = selectCases(opts);
  const labels = customLabelsFor(cases);
  const wb = new window.ExcelJS.Workbook();
  wb.creator = 'Case Monitor';
  wb.created = new Date();

  const HEAD = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14497A' } }, alignment: { vertical: 'middle' } };
  const styleHead = row => row.eachCell(cell => { cell.font = HEAD.font; cell.fill = HEAD.fill; cell.alignment = HEAD.alignment; });
  const toDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

  // Summary
  const sum = wb.addWorksheet('Summary');
  sum.columns = [{ width: 34 }, { width: 12 }, { width: 12 }, { width: 12 }];
  const info = [
    ['Doctor', S.profile?.name || ''],
    ['Program', p?.name || ''],
    ['Institution', p?.institution || ''],
    ['Deadline', p?.deadline ? fmtDate(p.deadline) : 'None set'],
    ['Exported', fmtDate(todayISO())],
  ];
  if (opts.from || opts.to) info.push(['Cases dated', `${opts.from ? fmtDate(opts.from) : 'start'} to ${opts.to ? fmtDate(opts.to) : 'today'}`]);
  info.forEach(([k, v]) => { const r = sum.addRow([k, v]); r.getCell(1).font = { bold: true }; });
  sum.addRow([]);
  styleHead(sum.addRow(['Procedure', 'Needed', 'Done', 'Left']));
  const t = tally(opts.programId);
  t.rows.forEach(r => sum.addRow([r.req.name, r.needed, r.done, r.left]));
  const tot = sum.addRow(['Total', t.needed, t.rows.reduce((s, r) => s + r.done, 0), t.left]);
  tot.font = { bold: true };

  const baseCols = [
    { header: 'Case no.', key: 'no', width: 9 },
    { header: 'Date performed', key: 'date', width: 15, style: { numFmt: 'dd mmm yyyy' } },
    { header: 'Patient', key: 'patient', width: 16 },
    { header: 'Age', key: 'age', width: 7 },
    { header: 'Sex', key: 'sex', width: 8 },
    { header: 'Area treated', key: 'area', width: 22 },
    { header: 'Supervising doctor', key: 'supervisor', width: 24 },
    { header: 'Notes', key: 'notes', width: 40 },
    ...labels.map((l, i) => ({ header: l, key: 'x' + i, width: Math.min(30, Math.max(12, l.length + 4)) })),
    { header: 'Photos', key: 'photos', width: 8 },
    { header: 'Photo folder', key: 'folder', width: 50 },
  ];
  const rowFor = c => {
    const r = reqs.find(x => x.id === c.requirementId);
    const folder = `Photos/${reqFolder(r)}/${caseFolder(c)}`;
    const row = {
      no: caseNumber(c), date: toDate(c.date), patient: c.patient || '', age: c.age === '' || c.age == null ? '' : Number(c.age),
      sex: c.sex || '', area: c.area || '', supervisor: c.supervisor || '', notes: c.notes || '',
      photos: photosOf(c.id).length,
      folder: opts.photos && photosOf(c.id).length ? { text: folder, hyperlink: folder + '/' } : '',
    };
    labels.forEach((l, i) => { row['x' + i] = (c.custom || []).find(f => f.label === l)?.value || ''; });
    return row;
  };
  const addSheet = (name, list, withProcedure) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = withProcedure ? [{ header: 'Procedure', key: 'procedure', width: 26 }, ...baseCols] : baseCols;
    list.forEach(c => {
      const row = rowFor(c);
      if (withProcedure) row.procedure = reqs.find(x => x.id === c.requirementId)?.name || '';
      const added = ws.addRow(row);
      added.alignment = { vertical: 'top', wrapText: true };
    });
    styleHead(ws.getRow(1));
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
  };
  addSheet('All cases', cases, true);
  const used = new Set(['Summary', 'All cases']);
  reqs.forEach(r => {
    const list = cases.filter(c => c.requirementId === r.id);
    if (!list.length) return;
    let name = r.name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Procedure';
    let k = 2;
    while (used.has(name.toLowerCase()) || used.has(name)) name = name.slice(0, 28) + ' ' + k++;
    used.add(name);
    addSheet(name, list, false);
  });
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------- PDF ----------

export async function buildPDF(opts, progress = () => {}) {
  await loadScript('vendor/jspdf.umd.min.js');
  const { jsPDF } = window.jspdf;
  const p = program(opts.programId);
  const reqs = reqsOf(opts.programId);
  const cases = selectCases(opts);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210, H = 297, M = 15, CW = W - 2 * M, BOTTOM = H - 18;
  const ink = () => doc.setTextColor(27, 34, 44);
  const meta = () => doc.setTextColor(107, 118, 134);

  // Cover
  try {
    doc.addImage(SEAL, 'PNG', M, 14, 24, 24);
  } catch (e) { /* seal is decoration only */ }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); ink();
  doc.text(p?.institution || '', M + 30, 22, { maxWidth: CW - 30 });
  doc.setFont('helvetica', 'normal'); meta();
  doc.text(p?.name || '', M + 30, 29, { maxWidth: CW - 30 });
  doc.setDrawColor(207, 213, 222); doc.line(M, 44, W - M, 44);

  doc.setFont('helvetica', 'bold'); doc.setFontSize(24); ink();
  doc.text('Case report', M, 60);
  doc.setFontSize(12); doc.setFont('helvetica', 'normal');
  let y = 72;
  const kv = (k, v) => { meta(); doc.setFontSize(9.5); doc.text(k, M, y); ink(); doc.setFontSize(12); doc.text(String(v), M + 42, y, { maxWidth: CW - 42 }); y += 8; };
  kv('Doctor', S.profile?.name || '');
  kv('Program', p?.name || '');
  kv('Deadline', p?.deadline ? fmtDate(p.deadline) : 'None set');
  kv('Prepared', fmtDate(todayISO()));
  kv('Cases in report', cases.length);
  if (opts.from || opts.to) kv('Cases dated', `${opts.from ? fmtDate(opts.from) : 'start'} to ${opts.to ? fmtDate(opts.to) : 'today'}`);

  y += 6;
  const cols = [M, W - M - 60, W - M - 35, W - M - 10];
  doc.setFillColor(20, 73, 122); doc.rect(M, y - 5.5, CW, 8, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
  doc.text('Procedure', cols[0] + 2, y); doc.text('Needed', cols[1], y, { align: 'right' }); doc.text('Done', cols[2], y, { align: 'right' }); doc.text('Left', cols[3], y, { align: 'right' });
  doc.setFont('helvetica', 'normal'); ink();
  y += 8;
  const t = tally(opts.programId);
  t.rows.forEach(r => {
    if (y > BOTTOM - 10) { doc.addPage(); y = 20; }
    doc.text(doc.splitTextToSize(r.req.name, cols[1] - M - 30)[0], cols[0] + 2, y);
    doc.text(String(r.needed), cols[1], y, { align: 'right' });
    doc.text(String(r.done), cols[2], y, { align: 'right' });
    doc.text(String(r.left), cols[3], y, { align: 'right' });
    doc.setDrawColor(228, 232, 237); doc.line(M, y + 2.5, W - M, y + 2.5);
    y += 7.5;
  });
  doc.setFont('helvetica', 'bold');
  doc.text('Total', cols[0] + 2, y); doc.text(String(t.needed), cols[1], y, { align: 'right' });
  doc.text(String(t.rows.reduce((s, r) => s + r.done, 0)), cols[2], y, { align: 'right' }); doc.text(String(t.left), cols[3], y, { align: 'right' });

  // Cases
  const totalPhotos = cases.reduce((s, c) => s + photosOf(c.id).length, 0);
  let photoDone = 0;
  for (const c of cases) {
    const r = reqs.find(x => x.id === c.requirementId);
    const n = caseNumber(c);
    doc.addPage();
    y = 20;
    const header = cont => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(15); ink();
      doc.text(r.name, M, y, { maxWidth: CW - 40 });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); meta();
      doc.text(fmtDate(c.date), W - M, y, { align: 'right' });
      y += 6.5;
      doc.text(`Case ${n} of ${r.target}${cont ? ', continued' : ''}`, M, y);
      y += 4;
      doc.setDrawColor(207, 213, 222); doc.line(M, y, W - M, y);
      y += 7;
    };
    header(false);

    const fields = [
      ['Patient', c.patient], ['Age', c.age], ['Sex', c.sex], ['Area treated', c.area], ['Supervising doctor', c.supervisor],
      ...(c.custom || []).filter(f => f.label || f.value).map(f => [f.label, f.value]),
    ].filter(([, v]) => v !== '' && v != null);
    const colW = (CW - 8) / 2;
    for (let i = 0; i < fields.length; i += 2) {
      let rowH = 0;
      [fields[i], fields[i + 1]].forEach((f, j) => {
        if (!f) return;
        const x = M + j * (colW + 8);
        meta(); doc.setFontSize(8.5); doc.text(String(f[0]), x, y);
        ink(); doc.setFontSize(11);
        const lines = doc.splitTextToSize(String(f[1]), colW);
        doc.text(lines, x, y + 5);
        rowH = Math.max(rowH, 5 + lines.length * 5);
      });
      y += rowH + 3;
    }
    if (c.notes) {
      meta(); doc.setFontSize(8.5); doc.text('Notes', M, y);
      ink(); doc.setFontSize(11);
      const lines = doc.splitTextToSize(c.notes, CW);
      doc.text(lines, M, y + 5);
      y += 5 + lines.length * 5 + 3;
    }
    y += 3;

    const named = photoNames(c);
    if (!named.length) {
      meta(); doc.setFontSize(10); doc.text('No photos attached.', M, y);
      continue;
    }
    const PW = (CW - 6) / 2, PH = 85;
    for (let i = 0; i < named.length; i += 2) {
      const pair = [];
      for (const item of named.slice(i, i + 2)) {
        photoDone++;
        progress(`Photo ${photoDone} of ${totalPhotos}`);
        try {
          const img = await resize(item.photo.blob, 1400, 0.8);
          const buf = new Uint8Array(await img.blob.arrayBuffer());
          const k = Math.min(PW / img.width, PH / img.height);
          pair.push({ ...item, buf, w: img.width * k, h: img.height * k });
        } catch (e) {
          pair.push({ ...item, failed: true, w: PW, h: 12 });
        }
      }
      const rowH = Math.max(...pair.map(q => q.h)) + 8;
      if (y + rowH > BOTTOM) { doc.addPage(); y = 20; header(true); }
      pair.forEach((q, j) => {
        const x = M + j * (PW + 6);
        if (q.failed) {
          meta(); doc.setFontSize(9); doc.text(`${q.photo.name || q.label} could not be read.`, x, y + 6, { maxWidth: PW });
        } else {
          doc.addImage(q.buf, 'JPEG', x + (PW - q.w) / 2, y, q.w, q.h, undefined, 'FAST');
        }
        meta(); doc.setFontSize(9);
        doc.text(q.label, x + PW / 2, y + q.h + 4.5, { align: 'center' });
      });
      y += rowH + 2;
    }
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); meta();
    doc.text(`${S.profile?.name || ''}  |  ${p?.name || ''}`, M, H - 9, { maxWidth: CW - 60 });
    doc.text(`Page ${i} of ${pages}`, W - M, H - 9, { align: 'right' });
    doc.text('Case Monitor by Cygnus Solutions', W / 2, H - 9, { align: 'center' });
  }
  return doc.output('blob');
}

// ---------- Submission ZIP ----------

export async function buildSubmission(opts, progress = () => {}) {
  const base = submissionBaseName(opts.programId);
  const reqs = reqsOf(opts.programId);
  const cases = selectCases(opts);
  const files = [];
  if (opts.excel) {
    progress('Case log');
    files.push({ name: `${base}/Case log.xlsx`, input: await buildExcel(opts) });
  }
  if (opts.pdf) {
    progress('Report');
    files.push({ name: `${base}/Case report.pdf`, input: await buildPDF(opts, progress) });
  }
  if (opts.photos) {
    for (const c of cases) {
      const r = reqs.find(x => x.id === c.requirementId);
      for (const item of photoNames(c)) {
        files.push({ name: `${base}/Photos/${reqFolder(r)}/${caseFolder(c)}/${item.file}`, input: item.photo.blob, lastModified: new Date(c.date + 'T12:00:00') });
      }
    }
  }
  progress('Packing ZIP');
  const blob = await downloadZip(files).blob();
  return { blob: new Blob([blob], { type: 'application/zip' }), filename: base + '.zip', caseCount: cases.length };
}

// ---------- Backup ----------

const BACKUP_JSON = 'case-monitor-backup.json';

export async function buildBackup(progress = () => {}) {
  const strip = ({ blob, thumb, ...rest }) => rest;
  const photos = S.photos.map(p => ({ ...strip(p), file: `photos/${p.id}.${extOf(p)}` }));
  const data = {
    format: 'case-monitor-backup', version: 1, exportedAt: new Date().toISOString(),
    profile: S.profile, programs: S.programs, requirements: S.requirements, cases: S.cases, photos,
  };
  const files = [{ name: BACKUP_JSON, input: JSON.stringify(data, null, 1) }];
  S.photos.forEach((p, i) => {
    files.push({ name: `photos/${p.id}.${extOf(p)}`, input: p.blob });
    if (p.thumb) files.push({ name: `thumbs/${p.id}.jpg`, input: p.thumb });
  });
  progress('Packing backup');
  const blob = await downloadZip(files).blob();
  const name = safeName(`Case Monitor backup - ${S.profile?.name || 'Doctor'} - ${todayISO()}`, 120) + '.zip';
  return { blob: new Blob([blob], { type: 'application/zip' }), filename: name };
}

// Reads a ZIP the app wrote (stored entries, no compression) without loading it all into memory.
async function readStoredZip(file) {
  const u8 = async (start, len) => new Uint8Array(await file.slice(start, start + len).arrayBuffer());
  const tailLen = Math.min(file.size, 66000);
  const tail = await u8(file.size - tailLen, tailLen);
  const tv = new DataView(tail.buffer);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip');
  let count = tv.getUint16(eocd + 10, true);
  let cdSize = tv.getUint32(eocd + 12, true);
  let cdOff = tv.getUint32(eocd + 16, true);
  if (cdOff === 0xFFFFFFFF || count === 0xFFFF || cdSize === 0xFFFFFFFF) {
    const loc = eocd - 20;
    if (loc < 0 || tv.getUint32(loc, true) !== 0x07064b50) throw new Error('zip64 locator missing');
    const z64 = Number(tv.getBigUint64(loc + 8, true));
    const rec = new DataView((await u8(z64, 56)).buffer);
    count = Number(rec.getBigUint64(32, true));
    cdSize = Number(rec.getBigUint64(40, true));
    cdOff = Number(rec.getBigUint64(48, true));
  }
  const cd = await u8(cdOff, cdSize);
  const v = new DataView(cd.buffer);
  const dec = new TextDecoder();
  const entries = {};
  let o = 0;
  for (let n = 0; n < count; n++) {
    if (v.getUint32(o, true) !== 0x02014b50) throw new Error('bad central directory');
    const method = v.getUint16(o + 10, true);
    let size = v.getUint32(o + 20, true);
    let usize = v.getUint32(o + 24, true);
    const nameLen = v.getUint16(o + 28, true), extraLen = v.getUint16(o + 30, true), commentLen = v.getUint16(o + 32, true);
    let local = v.getUint32(o + 42, true);
    const name = dec.decode(cd.subarray(o + 46, o + 46 + nameLen));
    let e = o + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = v.getUint16(e, true), len = v.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (usize === 0xFFFFFFFF) { usize = Number(v.getBigUint64(q, true)); q += 8; }
        if (size === 0xFFFFFFFF) { size = Number(v.getBigUint64(q, true)); q += 8; }
        if (local === 0xFFFFFFFF) { local = Number(v.getBigUint64(q, true)); q += 8; }
      }
      e += 4 + len;
    }
    if (method !== 0) throw new Error('compressed');
    entries[name] = { local, size };
    o = eEnd + commentLen;
  }
  const get = async name => {
    const en = entries[name];
    if (!en) return null;
    const lh = new DataView((await u8(en.local, 30)).buffer);
    const start = en.local + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    return file.slice(start, start + en.size);
  };
  return { names: Object.keys(entries), get };
}

async function readAnyZip(file) {
  try {
    return await readStoredZip(file);
  } catch (e) {
    await loadScript('vendor/jszip.min.js');
    const z = await window.JSZip.loadAsync(file);
    return { names: Object.keys(z.files), get: async name => (z.file(name) ? z.file(name).async('blob') : null) };
  }
}

export async function readBackup(file) {
  let zip;
  try { zip = await readAnyZip(file); } catch (e) { throw new Error(`${file.name} is not a Case Monitor backup.`); }
  const jsonBlob = await zip.get(BACKUP_JSON);
  if (!jsonBlob) throw new Error(`${file.name} is not a Case Monitor backup.`);
  const data = JSON.parse(await jsonBlob.text());
  if (data.format !== 'case-monitor-backup') throw new Error(`${file.name} is not a Case Monitor backup.`);
  const blobs = {};
  for (const p of data.photos || []) {
    const b = await zip.get(p.file);
    if (!b) continue;
    const thumb = await zip.get(`thumbs/${p.id}.jpg`);
    blobs[p.id] = { blob: new Blob([b], { type: p.type || 'image/jpeg' }), thumb: thumb ? new Blob([thumb], { type: 'image/jpeg' }) : null };
    delete p.file;
  }
  return { data, blobs };
}

export { isoOf };

(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e2) {
      throw err = [e2], e2;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // app/js/db.js
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
        if (!db.objectStoreNames.contains("programs")) db.createObjectStore("programs", { keyPath: "id" });
        if (!db.objectStoreNames.contains("requirements")) {
          const s2 = db.createObjectStore("requirements", { keyPath: "id" });
          s2.createIndex("programId", "programId");
        }
        if (!db.objectStoreNames.contains("cases")) {
          const s2 = db.createObjectStore("cases", { keyPath: "id" });
          s2.createIndex("programId", "programId");
        }
        if (!db.objectStoreNames.contains("photos")) {
          const s2 = db.createObjectStore("photos", { keyPath: "id" });
          s2.createIndex("caseId", "caseId");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  function done(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    });
  }
  function reqP(r2) {
    return new Promise((resolve, reject) => {
      r2.onsuccess = () => resolve(r2.result);
      r2.onerror = () => reject(r2.error);
    });
  }
  async function getAll(store) {
    const db = await open();
    return reqP(db.transaction(store).objectStore(store).getAll());
  }
  async function get(store, key) {
    const db = await open();
    return reqP(db.transaction(store).objectStore(store).get(key));
  }
  async function getMeta(key) {
    return get("meta", key);
  }
  async function setMeta(key, value) {
    const db = await open();
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put(value, key);
    return done(tx);
  }
  async function write(ops) {
    if (!ops.length) return;
    const db = await open();
    const stores = [...new Set(ops.map((o2) => o2.store))];
    const tx = db.transaction(stores, "readwrite");
    for (const o2 of ops) {
      const s2 = tx.objectStore(o2.store);
      if (o2.put) {
        if (o2.key !== void 0) s2.put(o2.put, o2.key);
        else s2.put(o2.put);
      } else s2.delete(o2.del);
    }
    return done(tx);
  }
  async function wipe() {
    const db = await open();
    const names = ["meta", "programs", "requirements", "cases", "photos"];
    const tx = db.transaction(names, "readwrite");
    names.forEach((n2) => tx.objectStore(n2).clear());
    return done(tx);
  }
  var DB_NAME, DB_VERSION, dbp;
  var init_db = __esm({
    "app/js/db.js"() {
      DB_NAME = "case-monitor";
      DB_VERSION = 1;
      dbp = null;
    }
  });

  // app/js/util.js
  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }
  function esc(s2) {
    return String(s2 ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
  function todayISO() {
    const d2 = /* @__PURE__ */ new Date();
    return isoOf(d2);
  }
  function isoOf(d2) {
    const p2 = (n2) => String(n2).padStart(2, "0");
    return `${d2.getFullYear()}-${p2(d2.getMonth() + 1)}-${p2(d2.getDate())}`;
  }
  function fmtDate(iso) {
    if (!iso) return "";
    const [y2, m, d2] = iso.split("-").map(Number);
    if (!y2 || !m || !d2) return iso;
    return `${String(d2).padStart(2, "0")} ${MONTHS[m - 1]} ${y2}`;
  }
  function monthLabel(iso) {
    const [y2, m] = iso.split("-").map(Number);
    return `${MONTHS[m - 1]} ${y2}`;
  }
  function daysBetween(fromISO, toISO) {
    const a2 = /* @__PURE__ */ new Date(fromISO + "T00:00:00");
    const b2 = /* @__PURE__ */ new Date(toISO + "T00:00:00");
    return Math.round((b2 - a2) / 864e5);
  }
  function fmtBytes(n2) {
    if (n2 < 1024) return n2 + " B";
    if (n2 < 1024 * 1024) return Math.round(n2 / 1024) + " KB";
    if (n2 < 1024 * 1024 * 1024) return (n2 / 1024 / 1024).toFixed(n2 < 10 * 1024 * 1024 ? 1 : 0) + " MB";
    return (n2 / 1024 / 1024 / 1024).toFixed(2) + " GB";
  }
  function safeName(s2, max = 60) {
    return String(s2 || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).replace(/[. ]+$/, "") || "Untitled";
  }
  function extOf(photo) {
    const fromName = (photo.name || "").match(/\.([a-z0-9]{2,5})$/i);
    if (fromName) return fromName[1].toLowerCase();
    const t2 = (photo.type || "").split("/")[1] || "jpg";
    return t2 === "jpeg" ? "jpg" : t2;
  }
  async function exifDate(file) {
    try {
      if (!/jpe?g/i.test(file.type) && !/\.jpe?g$/i.test(file.name || "")) return null;
      const buf = await file.slice(0, 256 * 1024).arrayBuffer();
      const v2 = new DataView(buf);
      if (v2.getUint16(0) !== 65496) return null;
      let off = 2;
      while (off + 4 < v2.byteLength) {
        const marker = v2.getUint16(off);
        const len = v2.getUint16(off + 2);
        if (marker === 65505 && v2.getUint32(off + 4) === 1165519206) {
          return readExifDate(v2, off + 10);
        }
        if ((marker & 65280) !== 65280) return null;
        off += 2 + len;
      }
    } catch (e2) {
    }
    return null;
  }
  function readExifDate(v2, tiff) {
    const le = v2.getUint16(tiff) === 18761;
    const u16 = (o2) => v2.getUint16(o2, le);
    const u32 = (o2) => v2.getUint32(o2, le);
    const readAscii = (o2, n2) => {
      let s2 = "";
      for (let i2 = 0; i2 < n2; i2++) {
        const c = v2.getUint8(o2 + i2);
        if (!c) break;
        s2 += String.fromCharCode(c);
      }
      return s2;
    };
    const scan = (ifd, want) => {
      const n2 = u16(ifd);
      const found = {};
      for (let i2 = 0; i2 < n2; i2++) {
        const e2 = ifd + 2 + i2 * 12;
        const tag = u16(e2);
        if (want.includes(tag)) {
          const count = u32(e2 + 4);
          found[tag] = tag === 34665 ? u32(e2 + 8) : readAscii(tiff + u32(e2 + 8), count);
        }
      }
      return found;
    };
    const ifd0 = scan(tiff + u32(tiff + 4), [306, 34665]);
    let raw = null;
    if (ifd0[34665]) {
      const sub = scan(tiff + ifd0[34665], [36867]);
      raw = sub[36867];
    }
    raw = raw || ifd0[306];
    const m = raw && raw.match(/^(\d{4}):(\d{2}):(\d{2})/);
    if (!m || m[1] === "0000") return null;
    return `${m[1]}-${m[2]}-${m[3]}`;
  }
  async function decode(blob) {
    if (window.createImageBitmap) {
      try {
        return await createImageBitmap(blob, { imageOrientation: "from-image" });
      } catch (e2) {
      }
    }
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function resize(blob, maxEdge, quality = 0.82) {
    const img = await decode(blob);
    const w0 = img.width, h0 = img.height;
    const k = Math.min(1, maxEdge / Math.max(w0, h0));
    const w2 = Math.max(1, Math.round(w0 * k)), h2 = Math.max(1, Math.round(h0 * k));
    const c = document.createElement("canvas");
    c.width = w2;
    c.height = h2;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w2, h2);
    ctx.drawImage(img, 0, 0, w2, h2);
    if (img.close) img.close();
    const out = await new Promise((r2) => c.toBlob(r2, "image/jpeg", quality));
    return { blob: out, width: w2, height: h2 };
  }
  async function saveBlob(blob, filename, preferShare) {
    const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
    if (preferShare && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        return "shared";
      } catch (e2) {
        if (e2.name === "AbortError") return "cancelled";
      }
    }
    const a2 = document.createElement("a");
    a2.href = URL.createObjectURL(blob);
    a2.download = filename;
    document.body.appendChild(a2);
    a2.click();
    setTimeout(() => {
      URL.revokeObjectURL(a2.href);
      a2.remove();
    }, 4e3);
    return "downloaded";
  }
  var MONTHS, isPhone;
  var init_util = __esm({
    "app/js/util.js"() {
      MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      isPhone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820;
    }
  });

  // app/js/store.js
  var store_exports = {};
  __export(store_exports, {
    S: () => S,
    byDate: () => byDate,
    caseNumber: () => caseNumber,
    casesOf: () => casesOf,
    customLabels: () => customLabels,
    deleteCase: () => deleteCase,
    deleteProgram: () => deleteProgram,
    load: () => load,
    markBackup: () => markBackup,
    merge: () => merge,
    newCaseDefaults: () => newCaseDefaults,
    photosOf: () => photosOf,
    program: () => program,
    reqsOf: () => reqsOf,
    reset: () => reset,
    saveCase: () => saveCase,
    saveProfile: () => saveProfile,
    saveProgram: () => saveProgram,
    setCurrentProgram: () => setCurrentProgram,
    supervisors: () => supervisors,
    tally: () => tally
  });
  async function load() {
    const [profile, cur, lastBackupAt, programs, requirements, cases, photos] = await Promise.all([
      getMeta("profile"),
      getMeta("currentProgramId"),
      getMeta("lastBackupAt"),
      getAll("programs"),
      getAll("requirements"),
      getAll("cases"),
      getAll("photos")
    ]);
    Object.assign(S, { profile: profile || null, currentProgramId: cur || null, lastBackupAt: lastBackupAt || null, programs, requirements, cases, photos });
    if (!S.programs.find((p2) => p2.id === S.currentProgramId)) S.currentProgramId = S.programs[0]?.id || null;
  }
  function program(id = S.currentProgramId) {
    return S.programs.find((p2) => p2.id === id) || null;
  }
  function reqsOf(programId = S.currentProgramId) {
    return S.requirements.filter((r2) => r2.programId === programId).sort((a2, b2) => a2.order - b2.order);
  }
  function casesOf(programId = S.currentProgramId) {
    return S.cases.filter((c) => c.programId === programId);
  }
  function photosOf(caseId) {
    return S.photos.filter((p2) => p2.caseId === caseId).sort((a2, b2) => a2.order - b2.order);
  }
  function byDate(a2, b2) {
    return a2.date < b2.date ? -1 : a2.date > b2.date ? 1 : a2.createdAt < b2.createdAt ? -1 : a2.createdAt > b2.createdAt ? 1 : 0;
  }
  function caseNumber(c) {
    const list = S.cases.filter((x) => x.requirementId === c.requirementId).sort(byDate);
    return list.findIndex((x) => x.id === c.id) + 1;
  }
  function tally(programId = S.currentProgramId) {
    const reqs = reqsOf(programId);
    const cases = casesOf(programId);
    const rows = reqs.map((r2) => {
      const done2 = cases.filter((c) => c.requirementId === r2.id).length;
      return { req: r2, done: done2, needed: r2.target, left: Math.max(0, r2.target - done2) };
    });
    const needed = rows.reduce((s2, r2) => s2 + r2.needed, 0);
    const counted = rows.reduce((s2, r2) => s2 + Math.min(r2.done, r2.needed), 0);
    const logged = cases.length;
    return { rows, needed, counted, logged, left: needed - counted };
  }
  async function saveProfile(profile) {
    S.profile = { ...S.profile, ...profile };
    await setMeta("profile", S.profile);
  }
  async function setCurrentProgram(id) {
    S.currentProgramId = id;
    await setMeta("currentProgramId", id);
  }
  async function markBackup() {
    S.lastBackupAt = now();
    await setMeta("lastBackupAt", S.lastBackupAt);
  }
  async function saveProgram(data, reqs) {
    const existing = data.id && program(data.id);
    const p2 = existing ? { ...existing, ...data, updatedAt: now() } : { id: uid(), createdAt: now(), updatedAt: now(), ...data };
    const ops = [{ store: "programs", put: p2 }];
    const keep = /* @__PURE__ */ new Set();
    const nextReqs = reqs.map((r2, i2) => {
      const old = r2.id && S.requirements.find((x) => x.id === r2.id);
      const rec = old ? { ...old, name: r2.name, target: r2.target, order: i2, updatedAt: now() } : { id: uid(), programId: p2.id, name: r2.name, target: r2.target, order: i2, createdAt: now(), updatedAt: now() };
      keep.add(rec.id);
      ops.push({ store: "requirements", put: rec });
      return rec;
    });
    const removed = S.requirements.filter((r2) => r2.programId === p2.id && !keep.has(r2.id));
    removed.forEach((r2) => ops.push({ store: "requirements", del: r2.id }));
    await write(ops);
    S.programs = S.programs.filter((x) => x.id !== p2.id).concat(p2);
    S.requirements = S.requirements.filter((r2) => r2.programId !== p2.id).concat(nextReqs);
    if (!S.currentProgramId) await setCurrentProgram(p2.id);
    return p2;
  }
  async function deleteProgram(id) {
    const cases = S.cases.filter((c) => c.programId === id);
    const caseIds = new Set(cases.map((c) => c.id));
    const photos = S.photos.filter((p2) => caseIds.has(p2.caseId));
    const reqs = S.requirements.filter((r2) => r2.programId === id);
    await write([
      { store: "programs", del: id },
      ...reqs.map((r2) => ({ store: "requirements", del: r2.id })),
      ...cases.map((c) => ({ store: "cases", del: c.id })),
      ...photos.map((p2) => ({ store: "photos", del: p2.id }))
    ]);
    S.programs = S.programs.filter((p2) => p2.id !== id);
    S.requirements = S.requirements.filter((r2) => r2.programId !== id);
    S.cases = S.cases.filter((c) => c.programId !== id);
    S.photos = S.photos.filter((p2) => !caseIds.has(p2.caseId));
    if (S.currentProgramId === id) await setCurrentProgram(S.programs[0]?.id || null);
  }
  async function saveCase(data, photos) {
    const existing = data.id && S.cases.find((c2) => c2.id === data.id);
    const c = existing ? { ...existing, ...data, updatedAt: now() } : { id: uid(), createdAt: now(), updatedAt: now(), ...data };
    const ops = [{ store: "cases", put: c }];
    const keep = /* @__PURE__ */ new Set();
    const recs = photos.map((p2, i2) => {
      const old = p2.id && S.photos.find((x) => x.id === p2.id);
      const rec = old ? { ...old, tag: p2.tag, order: i2, updatedAt: now() } : { id: uid(), caseId: c.id, blob: p2.blob, thumb: p2.thumb, name: p2.name, type: p2.type, size: p2.size, tag: p2.tag, takenAt: p2.takenAt || null, order: i2, createdAt: now(), updatedAt: now() };
      keep.add(rec.id);
      ops.push({ store: "photos", put: rec });
      return rec;
    });
    const removed = S.photos.filter((p2) => p2.caseId === c.id && !keep.has(p2.id));
    removed.forEach((p2) => ops.push({ store: "photos", del: p2.id }));
    await write(ops);
    S.cases = S.cases.filter((x) => x.id !== c.id).concat(c);
    S.photos = S.photos.filter((p2) => p2.caseId !== c.id).concat(recs);
    return c;
  }
  async function deleteCase(id) {
    const photos = S.photos.filter((p2) => p2.caseId === id);
    await write([{ store: "cases", del: id }, ...photos.map((p2) => ({ store: "photos", del: p2.id }))]);
    S.cases = S.cases.filter((c) => c.id !== id);
    S.photos = S.photos.filter((p2) => p2.caseId !== id);
  }
  function customLabels() {
    const count = {};
    S.cases.forEach((c) => (c.custom || []).forEach((f2) => {
      if (f2.label) count[f2.label] = (count[f2.label] || 0) + 1;
    }));
    return Object.keys(count).sort((a2, b2) => count[b2] - count[a2]);
  }
  function supervisors() {
    const seen = /* @__PURE__ */ new Map();
    [...S.cases].sort((a2, b2) => (b2.updatedAt || "").localeCompare(a2.updatedAt || "")).forEach((c) => {
      if (c.supervisor && !seen.has(c.supervisor)) seen.set(c.supervisor, 1);
    });
    return [...seen.keys()];
  }
  function newCaseDefaults() {
    const last = [...S.cases].sort((a2, b2) => (b2.createdAt || "").localeCompare(a2.createdAt || ""))[0];
    return { date: todayISO(), supervisor: last?.supervisor || "" };
  }
  async function merge(data, photoBlobs) {
    const ops = [];
    let added = 0, updated = 0;
    const mergeStore = (store, list, cur) => {
      const next = [...cur];
      for (const rec of list) {
        const i2 = next.findIndex((x) => x.id === rec.id);
        if (i2 === -1) {
          next.push(rec);
          ops.push({ store, put: rec });
          if (store === "cases") added++;
        } else if ((rec.updatedAt || "") > (next[i2].updatedAt || "")) {
          const keepBlob = store === "photos" ? { blob: next[i2].blob, thumb: next[i2].thumb } : {};
          const merged = { ...rec, ...keepBlob };
          next[i2] = merged;
          ops.push({ store, put: merged });
          if (store === "cases") updated++;
        }
      }
      return next;
    };
    S.programs = mergeStore("programs", data.programs || [], S.programs);
    S.requirements = mergeStore("requirements", data.requirements || [], S.requirements);
    S.cases = mergeStore("cases", data.cases || [], S.cases);
    const photoRecs = (data.photos || []).map((p2) => ({ ...p2, blob: photoBlobs[p2.id]?.blob, thumb: photoBlobs[p2.id]?.thumb })).filter((p2) => p2.blob);
    S.photos = mergeStore("photos", photoRecs, S.photos);
    if (!S.profile && data.profile) {
      S.profile = data.profile;
      ops.push({ store: "meta", key: "profile", put: data.profile });
    }
    await write(ops);
    if (!program(S.currentProgramId)) await setCurrentProgram(S.programs[0]?.id || null);
    return { added, updated };
  }
  async function reset() {
    await wipe();
    Object.assign(S, { profile: null, currentProgramId: null, lastBackupAt: null, programs: [], requirements: [], cases: [], photos: [] });
  }
  var S, now;
  var init_store = __esm({
    "app/js/store.js"() {
      init_db();
      init_util();
      S = {
        profile: null,
        // {name}
        currentProgramId: null,
        lastBackupAt: null,
        // ISO datetime
        programs: [],
        requirements: [],
        cases: [],
        photos: []
        // records include blob and thumb
      };
      now = () => (/* @__PURE__ */ new Date()).toISOString();
    }
  });

  // app/vendor/client-zip.js
  function o(e2, i2, r2) {
    void 0 === i2 || i2 instanceof Date || (i2 = new Date(i2));
    const o2 = void 0 !== e2;
    if (r2 || (r2 = o2 ? 436 : 509), e2 instanceof File) return { isFile: o2, t: i2 || new Date(e2.lastModified), bytes: e2.stream(), mode: r2 };
    if (e2 instanceof Response) return { isFile: o2, t: i2 || new Date(e2.headers.get("Last-Modified") || Date.now()), bytes: e2.body, mode: r2 };
    if (void 0 === i2) i2 = /* @__PURE__ */ new Date();
    else if (isNaN(i2)) throw new Error("Invalid modification date.");
    if (!o2) return { isFile: o2, t: i2, mode: r2 };
    if ("string" == typeof e2) return { isFile: o2, t: i2, bytes: t(e2), mode: r2 };
    if (e2 instanceof Blob) return { isFile: o2, t: i2, bytes: e2.stream(), mode: r2 };
    if (e2 instanceof Uint8Array || e2 instanceof ReadableStream) return { isFile: o2, t: i2, bytes: e2, mode: r2 };
    if (e2 instanceof ArrayBuffer || ArrayBuffer.isView(e2)) return { isFile: o2, t: i2, bytes: n(e2), mode: r2 };
    if (Symbol.asyncIterator in e2) return { isFile: o2, t: i2, bytes: f(e2[Symbol.asyncIterator]()), mode: r2 };
    throw new TypeError("Unsupported input format.");
  }
  function f(e2, n2 = e2) {
    return new ReadableStream({ async pull(n3) {
      let t2 = 0;
      for (; n3.desiredSize > t2; ) {
        const i2 = await e2.next();
        if (!i2.value) {
          n3.close();
          break;
        }
        {
          const e3 = a(i2.value);
          n3.enqueue(e3), t2 += e3.byteLength;
        }
      }
    }, async cancel(e3) {
      await n2.throw?.(e3);
    } });
  }
  function a(e2) {
    return "string" == typeof e2 ? t(e2) : e2 instanceof Uint8Array ? e2 : n(e2);
  }
  function s(e2, i2, r2) {
    let [o2, f2] = (function(e3) {
      return e3 ? e3 instanceof Uint8Array ? [e3, 1] : ArrayBuffer.isView(e3) || e3 instanceof ArrayBuffer ? [n(e3), 1] : [t(e3), 0] : [void 0, 0];
    })(i2);
    if (e2 instanceof File) return { i: d(o2 || t(e2.name)), o: BigInt(e2.size), u: f2 };
    if (e2 instanceof Response) {
      const n2 = e2.headers.get("content-disposition"), i3 = n2 && n2.match(/;\s*filename\*?\s*=\s*(?:UTF-\d+''|)["']?([^;"'\r\n]*)["']?(?:;|$)/i), a2 = i3 && i3[1] || e2.url && new URL(e2.url).pathname.split("/").findLast(Boolean), s2 = a2 && decodeURIComponent(a2), u2 = r2 || +e2.headers.get("content-length");
      return { i: d(o2 || t(s2)), o: BigInt(u2), u: f2 };
    }
    return o2 = d(o2, void 0 !== e2 || void 0 !== r2), "string" == typeof e2 ? { i: o2, o: BigInt(t(e2).length), u: f2 } : e2 instanceof Blob ? { i: o2, o: BigInt(e2.size), u: f2 } : e2 instanceof ArrayBuffer || ArrayBuffer.isView(e2) ? { i: o2, o: BigInt(e2.byteLength), u: f2 } : { i: o2, o: u(e2, r2), u: f2 };
  }
  function u(e2, n2) {
    return n2 > -1 ? BigInt(n2) : e2 ? void 0 : 0n;
  }
  function d(e2, n2 = 1) {
    if (!e2 || e2.every(((c) => 47 === c))) throw new Error("The file must have a name.");
    if (n2) for (; 47 === e2[e2.length - 1]; ) e2 = e2.subarray(0, -1);
    else 47 !== e2[e2.length - 1] && (e2 = new Uint8Array([...e2, 47]));
    return e2;
  }
  function y(e2, n2 = 0) {
    n2 = ~n2;
    for (var t2 = 0, i2 = e2.length; t2 < i2; t2++) n2 = n2 >>> 8 ^ l[255 & n2 ^ e2[t2]];
    return ~n2 >>> 0;
  }
  function w(e2, n2, t2 = 0) {
    const i2 = e2.getSeconds() >> 1 | e2.getMinutes() << 5 | e2.getHours() << 11, r2 = e2.getDate() | e2.getMonth() + 1 << 5 | e2.getFullYear() - 1980 << 9;
    n2.setUint16(t2, i2, 1), n2.setUint16(t2 + 2, r2, 1);
  }
  function B({ i: e2, u: n2 }, t2) {
    return 8 * (!n2 || (t2 ?? (function(e3) {
      try {
        b.decode(e3);
      } catch {
        return 0;
      }
      return 1;
    })(e2)));
  }
  function p(t2, i2 = 0) {
    const r2 = e(30);
    return r2.setUint32(0, 1347093252), r2.setUint32(4, 754976768 | i2), w(t2.t, r2, 10), r2.setUint16(26, t2.i.length, 1), n(r2);
  }
  async function* g(e2) {
    let { bytes: n2 } = e2;
    if ("then" in n2 && (n2 = await n2), n2 instanceof Uint8Array) yield n2, e2.l = y(n2, 0), e2.o = BigInt(n2.length);
    else {
      e2.o = 0n;
      const t2 = n2.getReader();
      for (; ; ) {
        const { value: n3, done: i2 } = await t2.read();
        if (i2) break;
        e2.l = y(n3, e2.l), e2.o += BigInt(n3.length), yield n3;
      }
    }
  }
  function I(t2, r2) {
    const o2 = e(16 + (r2 ? 8 : 0));
    return o2.setUint32(0, 1347094280), o2.setUint32(4, t2.isFile ? t2.l : 0, 1), r2 ? (o2.setBigUint64(8, t2.o, 1), o2.setBigUint64(16, t2.o, 1)) : (o2.setUint32(8, i(t2.o), 1), o2.setUint32(12, i(t2.o), 1)), n(o2);
  }
  function v(t2, r2, o2 = 0, f2 = 0) {
    const a2 = e(46);
    return a2.setUint32(0, 1347092738), a2.setUint32(4, 755182848), a2.setUint16(8, 2048 | o2), w(t2.t, a2, 12), a2.setUint32(16, t2.isFile ? t2.l : 0, 1), a2.setUint32(20, i(t2.o), 1), a2.setUint32(24, i(t2.o), 1), a2.setUint16(28, t2.i.length, 1), a2.setUint16(30, f2, 1), a2.setUint16(40, t2.mode | (t2.isFile ? 32768 : 16384), 1), a2.setUint32(42, i(r2), 1), n(a2);
  }
  function h(t2, i2, r2) {
    const o2 = e(r2);
    return o2.setUint16(0, 1, 1), o2.setUint16(2, r2 - 4, 1), 16 & r2 && (o2.setBigUint64(4, t2.o, 1), o2.setBigUint64(12, t2.o, 1)), o2.setBigUint64(r2 - 8, i2, 1), n(o2);
  }
  function D(e2) {
    return e2 instanceof File || e2 instanceof Response ? [[e2], [e2]] : [[e2.input, e2.name, e2.size], [e2.input, e2.lastModified, e2.mode]];
  }
  function A(e2, n2 = {}) {
    const t2 = { "Content-Type": "application/zip", "Content-Disposition": "attachment" };
    return ("bigint" == typeof n2.length || Number.isInteger(n2.length)) && n2.length > 0 && (t2["Content-Length"] = String(n2.length)), n2.metadata && (t2["Content-Length"] = String(S2(n2.metadata))), new Response(N(e2, n2), { headers: t2 });
  }
  function N(t2, a2 = {}) {
    const u2 = (function(e2) {
      const n2 = e2[Symbol.iterator in e2 ? Symbol.iterator : Symbol.asyncIterator]();
      return { async next() {
        const e3 = await n2.next();
        if (e3.done) return e3;
        const [t3, i2] = D(e3.value);
        return { done: 0, value: Object.assign(o(...i2), s(...t3)) };
      }, throw: n2.throw?.bind(n2), [Symbol.asyncIterator]() {
        return this;
      } };
    })(t2);
    return f((async function* (t3, o2) {
      const f2 = [];
      let a3 = 0n, s2 = 0n, u3 = 0;
      for await (const e2 of t3) {
        const n2 = B(e2, o2.buffersAreUTF8);
        yield p(e2, n2), yield new Uint8Array(e2.i), e2.isFile && (yield* g(e2));
        const t4 = e2.o >= 0xffffffffn, i2 = 12 * (a3 >= 0xffffffffn) | 28 * t4;
        yield I(e2, t4), f2.push(v(e2, a3, n2, i2)), f2.push(e2.i), i2 && f2.push(h(e2, a3, i2)), t4 && (a3 += 8n), s2++, a3 += BigInt(46 + e2.i.length) + e2.o, u3 || (u3 = t4);
      }
      let d2 = 0n;
      for (const e2 of f2) yield e2, d2 += BigInt(e2.length);
      if (u3 || a3 >= 0xffffffffn) {
        const t4 = e(76);
        t4.setUint32(0, 1347094022), t4.setBigUint64(4, BigInt(44), 1), t4.setUint32(12, 755182848), t4.setBigUint64(24, s2, 1), t4.setBigUint64(32, s2, 1), t4.setBigUint64(40, d2, 1), t4.setBigUint64(48, a3, 1), t4.setUint32(56, 1347094023), t4.setBigUint64(64, a3 + d2, 1), t4.setUint32(72, 1, 1), yield n(t4);
      }
      const l2 = e(22);
      l2.setUint32(0, 1347093766), l2.setUint16(8, r(s2), 1), l2.setUint16(10, r(s2), 1), l2.setUint32(12, i(d2), 1), l2.setUint32(16, i(a3), 1), yield n(l2);
    })(u2, a2), u2);
  }
  var e, n, t, i, r, l, b, S2;
  var init_client_zip = __esm({
    "app/vendor/client-zip.js"() {
      "stream" in Blob.prototype || Object.defineProperty(Blob.prototype, "stream", { value() {
        return new Response(this).body;
      } }), "setBigUint64" in DataView.prototype || Object.defineProperty(DataView.prototype, "setBigUint64", { value(e2, n2, t2) {
        const i2 = Number(0xffffffffn & n2), r2 = Number(n2 >> 32n);
        this.setUint32(e2 + (t2 ? 0 : 4), i2, t2), this.setUint32(e2 + (t2 ? 4 : 0), r2, t2);
      } });
      e = (e2) => new DataView(new ArrayBuffer(e2));
      n = (e2) => new Uint8Array(e2.buffer || e2);
      t = (e2) => new TextEncoder().encode(String(e2));
      i = (e2) => Math.min(4294967295, Number(e2));
      r = (e2) => Math.min(65535, Number(e2));
      l = new Uint32Array(256);
      for (let e2 = 0; e2 < 256; ++e2) {
        let n2 = e2;
        for (let e3 = 0; e3 < 8; ++e3) n2 = n2 >>> 1 ^ (1 & n2 && 3988292384);
        l[e2] = n2;
      }
      b = new TextDecoder("utf8", { fatal: 1 });
      S2 = (e2) => (function(e3) {
        let n2 = BigInt(22), t2 = 0n, i2 = 0;
        for (const r2 of e3) {
          if (!r2.i) throw new Error("Every file must have a non-empty name.");
          if (void 0 === r2.o) throw new Error(`Missing size for file "${new TextDecoder().decode(r2.i)}".`);
          const e4 = r2.o >= 0xffffffffn, o2 = t2 >= 0xffffffffn;
          t2 += BigInt(46 + r2.i.length + (e4 && 8)) + r2.o, n2 += BigInt(r2.i.length + 46 + (12 * o2 | 28 * e4)), i2 || (i2 = e4);
        }
        return (i2 || t2 >= 0xffffffffn) && (n2 += BigInt(76)), n2 + t2;
      })((function* (e3) {
        for (const n2 of e3) yield s(...D(n2)[0]);
      })(e2));
    }
  });

  // app/js/seal-data.js
  var SEAL;
  var init_seal_data = __esm({
    "app/js/seal-data.js"() {
      SEAL = "data:image/png;base64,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";
    }
  });

  // app/js/export.js
  var export_exports = {};
  __export(export_exports, {
    buildBackup: () => buildBackup,
    buildExcel: () => buildExcel,
    buildPDF: () => buildPDF,
    buildSubmission: () => buildSubmission,
    isoOf: () => isoOf,
    readBackup: () => readBackup,
    selectCases: () => selectCases,
    submissionBaseName: () => submissionBaseName
  });
  function loadScript(src) {
    if (!loaded[src]) {
      loaded[src] = new Promise((resolve, reject) => {
        const s2 = document.createElement("script");
        s2.src = src;
        s2.onload = resolve;
        s2.onerror = () => reject(new Error(src + " could not be loaded."));
        document.head.appendChild(s2);
      });
    }
    return loaded[src];
  }
  function selectCases({ programId, from, to, reqIds }) {
    const reqs = reqsOf(programId);
    const order = new Map(reqs.map((r2, i2) => [r2.id, i2]));
    return casesOf(programId).filter((c) => (!from || c.date >= from) && (!to || c.date <= to) && (!reqIds || reqIds.includes(c.requirementId))).sort((a2, b2) => order.get(a2.requirementId) - order.get(b2.requirementId) || byDate(a2, b2));
  }
  function reqFolder(r2) {
    return `${pad(r2.order + 1, 2)} ${safeName(r2.name, 50)}`;
  }
  function caseFolder(c) {
    const who = c.patient ? " - " + safeName(c.patient, 30) : "";
    return `Case ${pad(caseNumber(c), 3)} - ${c.date}${who}`;
  }
  function photoNames(c) {
    const count = {};
    return photosOf(c.id).map((p2) => {
      const tag = p2.tag || "Photo";
      count[tag] = (count[tag] || 0) + 1;
      return { photo: p2, label: `${tag} ${count[tag]}`, file: `${tag} ${count[tag]}.${extOf(p2)}` };
    });
  }
  function submissionBaseName(programId) {
    const p2 = program(programId);
    return safeName(`${S.profile?.name || "Doctor"} - ${p2?.name || "Program"} - ${fmtDate(todayISO())}`, 120);
  }
  function customLabelsFor(cases) {
    const labels = [];
    cases.forEach((c) => (c.custom || []).forEach((f2) => {
      if (f2.label && !labels.includes(f2.label)) labels.push(f2.label);
    }));
    return labels;
  }
  async function buildExcel(opts) {
    await loadScript("vendor/exceljs.min.js");
    const p2 = program(opts.programId);
    const reqs = reqsOf(opts.programId);
    const cases = selectCases(opts);
    const labels = customLabelsFor(cases);
    const wb = new window.ExcelJS.Workbook();
    wb.creator = "Case Monitor";
    wb.created = /* @__PURE__ */ new Date();
    const HEAD = { font: { bold: true, color: { argb: "FFFFFFFF" } }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF14497A" } }, alignment: { vertical: "middle" } };
    const styleHead = (row) => row.eachCell((cell) => {
      cell.font = HEAD.font;
      cell.fill = HEAD.fill;
      cell.alignment = HEAD.alignment;
    });
    const toDate = (iso) => {
      const [y2, m, d2] = iso.split("-").map(Number);
      return new Date(Date.UTC(y2, m - 1, d2));
    };
    const sum = wb.addWorksheet("Summary");
    sum.columns = [{ width: 34 }, { width: 12 }, { width: 12 }, { width: 12 }];
    const info = [
      ["Doctor", S.profile?.name || ""],
      ["Program", p2?.name || ""],
      ["Institution", p2?.institution || ""],
      ["Deadline", p2?.deadline ? fmtDate(p2.deadline) : "None set"],
      ["Exported", fmtDate(todayISO())]
    ];
    if (opts.from || opts.to) info.push(["Cases dated", `${opts.from ? fmtDate(opts.from) : "start"} to ${opts.to ? fmtDate(opts.to) : "today"}`]);
    info.forEach(([k, v2]) => {
      const r2 = sum.addRow([k, v2]);
      r2.getCell(1).font = { bold: true };
    });
    sum.addRow([]);
    styleHead(sum.addRow(["Procedure", "Needed", "Done", "Left"]));
    const t2 = tally(opts.programId);
    t2.rows.forEach((r2) => sum.addRow([r2.req.name, r2.needed, r2.done, r2.left]));
    const tot = sum.addRow(["Total", t2.needed, t2.rows.reduce((s2, r2) => s2 + r2.done, 0), t2.left]);
    tot.font = { bold: true };
    const baseCols = [
      { header: "Case no.", key: "no", width: 9 },
      { header: "Date performed", key: "date", width: 15, style: { numFmt: "dd mmm yyyy" } },
      { header: "Patient", key: "patient", width: 16 },
      { header: "Age", key: "age", width: 7 },
      { header: "Sex", key: "sex", width: 8 },
      { header: "Area treated", key: "area", width: 22 },
      { header: "Supervising doctor", key: "supervisor", width: 24 },
      { header: "Notes", key: "notes", width: 40 },
      ...labels.map((l2, i2) => ({ header: l2, key: "x" + i2, width: Math.min(30, Math.max(12, l2.length + 4)) })),
      { header: "Photos", key: "photos", width: 8 },
      { header: "Photo folder", key: "folder", width: 50 }
    ];
    const rowFor = (c) => {
      const r2 = reqs.find((x) => x.id === c.requirementId);
      const folder = `Photos/${reqFolder(r2)}/${caseFolder(c)}`;
      const row = {
        no: caseNumber(c),
        date: toDate(c.date),
        patient: c.patient || "",
        age: c.age === "" || c.age == null ? "" : Number(c.age),
        sex: c.sex || "",
        area: c.area || "",
        supervisor: c.supervisor || "",
        notes: c.notes || "",
        photos: photosOf(c.id).length,
        folder: opts.photos && photosOf(c.id).length ? { text: folder, hyperlink: folder + "/" } : ""
      };
      labels.forEach((l2, i2) => {
        row["x" + i2] = (c.custom || []).find((f2) => f2.label === l2)?.value || "";
      });
      return row;
    };
    const addSheet = (name, list, withProcedure) => {
      const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
      ws.columns = withProcedure ? [{ header: "Procedure", key: "procedure", width: 26 }, ...baseCols] : baseCols;
      list.forEach((c) => {
        const row = rowFor(c);
        if (withProcedure) row.procedure = reqs.find((x) => x.id === c.requirementId)?.name || "";
        const added = ws.addRow(row);
        added.alignment = { vertical: "top", wrapText: true };
      });
      styleHead(ws.getRow(1));
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
    };
    addSheet("All cases", cases, true);
    const used = /* @__PURE__ */ new Set(["Summary", "All cases"]);
    reqs.forEach((r2) => {
      const list = cases.filter((c) => c.requirementId === r2.id);
      if (!list.length) return;
      let name = r2.name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Procedure";
      let k = 2;
      while (used.has(name.toLowerCase()) || used.has(name)) name = name.slice(0, 28) + " " + k++;
      used.add(name);
      addSheet(name, list, false);
    });
    const buf = await wb.xlsx.writeBuffer();
    return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  async function buildPDF(opts, progress = () => {
  }) {
    await loadScript("vendor/jspdf.umd.min.js");
    const { jsPDF } = window.jspdf;
    const p2 = program(opts.programId);
    const reqs = reqsOf(opts.programId);
    const cases = selectCases(opts);
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const W = 210, H = 297, M = 15, CW = W - 2 * M, BOTTOM = H - 18;
    const ink = () => doc.setTextColor(27, 34, 44);
    const meta = () => doc.setTextColor(107, 118, 134);
    try {
      doc.addImage(SEAL, "PNG", M, 14, 24, 24);
    } catch (e2) {
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    ink();
    doc.text(p2?.institution || "", M + 30, 22, { maxWidth: CW - 30 });
    doc.setFont("helvetica", "normal");
    meta();
    doc.text(p2?.name || "", M + 30, 29, { maxWidth: CW - 30 });
    doc.setDrawColor(207, 213, 222);
    doc.line(M, 44, W - M, 44);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    ink();
    doc.text("Case report", M, 60);
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    let y2 = 72;
    const kv = (k, v2) => {
      meta();
      doc.setFontSize(9.5);
      doc.text(k, M, y2);
      ink();
      doc.setFontSize(12);
      doc.text(String(v2), M + 42, y2, { maxWidth: CW - 42 });
      y2 += 8;
    };
    kv("Doctor", S.profile?.name || "");
    kv("Program", p2?.name || "");
    kv("Deadline", p2?.deadline ? fmtDate(p2.deadline) : "None set");
    kv("Prepared", fmtDate(todayISO()));
    kv("Cases in report", cases.length);
    if (opts.from || opts.to) kv("Cases dated", `${opts.from ? fmtDate(opts.from) : "start"} to ${opts.to ? fmtDate(opts.to) : "today"}`);
    y2 += 6;
    const cols = [M, W - M - 60, W - M - 35, W - M - 10];
    doc.setFillColor(20, 73, 122);
    doc.rect(M, y2 - 5.5, CW, 8, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Procedure", cols[0] + 2, y2);
    doc.text("Needed", cols[1], y2, { align: "right" });
    doc.text("Done", cols[2], y2, { align: "right" });
    doc.text("Left", cols[3], y2, { align: "right" });
    doc.setFont("helvetica", "normal");
    ink();
    y2 += 8;
    const t2 = tally(opts.programId);
    t2.rows.forEach((r2) => {
      if (y2 > BOTTOM - 10) {
        doc.addPage();
        y2 = 20;
      }
      doc.text(doc.splitTextToSize(r2.req.name, cols[1] - M - 30)[0], cols[0] + 2, y2);
      doc.text(String(r2.needed), cols[1], y2, { align: "right" });
      doc.text(String(r2.done), cols[2], y2, { align: "right" });
      doc.text(String(r2.left), cols[3], y2, { align: "right" });
      doc.setDrawColor(228, 232, 237);
      doc.line(M, y2 + 2.5, W - M, y2 + 2.5);
      y2 += 7.5;
    });
    doc.setFont("helvetica", "bold");
    doc.text("Total", cols[0] + 2, y2);
    doc.text(String(t2.needed), cols[1], y2, { align: "right" });
    doc.text(String(t2.rows.reduce((s2, r2) => s2 + r2.done, 0)), cols[2], y2, { align: "right" });
    doc.text(String(t2.left), cols[3], y2, { align: "right" });
    const totalPhotos = cases.reduce((s2, c) => s2 + photosOf(c.id).length, 0);
    let photoDone = 0;
    for (const c of cases) {
      const r2 = reqs.find((x) => x.id === c.requirementId);
      const n2 = caseNumber(c);
      doc.addPage();
      y2 = 20;
      const header = (cont) => {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(15);
        ink();
        doc.text(r2.name, M, y2, { maxWidth: CW - 40 });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(11);
        meta();
        doc.text(fmtDate(c.date), W - M, y2, { align: "right" });
        y2 += 6.5;
        doc.text(`Case ${n2} of ${r2.target}${cont ? ", continued" : ""}`, M, y2);
        y2 += 4;
        doc.setDrawColor(207, 213, 222);
        doc.line(M, y2, W - M, y2);
        y2 += 7;
      };
      header(false);
      const fields = [
        ["Patient", c.patient],
        ["Age", c.age],
        ["Sex", c.sex],
        ["Area treated", c.area],
        ["Supervising doctor", c.supervisor],
        ...(c.custom || []).filter((f2) => f2.label || f2.value).map((f2) => [f2.label, f2.value])
      ].filter(([, v2]) => v2 !== "" && v2 != null);
      const colW = (CW - 8) / 2;
      for (let i2 = 0; i2 < fields.length; i2 += 2) {
        let rowH = 0;
        [fields[i2], fields[i2 + 1]].forEach((f2, j) => {
          if (!f2) return;
          const x = M + j * (colW + 8);
          meta();
          doc.setFontSize(8.5);
          doc.text(String(f2[0]), x, y2);
          ink();
          doc.setFontSize(11);
          const lines = doc.splitTextToSize(String(f2[1]), colW);
          doc.text(lines, x, y2 + 5);
          rowH = Math.max(rowH, 5 + lines.length * 5);
        });
        y2 += rowH + 3;
      }
      if (c.notes) {
        meta();
        doc.setFontSize(8.5);
        doc.text("Notes", M, y2);
        ink();
        doc.setFontSize(11);
        const lines = doc.splitTextToSize(c.notes, CW);
        doc.text(lines, M, y2 + 5);
        y2 += 5 + lines.length * 5 + 3;
      }
      y2 += 3;
      const named = photoNames(c);
      if (!named.length) {
        meta();
        doc.setFontSize(10);
        doc.text("No photos attached.", M, y2);
        continue;
      }
      const PW = (CW - 6) / 2, PH = 85;
      for (let i2 = 0; i2 < named.length; i2 += 2) {
        const pair = [];
        for (const item of named.slice(i2, i2 + 2)) {
          photoDone++;
          progress(`Photo ${photoDone} of ${totalPhotos}`);
          try {
            const img = await resize(item.photo.blob, 1400, 0.8);
            const buf = new Uint8Array(await img.blob.arrayBuffer());
            const k = Math.min(PW / img.width, PH / img.height);
            pair.push({ ...item, buf, w: img.width * k, h: img.height * k });
          } catch (e2) {
            pair.push({ ...item, failed: true, w: PW, h: 12 });
          }
        }
        const rowH = Math.max(...pair.map((q) => q.h)) + 8;
        if (y2 + rowH > BOTTOM) {
          doc.addPage();
          y2 = 20;
          header(true);
        }
        pair.forEach((q, j) => {
          const x = M + j * (PW + 6);
          if (q.failed) {
            meta();
            doc.setFontSize(9);
            doc.text(`${q.photo.name || q.label} could not be read.`, x, y2 + 6, { maxWidth: PW });
          } else {
            doc.addImage(q.buf, "JPEG", x + (PW - q.w) / 2, y2, q.w, q.h, void 0, "FAST");
          }
          meta();
          doc.setFontSize(9);
          doc.text(q.label, x + PW / 2, y2 + q.h + 4.5, { align: "center" });
        });
        y2 += rowH + 2;
      }
    }
    const pages = doc.getNumberOfPages();
    for (let i2 = 1; i2 <= pages; i2++) {
      doc.setPage(i2);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      meta();
      doc.text(`${S.profile?.name || ""}  |  ${p2?.name || ""}`, M, H - 9, { maxWidth: CW - 60 });
      doc.text(`Page ${i2} of ${pages}`, W - M, H - 9, { align: "right" });
      doc.text("Case Monitor by Cygnus Solutions", W / 2, H - 9, { align: "center" });
    }
    return doc.output("blob");
  }
  async function buildSubmission(opts, progress = () => {
  }) {
    const base = submissionBaseName(opts.programId);
    const reqs = reqsOf(opts.programId);
    const cases = selectCases(opts);
    const files = [];
    if (opts.excel) {
      progress("Case log");
      files.push({ name: `${base}/Case log.xlsx`, input: await buildExcel(opts) });
    }
    if (opts.pdf) {
      progress("Report");
      files.push({ name: `${base}/Case report.pdf`, input: await buildPDF(opts, progress) });
    }
    if (opts.photos) {
      for (const c of cases) {
        const r2 = reqs.find((x) => x.id === c.requirementId);
        for (const item of photoNames(c)) {
          files.push({ name: `${base}/Photos/${reqFolder(r2)}/${caseFolder(c)}/${item.file}`, input: item.photo.blob, lastModified: /* @__PURE__ */ new Date(c.date + "T12:00:00") });
        }
      }
    }
    progress("Packing ZIP");
    const blob = await A(files).blob();
    return { blob: new Blob([blob], { type: "application/zip" }), filename: base + ".zip", caseCount: cases.length };
  }
  async function buildBackup(progress = () => {
  }) {
    const strip = ({ blob: blob2, thumb, ...rest }) => rest;
    const photos = S.photos.map((p2) => ({ ...strip(p2), file: `photos/${p2.id}.${extOf(p2)}` }));
    const data = {
      format: "case-monitor-backup",
      version: 1,
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      profile: S.profile,
      programs: S.programs,
      requirements: S.requirements,
      cases: S.cases,
      photos
    };
    const files = [{ name: BACKUP_JSON, input: JSON.stringify(data, null, 1) }];
    S.photos.forEach((p2, i2) => {
      files.push({ name: `photos/${p2.id}.${extOf(p2)}`, input: p2.blob });
      if (p2.thumb) files.push({ name: `thumbs/${p2.id}.jpg`, input: p2.thumb });
    });
    progress("Packing backup");
    const blob = await A(files).blob();
    const name = safeName(`Case Monitor backup - ${S.profile?.name || "Doctor"} - ${todayISO()}`, 120) + ".zip";
    return { blob: new Blob([blob], { type: "application/zip" }), filename: name };
  }
  async function readStoredZip(file) {
    const u8 = async (start, len) => new Uint8Array(await file.slice(start, start + len).arrayBuffer());
    const tailLen = Math.min(file.size, 66e3);
    const tail = await u8(file.size - tailLen, tailLen);
    const tv = new DataView(tail.buffer);
    let eocd = -1;
    for (let i2 = tail.length - 22; i2 >= 0; i2--) if (tv.getUint32(i2, true) === 101010256) {
      eocd = i2;
      break;
    }
    if (eocd < 0) throw new Error("not a zip");
    let count = tv.getUint16(eocd + 10, true);
    let cdSize = tv.getUint32(eocd + 12, true);
    let cdOff = tv.getUint32(eocd + 16, true);
    if (cdOff === 4294967295 || count === 65535 || cdSize === 4294967295) {
      const loc = eocd - 20;
      if (loc < 0 || tv.getUint32(loc, true) !== 117853008) throw new Error("zip64 locator missing");
      const z64 = Number(tv.getBigUint64(loc + 8, true));
      const rec = new DataView((await u8(z64, 56)).buffer);
      count = Number(rec.getBigUint64(32, true));
      cdSize = Number(rec.getBigUint64(40, true));
      cdOff = Number(rec.getBigUint64(48, true));
    }
    const cd = await u8(cdOff, cdSize);
    const v2 = new DataView(cd.buffer);
    const dec = new TextDecoder();
    const entries = {};
    let o2 = 0;
    for (let n2 = 0; n2 < count; n2++) {
      if (v2.getUint32(o2, true) !== 33639248) throw new Error("bad central directory");
      const method = v2.getUint16(o2 + 10, true);
      let size = v2.getUint32(o2 + 20, true);
      let usize = v2.getUint32(o2 + 24, true);
      const nameLen = v2.getUint16(o2 + 28, true), extraLen = v2.getUint16(o2 + 30, true), commentLen = v2.getUint16(o2 + 32, true);
      let local = v2.getUint32(o2 + 42, true);
      const name = dec.decode(cd.subarray(o2 + 46, o2 + 46 + nameLen));
      let e2 = o2 + 46 + nameLen;
      const eEnd = e2 + extraLen;
      while (e2 + 4 <= eEnd) {
        const id = v2.getUint16(e2, true), len = v2.getUint16(e2 + 2, true);
        if (id === 1) {
          let q = e2 + 4;
          if (usize === 4294967295) {
            usize = Number(v2.getBigUint64(q, true));
            q += 8;
          }
          if (size === 4294967295) {
            size = Number(v2.getBigUint64(q, true));
            q += 8;
          }
          if (local === 4294967295) {
            local = Number(v2.getBigUint64(q, true));
            q += 8;
          }
        }
        e2 += 4 + len;
      }
      if (method !== 0) throw new Error("compressed");
      entries[name] = { local, size };
      o2 = eEnd + commentLen;
    }
    const get2 = async (name) => {
      const en = entries[name];
      if (!en) return null;
      const lh = new DataView((await u8(en.local, 30)).buffer);
      const start = en.local + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
      return file.slice(start, start + en.size);
    };
    return { names: Object.keys(entries), get: get2 };
  }
  async function readAnyZip(file) {
    try {
      return await readStoredZip(file);
    } catch (e2) {
      await loadScript("vendor/jszip.min.js");
      const z = await window.JSZip.loadAsync(file);
      return { names: Object.keys(z.files), get: async (name) => z.file(name) ? z.file(name).async("blob") : null };
    }
  }
  async function readBackup(file) {
    let zip;
    try {
      zip = await readAnyZip(file);
    } catch (e2) {
      throw new Error(`${file.name} is not a Case Monitor backup.`);
    }
    const jsonBlob = await zip.get(BACKUP_JSON);
    if (!jsonBlob) throw new Error(`${file.name} is not a Case Monitor backup.`);
    const data = JSON.parse(await jsonBlob.text());
    if (data.format !== "case-monitor-backup") throw new Error(`${file.name} is not a Case Monitor backup.`);
    const blobs = {};
    for (const p2 of data.photos || []) {
      const b2 = await zip.get(p2.file);
      if (!b2) continue;
      const thumb = await zip.get(`thumbs/${p2.id}.jpg`);
      blobs[p2.id] = { blob: new Blob([b2], { type: p2.type || "image/jpeg" }), thumb: thumb ? new Blob([thumb], { type: "image/jpeg" }) : null };
      delete p2.file;
    }
    return { data, blobs };
  }
  var loaded, pad, BACKUP_JSON;
  var init_export = __esm({
    "app/js/export.js"() {
      init_store();
      init_util();
      init_client_zip();
      init_seal_data();
      loaded = {};
      pad = (n2, w2) => String(n2).padStart(w2, "0");
      BACKUP_JSON = "case-monitor-backup.json";
    }
  });

  // app/js/app.js
  init_store();
  init_store();
  init_util();
  var VERSION = "1.0.0";
  var DEFAULT_INSTITUTION = "Medical Skin Health Training Foundation, Inc.";
  var TAGS = ["Before", "During", "After", "Proof", "Other"];
  var $app = document.getElementById("app");
  var I2 = {
    tally: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    cases: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/></svg>',
    export: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>',
    settings: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    down: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    camera: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    image: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/></svg>'
  };
  var urls = /* @__PURE__ */ new Map();
  function thumbURL(p2) {
    if (!urls.has(p2.id)) urls.set(p2.id, URL.createObjectURL(p2.thumb || p2.blob));
    return urls.get(p2.id);
  }
  function dropURL(id) {
    if (urls.has(id)) {
      URL.revokeObjectURL(urls.get(id));
      urls.delete(id);
    }
  }
  function toast(msg, ms = 3200) {
    document.querySelectorAll(".toast").forEach((t3) => t3.remove());
    const t2 = document.createElement("div");
    t2.className = "toast";
    t2.setAttribute("role", "status");
    t2.textContent = msg;
    document.body.appendChild(t2);
    setTimeout(() => t2.remove(), ms);
  }
  function ask({ title, body = "", buttons }) {
    return new Promise((resolve) => {
      const scrim = document.createElement("div");
      scrim.className = "scrim";
      scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <h2 id="dlg-t">${esc(title)}</h2>${body ? `<div class="muted">${body}</div>` : ""}
      <div class="actions">${buttons.map((b2, i2) => `<button class="btn ${b2.kind || "secondary"}" data-i="${i2}">${esc(b2.label)}</button>`).join("")}</div></div>`;
      const close = (v2) => {
        scrim.remove();
        document.removeEventListener("keydown", onKey);
        resolve(v2);
      };
      const onKey = (e2) => {
        if (e2.key === "Escape") close(null);
      };
      scrim.addEventListener("click", (e2) => {
        if (e2.target === scrim) return close(null);
        const b2 = e2.target.closest("[data-i]");
        if (b2) close(buttons[+b2.dataset.i].value);
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(scrim);
      scrim.querySelector(".btn:last-child").focus();
    });
  }
  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }
  function route() {
    const h2 = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h2.split("?");
    const parts = path.split("/").filter(Boolean);
    const q = Object.fromEntries(new URLSearchParams(qs || ""));
    return { parts, q };
  }
  function shell(active, inner, { fab = true } = {}) {
    const p2 = program();
    const tabs = [["tally", "Tally", I2.tally], ["cases", "Cases", I2.cases], ["export", "Export", I2.export], ["settings", "Settings", I2.settings]];
    return `
  <header class="top">
    <img class="mark" src="assets/cygnus-swan.png" alt="">
    <span class="name">Case Monitor</span>
    ${p2 ? `<button class="prog" data-act="switch-program" aria-label="Program: ${esc(p2.name)}. Switch program"><span>${esc(p2.name)}</span>${I2.down}</button>` : ""}
  </header>
  <nav class="nav" aria-label="Main">
    ${tabs.map(([k, label, icon]) => `<a href="#/${k}" ${active === k ? 'aria-current="page"' : ""}>${icon}<span>${label}</span></a>`).join("")}
  </nav>
  <main id="main">${inner}</main>
  ${fab && p2 ? `<a class="btn primary fab" href="#/case/new">${I2.plus}Log a case</a>` : ""}`;
  }
  var cleanup = null;
  function render() {
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
    const { parts, q } = route();
    const needsSetup = !S.profile || !S.programs.length;
    if (needsSetup) return renderSetup();
    const [a2, b2, c] = parts;
    if (!a2 || a2 === "tally") return renderTally();
    if (a2 === "cases") return renderCases(q);
    if (a2 === "case" && b2 === "new") return renderCaseForm(null, q);
    if (a2 === "case" && b2 && c === "edit") return renderCaseForm(b2);
    if (a2 === "case" && b2) return renderCase(b2);
    if (a2 === "export") return renderExport();
    if (a2 === "settings") return renderSettings();
    if (a2 === "program") return renderProgramForm(b2 === "new" ? null : b2);
    renderTally();
  }
  function reqRowsHTML(rows) {
    const eg = ["Botulinum toxin", "Dermal filler", "Thread lift", "Chemical peel", "Laser resurfacing"];
    const start = document.querySelectorAll(".req-row").length;
    return rows.map((r2, i2) => `<div class="req-row" data-rid="${esc(r2.id || "")}">
    <input type="text" class="rq-name" value="${esc(r2.name)}" placeholder="${eg[(start + i2) % eg.length]}" aria-label="Procedure">
    <input type="number" class="rq-target" value="${esc(r2.target ?? "")}" min="1" inputmode="numeric" placeholder="10" aria-label="Cases needed">
    <button type="button" class="x" data-act="rm-req" aria-label="Remove">\xD7</button></div>`).join("");
  }
  function readReqRows(root) {
    return [...root.querySelectorAll(".req-row")].map((row) => ({
      id: row.dataset.rid || null,
      name: row.querySelector(".rq-name").value.trim(),
      target: parseInt(row.querySelector(".rq-target").value, 10),
      el: row
    })).filter((r2) => r2.name || !isNaN(r2.target));
  }
  function validateReqs(rows, errEl) {
    document.querySelectorAll(".req-row input.invalid").forEach((i2) => i2.classList.remove("invalid"));
    const bad = rows.find((r2) => !r2.name || !(r2.target > 0));
    if (bad) {
      if (!bad.name) bad.el.querySelector(".rq-name").classList.add("invalid");
      else bad.el.querySelector(".rq-target").classList.add("invalid");
      errEl.textContent = !bad.name ? "Name the procedure on this row." : `Set how many ${bad.name} cases are needed.`;
      return false;
    }
    const names = rows.map((r2) => r2.name.toLowerCase());
    const dup = names.find((n2, i2) => names.indexOf(n2) !== i2);
    if (dup) {
      errEl.textContent = `${rows.find((r2) => r2.name.toLowerCase() === dup).name} is listed twice.`;
      return false;
    }
    if (!rows.length) {
      errEl.textContent = "Add at least one procedure.";
      return false;
    }
    errEl.textContent = "";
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
      ${hasProfile ? "" : `<label class="field"><span class="label">Doctor's name</span>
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
        <div id="req-rows">${reqRowsHTML([{ name: "", target: "" }, { name: "", target: "" }])}</div>
        <button type="button" class="btn quiet" data-act="add-req">${I2.plus}Add procedure</button>
        <span class="err" id="s-err"></span></div>
      <button class="btn primary block" type="submit">Start</button>
    </form>
    ${hasProfile ? "" : `<div class="card" style="margin-top:12px">
      <h3>Moving from your phone?</h3>
      <p class="muted" style="margin:4px 0 12px">Import the backup file from your phone and every case and photo comes with it.</p>
      <button class="btn secondary" data-act="import">Import a backup</button>
    </div>`}
  </div>`;
    const form = $app.querySelector("#setup");
    form.addEventListener("submit", async (e2) => {
      e2.preventDefault();
      const err = form.querySelector("#s-err");
      const name = hasProfile ? S.profile.name : form.querySelector("#s-name").value.trim();
      const progName = form.querySelector("#s-prog").value.trim();
      form.querySelectorAll(".invalid").forEach((i2) => i2.classList.remove("invalid"));
      if (!name) {
        form.querySelector("#s-name").classList.add("invalid");
        err.textContent = "Add your name.";
        form.querySelector("#s-name").focus();
        return;
      }
      if (!progName) {
        form.querySelector("#s-prog").classList.add("invalid");
        err.textContent = "Add the program name.";
        form.querySelector("#s-prog").focus();
        return;
      }
      const rows = readReqRows(form);
      if (!validateReqs(rows, err)) return;
      if (!hasProfile) await saveProfile({ name });
      const p2 = await saveProgram({ name: progName, institution: form.querySelector("#s-inst").value.trim(), deadline: form.querySelector("#s-dead").value || "" }, rows);
      await setCurrentProgram(p2.id);
      go("#/tally");
    });
  }
  function ringSVG(frac) {
    const r2 = 38, c = 2 * Math.PI * r2;
    const done2 = frac >= 1;
    return `<svg class="ring" viewBox="0 0 88 88" aria-hidden="true">
    <circle cx="44" cy="44" r="${r2}" fill="none" stroke="#E4E8ED" stroke-width="8"/>
    <circle cx="44" cy="44" r="${r2}" fill="none" stroke="${done2 ? "#0E6B4F" : "#14497A"}" stroke-width="8" stroke-linecap="round"
      stroke-dasharray="${(c * Math.min(1, frac)).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 44 44)"/>
    <text x="44" y="50" text-anchor="middle" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="18" fill="#1B222C">${Math.round(Math.min(1, frac) * 100)}%</text></svg>`;
  }
  function paceText(p2, t2) {
    if (!t2.needed) return "";
    if (t2.left === 0) return "Every required case is done.";
    const s2 = t2.left === 1 ? "case" : "cases";
    if (!p2.deadline) return `${t2.left} ${s2} left. Add a deadline in Settings to see the pace you need.`;
    const days = daysBetween(todayISO(), p2.deadline);
    if (days < 0) return `The deadline was ${fmtDate(p2.deadline)} with ${t2.left} ${s2} still needed.`;
    if (days === 0) return `The deadline is today with ${t2.left} ${s2} still needed.`;
    const perWeek = t2.left / (days / 7);
    const rate = perWeek >= 1 ? `about ${perWeek < 10 ? perWeek.toFixed(1).replace(/\.0$/, "") : Math.round(perWeek)} a week` : `about 1 every ${Math.round(days / t2.left)} days`;
    return `${t2.left} ${s2} left and ${days} ${days === 1 ? "day" : "days"} until ${fmtDate(p2.deadline)}, so ${rate}.`;
  }
  function backupBanner() {
    if (!S.cases.length) return "";
    const last = S.lastBackupAt;
    const days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
    if (last && days < 14) return "";
    const msg = last ? `Last backup was ${days} days ago.` : "No backup yet.";
    return `<div class="banner"><span>${msg}</span><button class="btn secondary small" data-act="backup">Back up</button></div>`;
  }
  function renderTally() {
    const p2 = program();
    const t2 = tally();
    const frac = t2.needed ? t2.counted / t2.needed : 0;
    const rows = t2.rows.map((r2) => {
      const complete = r2.done >= r2.needed;
      const extra = r2.done - r2.needed;
      return `<a class="req-item" href="#/cases?req=${r2.req.id}">
      <div class="req-top"><span class="nm">${esc(r2.req.name)}</span><span class="ct">${r2.done} <small>/ ${r2.needed}</small></span></div>
      <div class="bar ${complete ? "done" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="${r2.needed}" aria-valuenow="${Math.min(r2.done, r2.needed)}" aria-label="${esc(r2.req.name)}"><i style="width:${Math.min(100, r2.needed ? r2.done / r2.needed * 100 : 0)}%"></i></div>
      <div class="req-foot">${complete ? `<span class="ok">\u2713 Complete${extra > 0 ? `, ${extra} extra` : ""}</span>` : `<span>${r2.left} left</span>`}<span>View cases</span></div>
    </a>`;
    }).join("");
    $app.innerHTML = shell("tally", `
    <div class="page-head"><div><h1>${esc(p2.name)}</h1><div class="meta sub">${esc(p2.institution || "")}${p2.deadline ? ` \xB7 Due ${fmtDate(p2.deadline)}` : ""}</div></div></div>
    ${backupBanner()}
    <div class="card">
      <div class="summary">${ringSVG(frac)}
        <div><div class="big">${t2.counted} <span class="meta" style="font-size:17px">of ${t2.needed}</span></div>
        <div class="muted">required cases done${t2.logged > t2.counted ? `, ${t2.logged} logged in total` : ""}</div></div></div>
      ${t2.needed ? `<div class="pace muted">${esc(paceText(p2, t2))}</div>` : ""}
    </div>
    <div class="section-title">By procedure</div>
    ${t2.rows.length ? `<div class="req-list">${rows}</div>` : `<div class="card empty"><h2>No procedures yet</h2><p>Add the procedures this program requires and how many of each.</p><a class="btn primary" href="#/program/${p2.id}">Add procedures</a></div>`}
    <div class="lockup"><img class="cy" src="assets/cygnus-logo.png" alt="Cygnus Solutions"><span class="sep"></span><img class="seal" src="assets/mshtfi-seal.png" alt=""><span>In partnership with<br>Medical Skin Health<br>Training Foundation, Inc.</span></div>
  `);
  }
  function caseTitle(c) {
    const r2 = S.requirements.find((x) => x.id === c.requirementId);
    return `${r2 ? r2.name : "Procedure removed"} \xB7 Case ${caseNumber(c)}`;
  }
  function renderCases(q) {
    const reqs = reqsOf();
    const reqId = q.req || "";
    const sort = q.sort || "new";
    const term = (q.q || "").toLowerCase();
    let list = casesOf().filter((c) => !reqId || c.requirementId === reqId);
    if (term) {
      list = list.filter((c) => [c.patient, c.area, c.notes, c.supervisor, ...(c.custom || []).map((f2) => f2.value)].join(" ").toLowerCase().includes(term));
    }
    list.sort(byDate);
    if (sort === "new") list.reverse();
    let lastMonth = "";
    const body = list.map((c) => {
      const ph = photosOf(c.id);
      const m = monthLabel(c.date);
      const head = m !== lastMonth ? `${lastMonth ? "</div>" : ""}<div class="month">${m}</div><div class="case-list">` : "";
      lastMonth = m;
      return `${head}<a class="case-item" href="#/case/${c.id}">
      ${ph[0] ? `<img class="thumb" src="${thumbURL(ph[0])}" alt="" loading="lazy">` : `<span class="thumb">${I2.image}</span>`}
      <div><div class="t">${esc(caseTitle(c))}</div>
      <div class="m">${fmtDate(c.date)}${c.patient ? " \xB7 " + esc(c.patient) : ""} \xB7 ${ph.length} ${ph.length === 1 ? "photo" : "photos"}</div></div></a>`;
    }).join("") + (list.length ? "</div>" : "");
    const reqName = reqs.find((r2) => r2.id === reqId)?.name;
    $app.innerHTML = shell("cases", `
    <div class="page-head"><div><h1>Cases</h1><div class="meta sub">${list.length} ${list.length === 1 ? "case" : "cases"}${reqName ? " of " + esc(reqName) : ""}</div></div></div>
    <div class="toolbar">
      <input type="search" class="q" id="f-q" placeholder="Search patient, area, notes" value="${esc(q.q || "")}" aria-label="Search">
      <select id="f-req" aria-label="Procedure"><option value="">All procedures</option>${reqs.map((r2) => `<option value="${r2.id}" ${r2.id === reqId ? "selected" : ""}>${esc(r2.name)}</option>`).join("")}</select>
      <select id="f-sort" aria-label="Order"><option value="new" ${sort === "new" ? "selected" : ""}>Newest first</option><option value="old" ${sort === "old" ? "selected" : ""}>Oldest first</option></select>
    </div>
    ${list.length ? body : `<div class="card empty"><h2>${term || reqId ? "No matching cases" : "No cases yet"}</h2><p>${term || reqId ? "Clear the search or pick another procedure." : "Press Log a case to add your first one."}</p></div>`}
  `);
    const update = () => {
      const params = new URLSearchParams();
      const v2 = (id) => $app.querySelector(id).value;
      if (v2("#f-req")) params.set("req", v2("#f-req"));
      if (v2("#f-sort") !== "new") params.set("sort", v2("#f-sort"));
      if (v2("#f-q")) params.set("q", v2("#f-q"));
      history.replaceState(null, "", "#/cases" + (params.toString() ? "?" + params : ""));
      const had = document.activeElement && document.activeElement.id === "f-q";
      const pos = $app.querySelector("#f-q").selectionStart;
      renderCases(Object.fromEntries(params));
      if (had) {
        const qi = $app.querySelector("#f-q");
        qi.focus();
        qi.setSelectionRange(pos, pos);
      }
    };
    $app.querySelector("#f-req").addEventListener("change", update);
    $app.querySelector("#f-sort").addEventListener("change", update);
    let tmr;
    $app.querySelector("#f-q").addEventListener("input", () => {
      clearTimeout(tmr);
      tmr = setTimeout(update, 250);
    });
  }
  function renderCase(id) {
    const c = S.cases.find((x) => x.id === id);
    if (!c) return go("#/cases");
    const r2 = S.requirements.find((x) => x.id === c.requirementId);
    const ph = photosOf(c.id);
    const fields = [
      ["Date performed", fmtDate(c.date)],
      ["Patient", c.patient],
      ["Age", c.age],
      ["Sex", c.sex],
      ["Area treated", c.area],
      ["Supervising doctor", c.supervisor],
      ...(c.custom || []).map((f2) => [f2.label, f2.value])
    ].filter(([, v2]) => v2 !== "" && v2 != null);
    $app.innerHTML = shell("cases", `
    <div class="page-head"><div><a href="#/cases" class="meta">Cases</a><h1>${esc(r2 ? r2.name : "Procedure removed")}</h1><div class="meta sub">Case ${caseNumber(c)}${r2 ? ` of ${r2.target}` : ""}</div></div>
      <div class="row"><a class="btn secondary small" href="#/case/${c.id}/edit">Edit</a><button class="btn danger small" data-act="del-case">Delete</button></div></div>
    <div class="card detail"><dl>${fields.map(([k, v2]) => `<div><dt>${esc(k)}</dt><dd>${esc(v2)}</dd></div>`).join("")}</dl>
      ${c.notes ? `<div style="margin-top:12px"><div class="meta">Notes</div><div class="notes">${esc(c.notes)}</div></div>` : ""}</div>
    <div class="section-title">Photos (${ph.length})</div>
    ${ph.length ? `<div class="photo-grid">${ph.map((p2, i2) => `<div class="ph"><img src="${thumbURL(p2)}" alt="${esc(p2.tag)}" data-view="${i2}"><div class="cap">${esc(p2.tag)}</div></div>`).join("")}</div>` : `<div class="card empty"><p>No photos on this case.</p><a class="btn secondary" href="#/case/${c.id}/edit">Add photos</a></div>`}
  `, { fab: false });
    $app.querySelectorAll("[data-view]").forEach((img) => img.addEventListener("click", () => openViewer(ph, +img.dataset.view)));
    $app.querySelector('[data-act="del-case"]').addEventListener("click", async () => {
      const ok = await ask({
        title: "Delete this case?",
        body: esc(`${r2 ? r2.name : "Case"}, ${fmtDate(c.date)}${c.patient ? ", " + c.patient : ""}, and its ${ph.length} ${ph.length === 1 ? "photo" : "photos"} will be removed from this device.`),
        buttons: [{ label: "Keep", value: false }, { label: "Delete", kind: "danger solid", value: true }]
      });
      if (!ok) return;
      ph.forEach((p2) => dropURL(p2.id));
      await deleteCase(c.id);
      toast("Case deleted.");
      go("#/cases");
    });
  }
  function openViewer(photos, start) {
    let i2 = start;
    let full = null;
    const v2 = document.createElement("div");
    v2.className = "viewer";
    v2.setAttribute("role", "dialog");
    v2.setAttribute("aria-label", "Photo");
    const show = () => {
      if (full) URL.revokeObjectURL(full);
      full = URL.createObjectURL(photos[i2].blob);
      v2.innerHTML = `<div class="vbar"><span class="lbl">${esc(photos[i2].tag)} \xB7 ${i2 + 1} of ${photos.length}</span>
      <button class="close" aria-label="Close">\xD7</button></div>
      <div class="stage">${photos.length > 1 ? '<button class="prev" aria-label="Previous">\u2039</button>' : ""}<img src="${full}" alt="${esc(photos[i2].tag)}">${photos.length > 1 ? '<button class="next" aria-label="Next">\u203A</button>' : ""}</div>`;
    };
    const step = (d2) => {
      i2 = (i2 + d2 + photos.length) % photos.length;
      show();
    };
    const close = () => {
      if (full) URL.revokeObjectURL(full);
      v2.remove();
      document.removeEventListener("keydown", key);
    };
    const key = (e2) => {
      if (e2.key === "Escape") close();
      if (e2.key === "ArrowLeft") step(-1);
      if (e2.key === "ArrowRight") step(1);
    };
    v2.addEventListener("click", (e2) => {
      if (e2.target.closest(".close")) close();
      else if (e2.target.closest(".prev")) step(-1);
      else if (e2.target.closest(".next")) step(1);
    });
    let x0 = null;
    v2.addEventListener("touchstart", (e2) => {
      x0 = e2.touches[0].clientX;
    }, { passive: true });
    v2.addEventListener("touchend", (e2) => {
      if (x0 === null) return;
      const dx = e2.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
      x0 = null;
    });
    document.addEventListener("keydown", key);
    show();
    document.body.appendChild(v2);
  }
  function renderCaseForm(id, q = {}) {
    const editing = id ? S.cases.find((x) => x.id === id) : null;
    if (id && !editing) return go("#/cases");
    const reqs = reqsOf(editing ? editing.programId : S.currentProgramId);
    const d2 = editing || { ...newCaseDefaults(), requirementId: q.req || (reqs.length === 1 ? reqs[0].id : "") };
    const photos = editing ? photosOf(editing.id).map((p2) => ({ ...p2 })) : [];
    const custom = (d2.custom || []).map((f3) => ({ ...f3 }));
    let dateTouched = !!editing;
    let dirty = false;
    const labels = customLabels();
    const sups = supervisors();
    $app.innerHTML = shell("cases", `
    <div class="page-head"><div><a href="${editing ? "#/case/" + editing.id : "#/cases"}" class="meta">Cancel</a><h1>${editing ? "Edit case" : "New case"}</h1></div></div>
    <form id="cf" class="card" novalidate>
      <label class="field"><span class="label">Procedure</span>
        <select id="c-req"><option value="">Pick a procedure</option>${reqs.map((r2) => `<option value="${r2.id}" ${r2.id === d2.requirementId ? "selected" : ""}>${esc(r2.name)}</option>`).join("")}</select></label>
      <label class="field"><span class="label">Date performed</span>
        <input type="date" id="c-date" value="${esc(d2.date || "")}" max="${todayISO()}"><span class="hint" id="c-date-hint"></span></label>
      <div class="grid3">
        <label class="field"><span class="label">Patient</span><input type="text" id="c-patient" value="${esc(d2.patient || "")}" autocomplete="off" placeholder="J.D.C."><span class="hint">Initials or record number</span></label>
        <label class="field"><span class="label">Age</span><input type="number" id="c-age" value="${esc(d2.age ?? "")}" min="0" max="120" inputmode="numeric"></label>
        <label class="field"><span class="label">Sex</span><select id="c-sex"><option value=""></option>${["Female", "Male"].map((s2) => `<option ${d2.sex === s2 ? "selected" : ""}>${s2}</option>`).join("")}</select></label>
      </div>
      <label class="field"><span class="label">Area treated</span><input type="text" id="c-area" value="${esc(d2.area || "")}" placeholder="Glabella and forehead"></label>
      <label class="field"><span class="label">Supervising doctor</span><input type="text" id="c-sup" value="${esc(d2.supervisor || "")}" list="sup-list" autocomplete="off">
        <datalist id="sup-list">${sups.map((s2) => `<option value="${esc(s2)}">`).join("")}</datalist></label>
      <label class="field"><span class="label">Notes</span><textarea id="c-notes" placeholder="Units used, technique, complications, follow-up">${esc(d2.notes || "")}</textarea></label>

      <div class="field"><span class="label">Other fields</span>
        <span class="hint" style="margin:0 0 8px">Anything else your institution asks for. Example: Product used, Botox 50 units.</span>
        <div id="custom"></div>
        <datalist id="label-list">${labels.map((l2) => `<option value="${esc(l2)}">`).join("")}</datalist>
        <button type="button" class="btn quiet" id="add-custom">${I2.plus}Add field</button></div>

      <div class="field"><span class="label">Photos</span>
        <div class="add-photos">
          <label class="btn secondary">${I2.camera}Take photo<input type="file" accept="image/*" capture="environment" class="file-hidden" id="p-cam"></label>
          <label class="btn secondary">${I2.image}Choose photos<input type="file" accept="image/*" multiple class="file-hidden" id="p-pick"></label>
        </div>
        <div class="photo-grid" id="pgrid"></div>
        <div class="progress-line hidden" id="p-busy"><span class="spin"></span><span>Adding photos</span></div></div>

      <span class="err" id="c-err" style="color:var(--bad);font-weight:500;display:block;margin-bottom:8px"></span>
      <div class="row end"><button class="btn primary" type="submit" id="c-save">${editing ? "Save changes" : "Save case"}</button></div>
    </form>
  `, { fab: false });
    const f2 = $app.querySelector("#cf");
    const $ = (s2) => f2.querySelector(s2);
    f2.addEventListener("input", () => {
      dirty = true;
    });
    const drawCustom = () => {
      $("#custom").innerHTML = custom.map((c, i2) => `<div class="custom-row" data-i="${i2}">
      <input type="text" class="cl" list="label-list" value="${esc(c.label)}" placeholder="Field" aria-label="Field name">
      <input type="text" class="cv" value="${esc(c.value)}" placeholder="Value" aria-label="Value">
      <button type="button" class="x" aria-label="Remove field">\xD7</button></div>`).join("");
    };
    $("#custom").addEventListener("input", (e2) => {
      const row = e2.target.closest(".custom-row");
      if (!row) return;
      const c = custom[+row.dataset.i];
      if (e2.target.classList.contains("cl")) c.label = e2.target.value;
      else c.value = e2.target.value;
    });
    $("#custom").addEventListener("click", (e2) => {
      if (!e2.target.closest(".x")) return;
      custom.splice(+e2.target.closest(".custom-row").dataset.i, 1);
      dirty = true;
      drawCustom();
    });
    $("#add-custom").addEventListener("click", () => {
      custom.push({ label: "", value: "" });
      drawCustom();
      $("#custom").lastElementChild.querySelector(".cl").focus();
    });
    drawCustom();
    const drawPhotos = () => {
      $("#pgrid").innerHTML = photos.map((p2, i2) => `<div class="ph" data-i="${i2}">
      <img src="${p2.id ? thumbURL(p2) : p2.url}" alt="${esc(p2.tag)}" data-view="${i2}">
      <button type="button" class="rm" aria-label="Remove photo">\xD7</button>
      <select class="tagsel" aria-label="Photo type">${TAGS.map((t2) => `<option ${t2 === p2.tag ? "selected" : ""}>${t2}</option>`).join("")}</select></div>`).join("");
    };
    $("#pgrid").addEventListener("change", (e2) => {
      if (!e2.target.classList.contains("tagsel")) return;
      photos[+e2.target.closest(".ph").dataset.i].tag = e2.target.value;
      dirty = true;
    });
    $("#pgrid").addEventListener("click", (e2) => {
      if (e2.target.closest(".rm")) {
        const i2 = +e2.target.closest(".ph").dataset.i;
        const [p2] = photos.splice(i2, 1);
        if (p2.url) URL.revokeObjectURL(p2.url);
        dirty = true;
        drawPhotos();
      } else if (e2.target.dataset.view) {
        openViewer(photos, +e2.target.dataset.view);
      }
    });
    drawPhotos();
    const addFiles = async (files) => {
      if (!files.length) return;
      $("#p-busy").classList.remove("hidden");
      const dates = [];
      for (const file of files) {
        if (!file.type.startsWith("image/") && !/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) continue;
        let thumb = null;
        try {
          thumb = (await resize(file, 400, 0.78)).blob;
        } catch (e2) {
          thumb = null;
        }
        const taken = await exifDate(file);
        if (taken) dates.push(taken);
        const tag = photos.some((p2) => p2.tag === "Before") ? "After" : "Before";
        photos.push({ blob: file, thumb, url: URL.createObjectURL(thumb || file), name: file.name, type: file.type || "image/jpeg", size: file.size, tag, takenAt: taken });
      }
      $("#p-busy").classList.add("hidden");
      dirty = true;
      drawPhotos();
      if (!dateTouched && dates.length) {
        const earliest = dates.sort()[0];
        if (earliest <= todayISO()) {
          $("#c-date").value = earliest;
          $("#c-date-hint").textContent = `Set from the photo date, ${fmtDate(earliest)}.`;
        }
      }
    };
    ["#p-cam", "#p-pick"].forEach((sel) => $(sel).addEventListener("change", async (e2) => {
      await addFiles([...e2.target.files]);
      e2.target.value = "";
    }));
    $("#c-date").addEventListener("input", () => {
      dateTouched = true;
      $("#c-date-hint").textContent = "";
    });
    const beforeUnload = (e2) => {
      if (dirty) {
        e2.preventDefault();
        e2.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    cleanup = () => {
      window.removeEventListener("beforeunload", beforeUnload);
      photos.forEach((p2) => {
        if (p2.url) URL.revokeObjectURL(p2.url);
      });
    };
    f2.addEventListener("submit", async (e2) => {
      e2.preventDefault();
      const err = $("#c-err");
      f2.querySelectorAll(".invalid").forEach((i2) => i2.classList.remove("invalid"));
      const reqId = $("#c-req").value;
      const date = $("#c-date").value;
      if (!reqId) {
        $("#c-req").classList.add("invalid");
        err.textContent = "Pick a procedure.";
        $("#c-req").focus();
        return;
      }
      if (!date) {
        $("#c-date").classList.add("invalid");
        err.textContent = "Add the date performed.";
        $("#c-date").focus();
        return;
      }
      const ageRaw = $("#c-age").value.trim();
      const data = {
        ...editing ? { id: editing.id } : {},
        programId: editing ? editing.programId : S.currentProgramId,
        requirementId: reqId,
        date,
        patient: $("#c-patient").value.trim(),
        age: ageRaw === "" ? "" : Number(ageRaw),
        sex: $("#c-sex").value,
        area: $("#c-area").value.trim(),
        supervisor: $("#c-sup").value.trim(),
        notes: $("#c-notes").value.trim(),
        custom: custom.map((c) => ({ label: c.label.trim(), value: c.value.trim() })).filter((c) => c.label || c.value)
      };
      $("#c-save").disabled = true;
      $("#c-save").textContent = "Saving";
      try {
        const saved = await saveCase(data, photos);
        dirty = false;
        requestPersist();
        const r2 = S.requirements.find((x) => x.id === reqId);
        const done2 = S.cases.filter((x) => x.requirementId === reqId).length;
        toast(editing ? "Changes saved." : `Saved. ${r2.name}: ${done2} of ${r2.target}.`);
        go("#/case/" + saved.id);
      } catch (ex) {
        console.error(ex);
        err.textContent = ex && ex.name === "QuotaExceededError" ? "The device is out of storage for photos. Free up space or back up and remove old programs." : "The case could not be saved. " + (ex.message || "");
        $("#c-save").disabled = false;
        $("#c-save").textContent = editing ? "Save changes" : "Save case";
      }
    });
  }
  async function requestPersist() {
    try {
      if (navigator.storage && navigator.storage.persist && !await navigator.storage.persisted()) await navigator.storage.persist();
    } catch (e2) {
    }
  }
  function renderExport() {
    const p2 = program();
    const reqs = reqsOf();
    const t2 = tally();
    $app.innerHTML = shell("export", `
    <div class="page-head"><div><h1>Export</h1><div class="meta sub">${esc(p2.name)} \xB7 ${t2.logged} ${t2.logged === 1 ? "case" : "cases"}</div></div></div>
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
        ${reqs.map((r2) => `<label class="check"><input type="checkbox" class="x-req" value="${r2.id}" checked><span>${esc(r2.name)}</span></label>`).join("")}</details>
      <span class="err" id="x-err" style="color:var(--bad);font-weight:500;display:block;margin:8px 0"></span>
      <div class="row"><button class="btn primary" type="submit" id="x-go">Build ZIP</button>
        <button class="btn secondary" type="button" data-only="xlsx">Excel only</button>
        <button class="btn secondary" type="button" data-only="pdf">PDF only</button></div>
      <div class="progress-line hidden" id="x-busy"><span class="spin"></span><span id="x-msg">Starting</span></div>
    </form>
    <div class="section-title">Backup</div>
    <div class="card">
      <p class="muted">A backup file holds every program, case and photo on this device. Import it on your desktop to view and keep the cases there.</p>
      <div class="row"><button class="btn secondary" data-act="backup">Back up now</button><span class="meta">${S.lastBackupAt ? "Last backup " + fmtDate(S.lastBackupAt.slice(0, 10)) : "No backup yet"}</span></div>
    </div>
  `, { fab: false });
    const f2 = $app.querySelector("#xf");
    const $ = (s2) => f2.querySelector(s2);
    f2.querySelectorAll(".x-req").forEach((cb) => cb.addEventListener("change", () => {
      const n2 = f2.querySelectorAll(".x-req:checked").length;
      f2.querySelector("summary").textContent = `Procedures (${n2} of ${reqs.length})`;
    }));
    const opts = () => {
      const reqIds = [...f2.querySelectorAll(".x-req:checked")].map((c) => c.value);
      return { programId: p2.id, from: $("#x-from").value || "", to: $("#x-to").value || "", reqIds: reqIds.length === reqs.length ? null : reqIds };
    };
    const busy = (on) => {
      $("#x-busy").classList.toggle("hidden", !on);
      f2.querySelectorAll("button").forEach((b2) => {
        b2.disabled = on;
      });
    };
    const run = async (kind) => {
      const o2 = opts();
      const err = $("#x-err");
      err.textContent = "";
      const X = await Promise.resolve().then(() => (init_export(), export_exports));
      const count = X.selectCases(o2).length;
      if (o2.reqIds && !o2.reqIds.length) {
        err.textContent = "Tick at least one procedure.";
        return;
      }
      if (!count) {
        err.textContent = "No cases match these dates and procedures.";
        return;
      }
      busy(true);
      const msg = (m) => {
        $("#x-msg").textContent = m;
      };
      try {
        const base = X.submissionBaseName(p2.id);
        if (kind === "xlsx") {
          msg("Case log");
          await saveBlob(await X.buildExcel(o2), `${base} - Case log.xlsx`, isPhone());
        } else if (kind === "pdf") {
          msg("Report");
          await saveBlob(await X.buildPDF(o2, msg), `${base} - Case report.pdf`, isPhone());
        } else {
          o2.excel = $("#x-xlsx").checked;
          o2.pdf = $("#x-pdf").checked;
          o2.photos = $("#x-photos").checked;
          if (!o2.excel && !o2.pdf && !o2.photos) {
            err.textContent = "Tick at least one item to include.";
            busy(false);
            return;
          }
          const out = await X.buildSubmission(o2, msg);
          await saveBlob(out.blob, out.filename, isPhone());
          toast(`${out.filename} is ready with ${out.caseCount} ${out.caseCount === 1 ? "case" : "cases"}.`, 5e3);
        }
      } catch (ex) {
        console.error(ex);
        err.textContent = "The export stopped. " + (ex.message || "");
      }
      busy(false);
    };
    f2.addEventListener("submit", (e2) => {
      e2.preventDefault();
      run("zip");
    });
    f2.querySelectorAll("[data-only]").forEach((b2) => b2.addEventListener("click", () => run(b2.dataset.only)));
  }
  async function doBackup() {
    if (!S.photos.length && !S.cases.length) {
      toast("There are no cases to back up yet.");
      return;
    }
    toast("Packing backup", 6e4);
    try {
      const X = await Promise.resolve().then(() => (init_export(), export_exports));
      const out = await X.buildBackup();
      const how = await saveBlob(out.blob, out.filename, isPhone());
      document.querySelectorAll(".toast").forEach((t2) => t2.remove());
      if (how === "cancelled") return;
      await markBackup();
      toast(`${out.filename} saved.`, 5e3);
      render();
    } catch (ex) {
      console.error(ex);
      document.querySelectorAll(".toast").forEach((t2) => t2.remove());
      toast("The backup could not be made. " + (ex.message || ""), 6e3);
    }
  }
  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = accept;
      inp.className = "file-hidden";
      inp.addEventListener("change", () => {
        resolve(inp.files[0] || null);
        inp.remove();
      });
      document.body.appendChild(inp);
      inp.click();
    });
  }
  async function doImport() {
    const file = await pickFile(".zip,application/zip");
    if (!file) return;
    toast("Reading " + file.name, 6e4);
    try {
      const X = await Promise.resolve().then(() => (init_export(), export_exports));
      const { data, blobs } = await X.readBackup(file);
      document.querySelectorAll(".toast").forEach((t2) => t2.remove());
      const theirs = data.profile?.name || "";
      if (S.profile && theirs && theirs.trim().toLowerCase() !== S.profile.name.trim().toLowerCase()) {
        const go2 = await ask({
          title: "Import another doctor's cases?",
          body: esc(`This backup is ${theirs}'s while this app is set up for ${S.profile.name}. Their cases would be added under ${S.profile.name}'s name on every export.`),
          buttons: [{ label: "Cancel", value: false }, { label: "Import anyway", kind: "primary", value: true }]
        });
        if (!go2) return;
      }
      const res = await merge(data, blobs);
      toast(`Imported ${res.added} new ${res.added === 1 ? "case" : "cases"}${res.updated ? ` and updated ${res.updated}` : ""}.`, 5e3);
      go("#/tally");
    } catch (ex) {
      console.error(ex);
      document.querySelectorAll(".toast").forEach((t2) => t2.remove());
      toast(ex.message || `${file.name} could not be imported.`, 6e3);
    }
  }
  async function renderSettings() {
    $app.innerHTML = shell("settings", `
    <div class="page-head"><div><h1>Settings</h1></div></div>
    <form class="card" id="nf" novalidate>
      <label class="field" style="margin-bottom:12px"><span class="label">Doctor's name</span><input type="text" id="n-name" value="${esc(S.profile.name)}">
        <span class="hint">Every export carries this name.</span></label>
      <button class="btn secondary small" type="submit">Save name</button>
    </form>
    <div class="section-title">Programs</div>
    <div class="req-list">${S.programs.map((p2) => {
      const t2 = tally(p2.id);
      return `<a class="req-item" href="#/program/${p2.id}"><div class="req-top"><span class="nm">${esc(p2.name)}</span><span class="ct">${t2.counted} <small>/ ${t2.needed}</small></span></div>
        <div class="meta">${esc(p2.institution || "")}${p2.deadline ? " \xB7 Due " + fmtDate(p2.deadline) : ""} \xB7 Edit procedures and deadline</div></a>`;
    }).join("")}</div>
    <div class="row" style="margin-top:8px"><a class="btn quiet" href="#/program/new">${I2.plus}Add program</a></div>

    <div class="section-title">Backup</div>
    <div class="card">
      <p class="muted">Back up to your desktop or Google Drive since cases and photos are stored only on this device.</p>
      <div class="row"><button class="btn secondary" data-act="backup">Back up now</button><button class="btn secondary" data-act="import">Import a backup</button></div>
      <p class="meta" style="margin:12px 0 0">${S.lastBackupAt ? "Last backup " + fmtDate(S.lastBackupAt.slice(0, 10)) : "No backup yet"}</p>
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
    $app.querySelector("#nf").addEventListener("submit", async (e2) => {
      e2.preventDefault();
      const v2 = $app.querySelector("#n-name").value.trim();
      if (!v2) {
        $app.querySelector("#n-name").classList.add("invalid");
        return;
      }
      await saveProfile({ name: v2 });
      toast("Name saved.");
    });
    const box = $app.querySelector("#storage");
    let used = S.photos.reduce((s2, p2) => s2 + (p2.size || p2.blob?.size || 0) + (p2.thumb?.size || 0), 0);
    let quota = null, persisted = null;
    try {
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        used = est.usage || used;
        quota = est.quota;
      }
      if (navigator.storage?.persisted) persisted = await navigator.storage.persisted();
    } catch (e2) {
    }
    if (!box.isConnected) return;
    box.innerHTML = `<p style="margin:0 0 6px"><b>${fmtBytes(used)}</b> <span class="meta">used by ${S.photos.length} photos and ${S.cases.length} cases${quota ? `, ${fmtBytes(quota)} available to the app` : ""}</span></p>
    <p class="meta" style="margin:0">${persisted ? "The browser will keep this data when the device runs low on space." : "The browser can clear this data when the device runs low on space. Install Case Monitor to your home screen and back up often."}</p>`;
  }
  function renderProgramForm(id) {
    const p2 = id ? program(id) : null;
    if (id && !p2) return go("#/settings");
    const reqs = p2 ? reqsOf(p2.id) : [{ name: "", target: "" }];
    $app.innerHTML = shell("settings", `
    <div class="page-head"><div><a href="#/settings" class="meta">Settings</a><h1>${p2 ? "Edit program" : "New program"}</h1></div></div>
    <form class="card" id="pf" novalidate>
      <label class="field"><span class="label">Program</span><input type="text" id="p-name" value="${esc(p2?.name || "")}" placeholder="Diploma in Aesthetic Medicine"></label>
      <label class="field"><span class="label">Institution</span><input type="text" id="p-inst" value="${esc(p2 ? p2.institution : DEFAULT_INSTITUTION)}"></label>
      <label class="field"><span class="label">Submission deadline</span><input type="date" id="p-dead" value="${esc(p2?.deadline || "")}"><span class="hint">Leave it blank if there is no date yet.</span></label>
      <div class="field"><span class="label">Required cases</span>
        <div class="req-head" style="margin-top:8px"><span>Procedure</span><span>Cases needed</span><span></span></div>
        <div id="req-rows">${reqRowsHTML(reqs)}</div>
        <button type="button" class="btn quiet" data-act="add-req">${I2.plus}Add procedure</button>
        <span class="err" id="p-err"></span></div>
      <div class="row"><button class="btn primary" type="submit">${p2 ? "Save program" : "Add program"}</button>
        ${p2 ? '<span class="spacer"></span><button class="btn danger" type="button" id="p-del">Delete program</button>' : ""}</div>
    </form>
  `, { fab: false });
    const f2 = $app.querySelector("#pf");
    f2.addEventListener("submit", async (e2) => {
      e2.preventDefault();
      const err = f2.querySelector("#p-err");
      const name = f2.querySelector("#p-name").value.trim();
      if (!name) {
        f2.querySelector("#p-name").classList.add("invalid");
        err.textContent = "Add the program name.";
        return;
      }
      const rows = readReqRows(f2);
      if (!validateReqs(rows, err)) return;
      if (p2) {
        const kept = new Set(rows.map((r2) => r2.id).filter(Boolean));
        const blocked = reqsOf(p2.id).find((r2) => !kept.has(r2.id) && S.cases.some((c) => c.requirementId === r2.id));
        if (blocked) {
          const n2 = S.cases.filter((c) => c.requirementId === blocked.id).length;
          err.textContent = `${blocked.name} has ${n2} logged ${n2 === 1 ? "case" : "cases"}. Delete or move ${n2 === 1 ? "it" : "them"} before removing the procedure.`;
          return;
        }
      }
      const saved = await saveProgram({ ...p2 ? { id: p2.id } : {}, name, institution: f2.querySelector("#p-inst").value.trim(), deadline: f2.querySelector("#p-dead").value || "" }, rows);
      if (!p2) await setCurrentProgram(saved.id);
      toast(p2 ? "Program saved." : `${saved.name} added.`);
      go(p2 ? "#/settings" : "#/tally");
    });
    const del = f2.querySelector("#p-del");
    if (del) del.addEventListener("click", async () => {
      const cases = S.cases.filter((c) => c.programId === p2.id);
      const nPh = S.photos.filter((ph) => cases.some((c) => c.id === ph.caseId)).length;
      const ok = await ask({
        title: `Delete ${p2.name}?`,
        body: esc(cases.length ? `Its ${cases.length} ${cases.length === 1 ? "case" : "cases"} and ${nPh} ${nPh === 1 ? "photo" : "photos"} will be removed from this device. Back up first if you want to keep them.` : "The program has no cases."),
        buttons: [{ label: "Keep", value: false }, { label: "Delete program", kind: "danger solid", value: true }]
      });
      if (!ok) return;
      await deleteProgram(p2.id);
      toast("Program deleted.");
      go(S.programs.length ? "#/settings" : "#/");
    });
  }
  document.addEventListener("click", async (e2) => {
    const a2 = e2.target.closest("[data-act]");
    if (!a2) return;
    const act = a2.dataset.act;
    if (act === "add-req") {
      const box = document.getElementById("req-rows");
      box.insertAdjacentHTML("beforeend", reqRowsHTML([{ name: "", target: "" }]));
      box.lastElementChild.querySelector(".rq-name").focus();
    } else if (act === "rm-req") {
      const rows = document.querySelectorAll(".req-row");
      if (rows.length > 1) a2.closest(".req-row").remove();
      else a2.closest(".req-row").querySelectorAll("input").forEach((i2) => {
        i2.value = "";
      });
    } else if (act === "switch-program") {
      switchProgram();
    } else if (act === "backup") {
      doBackup();
    } else if (act === "import") {
      doImport();
    } else if (act === "erase") {
      const ok = await ask({
        title: "Erase everything on this device?",
        body: esc(`${S.programs.length} ${S.programs.length === 1 ? "program" : "programs"}, ${S.cases.length} cases and ${S.photos.length} photos will be removed and cannot be recovered without a backup.`),
        buttons: [{ label: "Keep", value: false }, { label: "Erase", kind: "danger solid", value: true }]
      });
      if (!ok) return;
      urls.forEach((u2, id) => dropURL(id));
      await reset();
      go("#/");
    }
  });
  function switchProgram() {
    const scrim = document.createElement("div");
    scrim.className = "scrim";
    scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sp-t"><h2 id="sp-t">Programs</h2>
    ${S.programs.map((p2) => {
      const t2 = tally(p2.id);
      return `<button class="prog-opt" data-id="${p2.id}" aria-current="${p2.id === S.currentProgramId}"><b>${esc(p2.name)}</b><div class="meta">${t2.counted} of ${t2.needed} done${p2.deadline ? " \xB7 Due " + fmtDate(p2.deadline) : ""}</div></button>`;
    }).join("")}
    <div class="actions"><button class="btn quiet" data-new>${I2.plus}Add program</button></div></div>`;
    const close = () => scrim.remove();
    scrim.addEventListener("click", async (e2) => {
      if (e2.target === scrim) return close();
      const opt = e2.target.closest(".prog-opt");
      if (opt) {
        await setCurrentProgram(opt.dataset.id);
        close();
        go("#/tally");
      }
      if (e2.target.closest("[data-new]")) {
        close();
        go("#/program/new");
      }
    });
    document.body.appendChild(scrim);
  }
  window.addEventListener("hashchange", render);
  (async () => {
    try {
      await load();
    } catch (e2) {
      $app.innerHTML = `<main><div class="card"><h2>Case Monitor could not open its storage.</h2><p class="muted">${esc(e2.message || "")}</p><p class="muted">Private browsing blocks app storage. Open the app in a normal window.</p></div></main>`;
      return;
    }
    render();
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(() => {
      });
    }
  })();
  window.__cm = { store: store_exports, S, uid };
})();

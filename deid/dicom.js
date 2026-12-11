/* DICOM 비식별화: 머리글(태그) 정리 + 화면 글자(픽셀) 가리기
   - DICOM PS3.15 Basic Application Level Confidentiality Profile 을 바탕으로 한 간추린 규칙
   - 같은 환자 = 같은 가명 번호 · 같은 날짜 이동량, 같은 UID = 같은 새 UID (검사 · 시리즈 묶음 유지)
   - 압축되지 않은 영상(8 · 16비트)은 화면 글자 자리를 0으로 지움. 압축 영상은 머리글만 정리하고 알림
   - 파일은 브라우저 밖으로 나가지 않음 */
'use strict';
const DC = {files: [], cur: 0, pid: new Map(), uid: new Map(), shift: new Map(), keyCode: '',
  o: {name: 'pseudo', id: 'pseudo', prefix: 'P', birth: 'year', date: 'shift', days: 30, uid: true, inst: true, priv: true, overlay: true, desc: 'scrub', top: 0, bot: 0, set: 0}};
window.DC = DC;
const LONGVR = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT', 'SV', 'UV']);
const T = s => s.toUpperCase();
/* 지울 태그 (Basic Profile 중 자주 쓰이는 것) */
const DC_REMOVE = new Set(['00080080', '00080081', '00080082', '00080090', '00080092', '00080094', '00080096', '00081010', '00081040', '00081048', '00081049', '00081050', '00081052', '00081060', '00081062', '00081070', '00081072', '00081120', '00181000', '00100021', '00100032', '00101000', '00101001', '00101002', '00101005', '00101040', '00101060', '00101090', '00102150', '00102152', '00102154', '00102160', '00102180', '001021B0', '00104000', '00321032', '00321033', '00380300', '00380400', '00400006', '00400275', '0040A123', '00402400', '00203401', '00204000', '00081084']);
const DC_EMPTY = new Set(['00080050', '00200010', '00400253', '00401001']); // 접수번호 · 검사ID 등 → 빈 값
const DC_UID = new Set(['0020000D', '0020000E', '00080018', '00020003', '00200052', '00081155', '00080014', '00880140', '00209161', '00209164', '30060024', '300600C2', '00404023', '00080058']);
const DC_DATE = new Set(['00080020', '00080021', '00080022', '00080023', '00080012', '00080024', '00080025', '00321050', '00400244', '00400250', '00400002', '00400004', '00181012', '00080015', '00181202']);
const DC_DESC = new Set(['00081030', '0008103E', '00321060', '00400254', '00180015', '00081032']);
const DC_NAMES = {'00100010': '환자 이름', '00100020': '환자 ID', '00100030': '생년월일', '00100040': '성별', '00101010': '나이', '00080020': '검사일', '00080060': '검사 종류', '00080070': '제조사', '00081090': '장비 모델', '00080080': '기관명', '00080090': '의뢰 의사', '00081050': '검사 의사', '00081070': '검사자', '00080050': '접수 번호', '00200010': '검사 ID', '0020000D': '검사 UID', '0020000E': '시리즈 UID', '00080018': '영상 UID', '00081030': '검사 설명', '0008103E': '시리즈 설명', '00181000': '장비 일련번호', '00081010': '장비 이름', '00280301': '화면 글자 있음', '00120062': '식별정보 제거됨', '00120063': '제거 방법'};

/* ---------- 읽기 ---------- */
function dcmParse(buf) {
  const u8 = new Uint8Array(buf); const dv = new DataView(buf);
  if (u8.length < 132 || String.fromCharCode(u8[128], u8[129], u8[130], u8[131]) !== 'DICM') throw new Error('DICOM 파일이 아닙니다 (DICM 표시 없음)');
  let off = 132; const meta = [];
  while (off + 8 <= u8.length && dv.getUint16(off, true) === 2) { const r = readEl(dv, u8, off, true); meta.push(r.e); off = r.next; }
  const ts = vStr((meta.find(e => e.tag === '00020010') || {}).value);
  if (ts === '1.2.840.10008.1.2.2') throw new Error('Big Endian 전송 구문은 지원하지 않습니다');
  if (ts === '1.2.840.10008.1.2.1.99') throw new Error('Deflate 압축 DICOM은 지원하지 않습니다');
  const explicit = ts !== '1.2.840.10008.1.2';
  const ds = readDS(dv, u8, off, u8.length, explicit);
  return {meta, els: ds.els, ts, explicit};
}
function readEl(dv, u8, off, explicit) {
  const g = dv.getUint16(off, true), el = dv.getUint16(off + 2, true); const tag = T(g.toString(16).padStart(4, '0') + el.toString(16).padStart(4, '0'));
  let vr = null, len, hdr;
  if (explicit) { vr = String.fromCharCode(u8[off + 4], u8[off + 5]); if (LONGVR.has(vr)) { len = dv.getUint32(off + 8, true); hdr = 12; } else if (/^[A-Z]{2}$/.test(vr)) { len = dv.getUint16(off + 6, true); hdr = 8; } else { vr = null; len = dv.getUint32(off + 4, true); hdr = 8; } }
  else { len = dv.getUint32(off + 4, true); hdr = 8; }
  const start = off + hdr; const e = {tag, vr};
  if (len === 0xFFFFFFFF) {
    if (tag === '7FE00010') { let p = start; while (p + 8 <= u8.length) { const gg = dv.getUint16(p, true), ee = dv.getUint16(p + 2, true), ll = dv.getUint32(p + 4, true); p += 8; if (gg === 0xFFFE && ee === 0xE0DD) break; p += ll; } e.encaps = u8.subarray(start, p); return {e, next: p}; }
    const r = readItems(dv, u8, start, null, explicit && vr !== 'UN'); e.items = r.items; return {e, next: r.next};
  }
  // 암묵적 VR이면 SQ 여부를 알 수 없으므로 값이 항목 표시(FFFE,E000)로 시작하면 시퀀스로 읽음
  const looksSQ = !vr && len >= 8 && dv.getUint16(start, true) === 0xFFFE && dv.getUint16(start + 2, true) === 0xE000;
  if (vr === 'SQ' || looksSQ) { try { const r = readItems(dv, u8, start, start + len, explicit); e.items = r.items; return {e, next: start + len}; } catch (er) { if (vr === 'SQ') throw er; } }
  e.value = u8.subarray(start, start + len); return {e, next: start + len};
}
function readItems(dv, u8, off, end, explicit) {
  const items = [];
  while (off + 8 <= u8.length && (end == null || off < end)) {
    const g = dv.getUint16(off, true), e = dv.getUint16(off + 2, true), len = dv.getUint32(off + 4, true);
    if (g === 0xFFFE && e === 0xE0DD) return {items, next: off + 8};
    if (g !== 0xFFFE || e !== 0xE000) throw new Error('시퀀스 구조를 읽지 못했습니다');
    if (len === 0xFFFFFFFF) { const r = readDS(dv, u8, off + 8, u8.length, explicit, true); items.push(r.els); off = r.next; }
    else { items.push(readDS(dv, u8, off + 8, off + 8 + len, explicit).els); off += 8 + len; }
  }
  return {items, next: off};
}
function readDS(dv, u8, off, end, explicit, inItem) {
  const els = [];
  while (off + 8 <= end) { const g = dv.getUint16(off, true), e = dv.getUint16(off + 2, true);
    if (g === 0xFFFE && e === 0xE00D) return {els, next: off + 8};
    const r = readEl(dv, u8, off, explicit); els.push(r.e); off = r.next; }
  return {els, next: off};
}
const dec8 = new TextDecoder('latin1');
function vStr(v, cs) { if (!v) return ''; let s; try { s = new TextDecoder(cs === 'kr' ? 'euc-kr' : 'utf-8', {fatal: cs !== 'kr'}).decode(v); } catch (e) { try { s = new TextDecoder('euc-kr').decode(v); } catch (e2) { s = dec8.decode(v); } } return s.replace(/\x1b[\$\(\)][A-Za-z@]?[A-Za-z@]?/g, '').replace(/[\0\s]+$/, '').replace(/^\s+/, ''); }
const vUS = v => v && v.length >= 2 ? new DataView(v.buffer, v.byteOffset, v.byteLength).getUint16(0, true) : 0;
function denc(s, ui) { const b = new TextEncoder().encode(s); if (b.length % 2 === 0) return b; const o = new Uint8Array(b.length + 1); o.set(b); o[b.length] = ui ? 0 : 0x20; return o; }
const dfind = (els, tag) => els.find(e => e.tag === tag);

/* ---------- 쓰기 ---------- */
function wEl(e, explicit, out) {
  const g = parseInt(e.tag.slice(0, 4), 16), el = parseInt(e.tag.slice(4), 16);
  const h = (vr, len, undef) => { const a = []; const p = new DataView(new ArrayBuffer(12)); p.setUint16(0, g, true); p.setUint16(2, el, true);
    if (explicit && vr) { p.setUint8(4, vr.charCodeAt(0)); p.setUint8(5, vr.charCodeAt(1)); if (LONGVR.has(vr)) { p.setUint16(6, 0, true); p.setUint32(8, undef ? 0xFFFFFFFF : len, true); a.push(new Uint8Array(p.buffer, 0, 12)); } else { p.setUint16(6, len, true); a.push(new Uint8Array(p.buffer, 0, 8)); } }
    else { p.setUint32(4, undef ? 0xFFFFFFFF : len, true); a.push(new Uint8Array(p.buffer, 0, 8)); } return a[0]; };
  if (e.items) { const body = []; for (const it of e.items) { const ib = wDS(it, explicit); const ih = new DataView(new ArrayBuffer(8)); ih.setUint16(0, 0xFFFE, true); ih.setUint16(2, 0xE000, true); ih.setUint32(4, ib.length, true); body.push(new Uint8Array(ih.buffer), ib); }
    const B = cat(body); out.push(h(explicit ? 'SQ' : null, B.length), B); return; }
  if (e.encaps) { out.push(h(e.vr || 'OB', 0, true), e.encaps); return; }
  let v = e.value || new Uint8Array(0); let vr = e.vr; if (explicit && vr && !LONGVR.has(vr) && v.length > 65534) vr = 'UN';
  out.push(h(vr, v.length), v);
}
function wDS(els, explicit) { const out = []; els.forEach(e => wEl(e, explicit, out)); return cat(out); }
function cat(arr) { const n = arr.reduce((a, b) => a + b.length, 0); const o = new Uint8Array(n); let p = 0; for (const a of arr) { o.set(a, p); p += a.length; } return o; }
function dcmWrite(d) {
  const meta = d.meta.filter(e => e.tag !== '00020000'); const mb = wDS(meta, true);
  const gl = {tag: '00020000', vr: 'UL', value: new Uint8Array(new Uint32Array([mb.length]).buffer)};
  return cat([new Uint8Array(128), new TextEncoder().encode('DICM'), wDS([gl], true), mb, wDS(d.els, d.explicit)]);
}

/* ---------- 비식별화 규칙 ---------- */
function newUid(old) { if (!DC.uid.has(old)) { const r = crypto.getRandomValues(new Uint8Array(16)); let n = 0n; r.forEach(b => n = (n << 8n) | BigInt(b)); DC.uid.set(old, '2.25.' + n.toString()); } return DC.uid.get(old); }
function pidOf(key) { if (window.AUTO && AUTO.on) { const p = AUTO.pid(key); DC.pid.set(key, p); return p; } if (!DC.pid.has(key)) DC.pid.set(key, DC.o.prefix + String(DC.pid.size + 1).padStart(5, '0')); return DC.pid.get(key); }
function shiftOf(key) { if (window.AUTO && AUTO.on && !DC.shift.has(key)) DC.shift.set(key, AUTO.shift(key, DC.o.days)); if (!DC.shift.has(key)) { let x = 0; const n = Math.max(1, DC.o.days); while (!x) x = rnd(2 * n + 1) - n; DC.shift.set(key, x); } return DC.shift.get(key); }
function shiftDA(s, k) { const m = s.match(/^(\d{4})(\d{2})(\d{2})(.*)$/); if (!m) return s; const d = new Date(+m[1], +m[2] - 1, +m[3]); d.setDate(d.getDate() + k); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + m[4]; }
function dcmClean(f) {
  const o = DC.o; const d = f.d; const ch = []; const cs = f.cs;
  const key = f.pidRaw || f.nameRaw || f.name; const ps = pidOf(key); const sh = o.date === 'shift' ? shiftOf(key) : 0;
  const names = new Set([f.nameRaw, ...String(f.nameRaw || '').split(/[\^\s]+/)].filter(x => x && x.length >= 2));
  const scrub = scrubber(names, {digits: true, dates: false});
  const log = (tag, b, a) => { if (ch.length < 400) ch.push([tag, b, a]); };
  const walk = (els, top) => {
    const out = [];
    for (const e of els) {
      const g = parseInt(e.tag.slice(0, 4), 16); const t = e.tag;
      if (o.priv && g % 2 === 1) { log(t, '(사설 태그)', '삭제'); continue; }
      if (o.overlay && g >= 0x6000 && g <= 0x60FF && g % 2 === 0) { log(t, '(오버레이)', '삭제'); continue; }
      if (o.inst && DC_REMOVE.has(t)) { log(t, e.items ? '(시퀀스)' : vStr(e.value, cs), '삭제'); continue; }
      if (e.items) { out.push(Object.assign({}, e, {items: e.items.map(it => walk(it, false))})); continue; }
      if (!e.value || e.encaps) { out.push(e); continue; }
      const v = vStr(e.value, cs); let nv = null;
      if (t === '00100010') nv = o.name === 'pseudo' ? ps : '';
      else if (t === '00100020') nv = o.id === 'pseudo' ? ps : '';
      else if (t === '00100030') nv = o.birth === 'year' ? (v.slice(0, 4) ? v.slice(0, 4) + '0101' : '') : o.birth === 'keep' ? null : '';
      else if (t === '00101010') { const a = parseInt(v); if (a >= 90) nv = '090Y'; }
      else if (o.inst && DC_EMPTY.has(t)) nv = '';
      else if (o.uid && DC_UID.has(t) && v) nv = newUid(v);
      else if ((e.vr === 'DA' || e.vr === 'DT' || DC_DATE.has(t)) && v && o.date !== 'keep') nv = o.date === 'shift' ? shiftDA(v, sh) : v.slice(0, 4) + '0101';
      else if (DC_DESC.has(t) && o.desc !== 'keep') nv = o.desc === 'drop' ? '' : scrub(v).replace(/[가-힣]{2,4}/g, w => isKName(w) || /^[가-힣]{3}$/.test(w) && SURN.includes(w[0]) ? '[이름]' : w).replace(/\[(이름|번호|전화|이메일|주민번호)\]/g, 'X');
      if (nv != null && nv !== v) { log(t, v, nv === '' ? '(빈 값)' : nv); out.push(Object.assign({}, e, {value: denc(nv, e.vr === 'UI' || (o.uid && DC_UID.has(t)))})); }
      else out.push(e);
    }
    return out;
  };
  let els = walk(d.els, true);
  // 픽셀 글자 가리기
  let pix = 'none'; const P = dfind(els, '7FE00010');
  if (P && f.px) { const B = dcmBoxes(f); if (B.length) { if (P.encaps) pix = 'compressed'; else { els = els.map(e => e === P ? Object.assign({}, e, {value: dcmMaskPixels(f, P.value, B)}) : e); pix = 'masked'; log('7FE00010', '(영상)', `화면 글자 ${B.length}곳 지움`); } } }
  // 식별정보 제거 표시
  const setv = (tag, vr, s) => { const i = els.findIndex(e => e.tag === tag); const ne = {tag, vr, value: denc(s)}; if (i >= 0) els[i] = ne; else { els.push(ne); } };
  setv('00120062', 'CS', 'YES'); setv('00120063', 'LO', 'DICOM PS3.15 BASIC PROFILE' + (o.date === 'shift' ? ' + DATE SHIFT' : '') + (o.uid ? ' + UID REMAP' : ''));
  if (pix === 'masked') setv('00280301', 'CS', 'NO');
  els.sort((a, b) => a.tag < b.tag ? -1 : 1);
  // 메타 정보
  const sop = dfind(els, '00080018'); const meta = d.meta.map(e => e.tag === '00020003' && sop ? Object.assign({}, e, {value: sop.value}) : e.tag === '00020016' || e.tag === '00020100' ? null : e).filter(Boolean);
  return {out: dcmWrite({meta, els, explicit: d.explicit}), ch, ps, pix};
}
/* 픽셀 */
function dcmPx(d) {
  const E = d.els; const rows = vUS((dfind(E, '00280010') || {}).value), cols = vUS((dfind(E, '00280011') || {}).value), ba = vUS((dfind(E, '00280100') || {}).value), spp = vUS((dfind(E, '00280002') || {}).value) || 1;
  const pc = vUS((dfind(E, '00280006') || {}).value), nf = parseInt(vStr((dfind(E, '00280008') || {}).value)) || 1, pi = vStr((dfind(E, '00280004') || {}).value), P = dfind(E, '7FE00010');
  if (!rows || !cols || !P) return null; return {rows, cols, ba, spp, pc, nf, pi, enc: !!P.encaps, ok: !P.encaps && (ba === 8 || ba === 16) && (spp === 1 || spp === 3)};
}
function dcmBoxes(f) { const p = f.px; const B = []; const o = DC.o;
  if (o.top > 0) B.push({x: 0, y: 0, w: p.cols, h: Math.round(p.rows * o.top / 100)}); if (o.bot > 0) { const h = Math.round(p.rows * o.bot / 100); B.push({x: 0, y: p.rows - h, w: p.cols, h}); }
  if (o.set && p.ok && window.setById) { const st = setById(o.set); if (st) { if (f.tmSet !== o.set) { const c = dcmPreview(f); f.tmSet = o.set; f.tm = c ? setPick(st, c, p.cols, p.rows) : null; }
    if (f.tm && f.tm.ok) f.tm.t.boxes.forEach(b => B.push({x: Math.round(b.x * p.cols), y: Math.round(b.y * p.rows), w: Math.round(b.w * p.cols), h: Math.round(b.h * p.rows)})); } }
  (f.boxes || []).forEach(b => B.push(b)); return B; }
function dcmMaskPixels(f, v, B) {
  const p = f.px; if (!p.ok) return v; const o = new Uint8Array(v); const bpp = p.ba / 8; const fsz = p.rows * p.cols * p.spp * bpp;
  for (let fr = 0; fr < p.nf; fr++) { const base = fr * fsz;
    for (const b of B) for (let y = Math.max(0, b.y); y < Math.min(p.rows, b.y + b.h); y++) for (let x = Math.max(0, b.x); x < Math.min(p.cols, b.x + b.w); x++) {
      if (p.spp === 3 && p.pc === 1) { for (let c = 0; c < 3; c++) { const i = base + (c * p.rows * p.cols + y * p.cols + x) * bpp; o.fill(0, i, i + bpp); } }
      else { const i = base + (y * p.cols + x) * p.spp * bpp; o.fill(0, i, i + p.spp * bpp); } } }
  return o;
}
function dcmPreview(f, maxW) {
  const p = f.px; if (!p || !p.ok) return null; const v = dfind(f.d.els, '7FE00010').value; const c = document.createElement('canvas'); c.width = p.cols; c.height = p.rows; const g = c.getContext('2d'); const im = g.createImageData(p.cols, p.rows);
  const n = p.rows * p.cols; let mn = Infinity, mx = -Infinity; const dv = new DataView(v.buffer, v.byteOffset, v.byteLength);
  const px = i => p.ba === 16 ? dv.getUint16(i * 2, true) : v[i];
  if (p.spp === 1) { for (let i = 0; i < n; i += 7) { const q = px(i); if (q < mn) mn = q; if (q > mx) mx = q; } const r = mx - mn || 1; const inv = p.pi === 'MONOCHROME1';
    for (let i = 0; i < n; i++) { let q = Math.round((px(i) - mn) / r * 255); if (inv) q = 255 - q; im.data.set([q, q, q, 255], i * 4); } }
  else for (let i = 0; i < n; i++) { const R = p.pc === 1 ? [v[i], v[n + i], v[2 * n + i]] : [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]; im.data.set([R[0], R[1], R[2], 255], i * 4); }
  g.putImageData(im, 0, 0); return c;
}

/* ---------- 파일 ---------- */
async function dcmAdd(files) {
  const fs = [...files]; if (!fs.length) return; busy(true, 'DICOM 읽는 중…', 0); let bad = 0;
  try { await tplLoad(); } catch (e) {}
  for (let i = 0; i < fs.length; i++) { const f = fs[i]; busy(true, `DICOM 읽는 중… ${i + 1}/${fs.length}`, i / fs.length); if (i % 20 === 0) await tick();
    try { const buf = await f.arrayBuffer(); const d = dcmParse(buf); const csr = vStr((dfind(d.els, '00080005') || {}).value); const cs = /149/.test(csr) ? 'kr' : 'utf8';
      const g = t => vStr((dfind(d.els, t) || {}).value, cs); const priv = d.els.filter(e => parseInt(e.tag.slice(0, 4), 16) % 2 === 1).length;
      DC.files.push({name: f.name, size: f.size, hash: await sha256(buf), d, cs, nameRaw: g('00100010'), pidRaw: g('00100020'), birth: g('00100030'), sex: g('00100040'), date: g('00080020'), mod: g('00080060'), maker: g('00080070'), model: g('00081090'), inst: g('00080080'), burned: g('00280301'), desc: g('00081030'), priv, ts: d.ts, px: dcmPx(d), boxes: []}); }
    catch (e) { bad++; console.warn(f.name, e); } }
  busy(false); if (bad) toast(`${bad}개는 DICOM으로 읽지 못했습니다`, 4000); dcmDraw();
}
const mk = s => !s ? '' : s.length <= 1 ? '*' : s[0] + '*'.repeat(Math.max(1, s.length - 2)) + (s.length > 2 ? s[s.length - 1] : '');
const TSN = {'1.2.840.10008.1.2': '비압축 (Implicit)', '1.2.840.10008.1.2.1': '비압축', '1.2.840.10008.1.2.4.50': 'JPEG', '1.2.840.10008.1.2.4.70': 'JPEG 무손실', '1.2.840.10008.1.2.4.90': 'JPEG 2000 무손실', '1.2.840.10008.1.2.4.91': 'JPEG 2000', '1.2.840.10008.1.2.5': 'RLE'};
function dcmDraw() {
  const box = $('#tab-dcm'); const L = DC.files; const o = DC.o;
  if (!L.length) { box.innerHTML = `<div class="card"><label class="drop multi" id="dcDrop"><div class="ic">${IB('dicom')}</div><b>DICOM 파일을 끌어 놓거나 눌러서 고르세요 (여러 개 · 폴더)</b><span class="muted">.dcm 또는 확장자 없는 DICOM — OCT · 안저 · 초음파 · 형광안저 등 장비 내보내기 파일</span><input type="file" id="dcFile" multiple hidden></label>
      <div class="hrow" style="justify-content:center;margin-top:8px"><label class="btn s">${I.image}폴더째 고르기<input type="file" id="dcDir" webkitdirectory multiple hidden></label></div>
      <div class="note" style="margin-top:12px">${I.info}<div>머리글의 <b>환자 이름 · ID · 생년월일 · 기관 · 의료진 · 날짜 · UID · 사설 태그</b>를 DICOM 표준 비식별화 규칙(PS3.15 Basic Profile)에 맞춰 정리합니다. 같은 환자는 같은 가명 번호, 같은 검사는 같은 새 UID를 받아 검사 · 시리즈 묶음이 유지됩니다. 압축되지 않은 영상은 화면에 찍힌 글자 자리도 지웁니다.</div></div></div>`;
    const a = $('#dcFile'), b = $('#dcDir'), dr = $('#dcDrop'); a.onchange = () => dcmAdd(a.files); b.onchange = () => dcmAdd(b.files);
    dr.ondragover = e => { e.preventDefault(); dr.classList.add('over'); }; dr.ondragleave = () => dr.classList.remove('over'); dr.ondrop = e => { e.preventDefault(); dr.classList.remove('over'); dcmAdd(e.dataTransfer.files); }; return; }
  const pts = new Set(L.map(f => f.pidRaw || f.nameRaw)).size, comp = L.filter(f => f.px && f.px.enc).length, burned = L.filter(f => /YES/i.test(f.burned)).length, pv = L.reduce((a, f) => a + f.priv, 0);
  const f = L[DC.cur] || L[0];
  box.innerHTML = `<div class="card"><div class="hrow"><h2>${I.dicom}DICOM ${fmtN(L.length)}개 · 환자 ${pts}명</h2><div class="hrow" style="gap:6px"><label class="btn s">＋ 더하기<input type="file" id="dcMore" multiple hidden></label><button class="btn s" id="dcClr">모두 지우기</button></div></div>
    <div class="metrics" style="margin-top:8px"><div><small>환자 이름 · ID 있음</small><b>${L.filter(x => x.nameRaw || x.pidRaw).length}</b><small>개</small></div><div><small>기관 · 의료진 정보</small><b>${L.filter(x => x.inst).length}</b><small>개</small></div><div><small>사설 태그</small><b>${fmtN(pv)}</b><small>개 (장비별 숨은 정보)</small></div><div><small>화면 글자 표시(BurnedIn=YES) · 압축 영상</small><b>${burned} · ${comp}</b><small>압축 영상은 화면 글자를 지울 수 없음</small></div></div></div>
   <div class="card"><h3 style="margin-top:0">비식별화 규칙</h3><div class="opts">
     <label class="sm">환자 이름 <select data-o="name"><option value="pseudo" ${o.name === 'pseudo' ? 'selected' : ''}>가명 번호로</option><option value="empty" ${o.name === 'empty' ? 'selected' : ''}>빈 값</option></select></label>
     <label class="sm">환자 ID <select data-o="id"><option value="pseudo" ${o.id === 'pseudo' ? 'selected' : ''}>가명 번호로 (같은 환자 같은 번호)</option><option value="empty" ${o.id === 'empty' ? 'selected' : ''}>빈 값</option></select> 머리글자 <input class="opt" data-o="prefix" value="${esc(o.prefix)}" maxlength="4" style="width:50px"></label>
     <label class="sm">생년월일 <select data-o="birth"><option value="year" ${o.birth === 'year' ? 'selected' : ''}>연도만 (YYYY0101)</option><option value="empty" ${o.birth === 'empty' ? 'selected' : ''}>빈 값</option><option value="keep" ${o.birth === 'keep' ? 'selected' : ''}>그대로</option></select></label>
     <label class="sm">날짜 <select data-o="date"><option value="shift" ${o.date === 'shift' ? 'selected' : ''}>환자별 무작위 이동</option><option value="year" ${o.date === 'year' ? 'selected' : ''}>연도만</option><option value="keep" ${o.date === 'keep' ? 'selected' : ''}>그대로</option></select> ±<input class="opt" type="number" data-o="days" value="${o.days}" min="1" max="365" style="width:60px">일</label>
     <label class="sm">검사 설명 <select data-o="desc"><option value="scrub" ${o.desc === 'scrub' ? 'selected' : ''}>글자 속 식별정보 지우기</option><option value="drop" ${o.desc === 'drop' ? 'selected' : ''}>빈 값</option><option value="keep" ${o.desc === 'keep' ? 'selected' : ''}>그대로</option></select></label>
     <label class="chk"><input type="checkbox" data-o="uid" ${o.uid ? 'checked' : ''}> UID 새로 만들기 (묶음 유지)</label><label class="chk"><input type="checkbox" data-o="inst" ${o.inst ? 'checked' : ''}> 기관 · 의료진 · 접수번호 · 장비 일련번호 지우기</label>
     <label class="chk"><input type="checkbox" data-o="priv" ${o.priv ? 'checked' : ''}> 사설 태그 지우기</label><label class="chk"><input type="checkbox" data-o="overlay" ${o.overlay ? 'checked' : ''}> 오버레이(60xx) 지우기</label></div>
     <h3>화면에 찍힌 글자 (비압축 영상만)</h3><div class="opts"><label class="sm">위쪽 <input class="opt" type="number" data-o="top" value="${o.top}" min="0" max="50" style="width:60px">% 지우기</label><label class="sm">아래쪽 <input class="opt" type="number" data-o="bot" value="${o.bot}" min="0" max="50" style="width:60px">% 지우기</label>${setSelect('dcSet', o.set)}<span class="muted sm">미리 보기에서 끌어 이 파일만 상자를 더할 수 있습니다</span></div></div>
   <div class="imgwrap"><div class="thumbs">${L.slice(0, 500).map((x, i) => `<div class="th ${i === DC.cur ? 'on' : ''}" data-dc="${i}" style="grid-template-columns:1fr"><div><b>${i + 1}. ${esc(x.name.length > 22 ? x.name.slice(0, 20) + '…' : x.name)}</b><small>${esc(x.mod)} · ${esc(mk(x.nameRaw))} · ${esc(x.date)}${x.px ? ` · ${x.px.cols}×${x.px.rows}${x.px.nf > 1 ? '×' + x.px.nf : ''}` : ''}${x.px && x.px.enc ? ' · <span style="color:var(--warn)">압축</span>' : ''}${/YES/i.test(x.burned) ? ' · <span style="color:var(--bad)">화면 글자</span>' : ''}</small></div></div>`).join('')}${L.length > 500 ? `<div class="muted sm">… 외 ${L.length - 500}개</div>` : ''}</div>
    <div><div class="card" style="padding:12px"><div class="hrow"><b>${esc(f.name)}</b><span class="muted sm">${esc(TSN[f.ts] || f.ts)} · ${esc(f.maker)} ${esc(f.model)}</span></div>${o.set && f.px && f.px.ok ? (dcmBoxes(f), f.tm ? `<div class="findings">${f.tm.ok ? `<span style="background:#e3f4ea;border-color:#bfe3cd;color:#14713c">설정: ${esc(f.tm.t.name)} (닮음 ${Math.round(f.tm.score * 100)}%)</span>` : `<span class="hit">세트에서 맞는 설정을 못 찾음 (가장 닮은 ‘${esc(f.tm.t.name)}’ ${Math.round(f.tm.score * 100)}%)</span>`}</div>` : '') : ''}
      ${f.px && f.px.ok ? `<div class="stage" style="margin-top:8px"><canvas id="dcCv"></canvas></div>` : f.px && f.px.enc ? `<div class="note">${I.info}<div>압축 영상(${esc(TSN[f.ts] || f.ts)})이라 미리 보기와 화면 글자 지우기를 할 수 없습니다. 머리글만 정리됩니다. 화면에 글자가 찍혀 있다면 장비에서 <b>비압축</b>으로 내보내거나, 사진 마스킹에서 캡처 이미지를 처리하세요.</div></div>` : ''}
      <div class="tbw" style="margin-top:8px;max-height:40vh"><table class="tb"><thead><tr><th>태그</th><th>항목</th><th>지금</th><th>처리 후</th></tr></thead><tbody id="dcTags"></tbody></table></div></div>
     <div class="card"><div class="opts"><label class="chk"><input type="checkbox" id="dcKeep"> 원래 파일명 유지 (기본: DCM_0001.dcm)</label><label class="chk"><input type="checkbox" id="dcFolder" checked> 환자 · 검사별 폴더로 나누기 (가명 번호/검사일)</label></div>
      <div class="bar2"><input id="dcPurpose" placeholder="사용 목적 (선택)" style="flex:1;min-width:200px">${DC.keyCode ? `<span class="tag t-pseudo" style="padding:6px 10px">${I.lock} 대응표 보관 ${esc(DC.keyCode)}</span>` : `<button class="btn d" id="dcKey" ${DC.pid.size ? '' : 'disabled title="변환 후 쓸 수 있습니다"'}>${I.key}대응표 사이트에 보관</button>`}<button class="btn p" id="dcGo">${I.shield}비식별화 · 결과 ZIP</button></div></div></div></div>`;
  dcmBind(); dcmTags(f); dcmStage(f);
}
function dcmTags(f) {
  const tb = $('#dcTags'); if (!tb) return; const keepPid = new Map(DC.pid), keepUid = new Map(DC.uid), keepSh = new Map(DC.shift);
  let r; try { r = dcmClean(f); } catch (e) { tb.innerHTML = `<tr><td colspan="4">${esc(e.message)}</td></tr>`; return; } finally { DC.pid = keepPid; DC.uid = keepUid; DC.shift = keepSh; }
  const shown = new Set(); const rows = [];
  r.ch.forEach(([t, b, a]) => { if (shown.has(t) && !['삭제'].includes(a)) return; shown.add(t); rows.push(`<tr><td class="mono sm">(${t.slice(0, 4)},${t.slice(4)})</td><td class="sm">${esc(DC_NAMES[t] || '')}</td><td class="sm">${esc(String(b).slice(0, 60))}</td><td class="sm"><b>${esc(String(a).slice(0, 60))}</b></td></tr>`); });
  tb.innerHTML = rows.join('') || '<tr><td colspan="4" class="empty">바뀌는 항목이 없습니다</td></tr>';
}
function dcmStage(f) {
  const cv = $('#dcCv'); if (!cv) return; const src = dcmPreview(f); if (!src) return; cv.width = src.width; cv.height = src.height; const g = cv.getContext('2d');
  const draw = d => { g.drawImage(src, 0, 0); g.fillStyle = 'rgba(26,143,76,.6)'; dcmBoxes(f).forEach(b => g.fillRect(b.x, b.y, b.w, b.h)); if (d) { g.strokeStyle = '#5b3fc4'; g.lineWidth = Math.max(2, src.width / 300); g.strokeRect(d.x, d.y, d.w, d.h); } }; draw();
  let down = null; const pt = e => { const r = cv.getBoundingClientRect(); return {x: Math.round((e.clientX - r.left) * cv.width / r.width), y: Math.round((e.clientY - r.top) * cv.height / r.height)}; };
  cv.onmousedown = e => { down = pt(e); }; cv.onmousemove = e => { if (!down) return; const p = pt(e); draw({x: Math.min(p.x, down.x), y: Math.min(p.y, down.y), w: Math.abs(p.x - down.x), h: Math.abs(p.y - down.y)}); };
  cv.onmouseup = e => { if (!down) return; const p = pt(e); const b = {x: Math.min(p.x, down.x), y: Math.min(p.y, down.y), w: Math.abs(p.x - down.x), h: Math.abs(p.y - down.y)}; down = null; if (b.w > 4 && b.h > 4) { f.boxes.push(b); dcmTags(f); } draw(); };
  cv.ondblclick = () => { f.boxes = []; dcmTags(f); draw(); };
}
function dcmBind() {
  $('#dcMore').onchange = e => dcmAdd(e.target.files);
  $('#dcClr').onclick = () => { if (confirm('불러온 DICOM을 모두 지울까요?')) { DC.files = []; DC.cur = 0; DC.pid = new Map(); DC.uid = new Map(); DC.shift = new Map(); DC.keyCode = ''; dcmDraw(); } };
  $$('[data-dc]').forEach(t => t.onclick = () => { DC.cur = +t.dataset.dc; dcmDraw(); });
  $$('[data-o]').forEach(i => i.onchange = () => { const k = i.dataset.o; DC.o[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Math.max(0, +i.value || 0) : i.value; if (k === 'prefix') DC.o.prefix = (i.value || 'P').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 4) || 'P'; dcmDraw(); });
  $('#dcGo').onclick = () => dcmExport();
  const st = $('#dcSet'); if (st) st.onchange = () => { DC.o.set = +st.value || 0; DC.files.forEach(f => f.tmSet = null); dcmDraw(); };
  const k = $('#dcKey'); if (k) k.onclick = dcmKeySave;
}
async function dcmExport(opt) {
  opt = opt || {}; const A = !!opt.zip; const L = DC.files; if (!L.length) return; const comp = L.filter(f => f.px && f.px.enc && /YES/i.test(f.burned)).length;
  if (!A && comp && !confirm(`화면 글자가 찍혀 있다고 표시된 압축 영상 ${comp}개는 화면 글자를 지울 수 없습니다 (머리글만 정리).\n계속할까요?`)) return;
  DC.pid = new Map(); DC.uid = new Map(); DC.shift = new Map(); DC.keyCode = '';
  const zip = opt.zip || new JSZip(); const hashes = []; const rep = [['결과 파일', '원래 파일 지문(앞 12자)', '가명 번호', '검사 종류', '바뀐 태그 수', '화면 글자', '품질 점검']]; const keep = A ? false : $('#dcKeep').checked, fold = A ? true : $('#dcFolder').checked; let miss = 0;
  try {
    for (let i = 0; i < L.length; i++) { const f = L[i]; if (i % 10 === 0) { busy(true, `비식별화 중… ${i + 1}/${L.length}`, i / L.length); await tick(); }
      const r = dcmClean(f); hashes.push(await sha256(r.out));
      // 품질 점검: 결과를 다시 읽어 원래 이름 · ID가 남았는지
      let flag = '정상'; try { const chk = dcmParse(r.out.buffer.slice(r.out.byteOffset, r.out.byteOffset + r.out.byteLength)); const txt = JSON.stringify(chk.els.filter(e => e.value && e.value.length < 256).map(e => vStr(e.value, f.cs)));
        if ((f.pidRaw && f.pidRaw.length >= 3 && txt.includes(f.pidRaw)) || (f.nameRaw && f.nameRaw.length >= 2 && txt.includes(f.nameRaw))) { flag = '누락 의심 (원래 이름 · ID가 남음)'; miss++; } } catch (e) { flag = '결과 파일 다시 읽기 실패'; miss++; }
      const nm = (keep && !nameRisk(f.name).length ? f.name.replace(/\.dcm$/i, '') : 'DCM_' + String(i + 1).padStart(5, '0')) + '.dcm';
      const dir = fold ? `${r.ps}/${(f.date ? shiftDA(f.date, DC.o.date === 'shift' ? shiftOf(f.pidRaw || f.nameRaw || f.name) : 0) : 'nodate').slice(0, 8)}_${(f.mod || 'OT').replace(/\W/g, '')}/` : '';
      zip.file((A ? opt.out : '결과/') + dir + nm, r.out); rep.push([dir + nm, f.hash.slice(0, 12), r.ps, f.mod, r.ch.length, {masked: '지움', compressed: '압축 · 못 지움', none: '-'}[r.pix], flag]); }
    if (A) zip.file(opt.rep + 'DICOM_검토보고서.csv', '\ufeff' + rep.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')); else {
    zip.file('처리보고서/검토보고서.csv', '﻿' + rep.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'));
    zip.file('처리보고서/안내.txt', `DICOM 비식별화 결과 (${new Date().toLocaleString('ko-KR')})\r\n처리자: ${ME.name || ''}\r\n규칙: DICOM PS3.15 Basic Profile 기반, 날짜 ${DC.o.date === 'shift' ? '환자별 ±' + DC.o.days + '일 이동' : DC.o.date}, UID ${DC.o.uid ? '새로 만듦' : '유지'}, 사설 태그 ${DC.o.priv ? '삭제' : '유지'}\r\n(0012,0062) PatientIdentityRemoved = YES 로 표시했습니다.\r\n원본 파일은 바뀌지 않았습니다.\r\n`);
    busy(true, '압축 중…', 1); const z = await zip.generateAsync({type: 'uint8array', compression: 'STORE'}); download(new Blob([z], {type: 'application/zip'}), `DICOM_비식별_${today()}.zip`); } busy(false);
    logDeid({kind: 'dcm', in_hash: await sha256(new TextEncoder().encode(L.map(x => x.hash).join(''))), out_hash: await sha256(new TextEncoder().encode(hashes.join(''))), n_rows: L.length, n_cols: DC.pid.size, before: 'D', after: miss ? 'C' : 'A', purpose: (opt.purpose || ($('#dcPurpose') || {}).value || '').slice(0, 200),
      summary: {files: L.length, patients: DC.pid.size, date: DC.o.date, uid: DC.o.uid, priv: DC.o.priv, masked: rep.filter(r => r[5] === '지움').length, flags: miss}});
    if (A) return {files: L.length, patients: DC.pid.size, flags: miss};
    toast(miss ? `내려받았습니다 · 품질 점검 ${miss}건 확인 필요` : `내려받았습니다 · 환자 ${DC.pid.size}명 · ${L.length}개`, 5000); dcmDraw();
  } catch (e) { busy(false); if (A) throw e; toast('오류: ' + e.message, 6000); }
}
function dcmKeySave() {
  if (!DC.pid.size || DC.keyCode) return; const n = DC.pid.size; const keep = new Date(); keep.setFullYear(keep.getFullYear() + 3);
  const m = modal(`<h2>${I.key}DICOM 대응표를 사이트에 보관</h2><p class="muted">원래 환자 ID ↔ 가명 번호 <b>${n}쌍</b>을 암호화해 보관합니다. 파일로 내려받을 수 없고 관리책임자가 승인한 사람만 조회할 수 있습니다.</p>
    <label class="fl">자료 이름 <input id="kdT" maxlength="100" placeholder="예: OCT 내보내기 2026-12"></label><label class="fl">보관 기한 <input type="date" id="kdK" value="${keep.toISOString().slice(0, 10)}"></label>
    <div class="bar2"><button class="btn" data-x>취소</button><button class="btn p" id="kdGo">${I.lock}암호화해 보관</button></div>`);
  $('#kdGo', m).onclick = async () => { const t = $('#kdT', m).value.trim(); if (!t) return toast('자료 이름을 넣어 주세요');
    try { const r = await api('deid', {op: 'key_save', title: t, purpose: ($('#dcPurpose').value || '').trim(), keep_until: $('#kdK', m).value, cols: [{name: 'DICOM 환자 ID', type: 'chart', n}], entries: [...DC.pid].map(([o, p]) => ['DICOM 환자 ID', p, o])}); DC.keyCode = r.code; m.close(); toast('보관 번호 ' + r.code); dcmDraw(); } catch (e) { toast(e.message, 5000); } };
}

/* 사진 마스킹: 사진 고르기 → 글자 읽기(OCR)로 이름 · 병록번호 찾기 → 가림 상자 확인 · 수정 → 마스킹 → 재검사 → ZIP
   모든 처리는 브라우저 안. 글자 인식 데이터도 이 사이트의 vendor/tess 에서 불러옴 */
'use strict';
const IM = {items: [], cur: -1, worker: null, mode: 'black', keepName: false, lists: '', drawing: null, ready: false, face: 'off', pdfOcr: false, pdfs: {}};
window.IM = IM;
const pad = (b, p, W, H) => { const dx = Math.max(6, b.h * .45, b.w * p * .5), dy = Math.max(4, b.h * .3); const x = Math.max(0, b.x - dx), y = Math.max(0, b.y - dy); return {x, y, w: Math.min(W - x, b.w + 2 * dx), h: Math.min(H - y, b.h + 2 * dy)}; };

/* 글자 인식 작업자 묶음: 코어 수에 맞춰 최대 4개를 동시에 */
const POOL = {ws: [], free: [], q: [], init: null};
async function poolInit() {
  const want = nWorkers(); if (POOL.ws.length >= want) return;
  if (POOL.init) return POOL.init;
  POOL.init = (async () => {
    if (!POOL.ws.length) busy(true, '글자 인식 준비 중… (처음 한 번 약 7MB)');
    await new Promise((ok, no) => { if (window.Tesseract) return ok(); const s = document.createElement('script'); s.src = 'vendor/tess/tesseract.min.js'; s.onload = ok; s.onerror = () => no(new Error('글자 인식 모듈을 불러오지 못했습니다')); document.head.appendChild(s); });
    const base = new URL('vendor/tess/', location.href).href;
    const mk = async () => { const w = await Tesseract.createWorker('kor+eng', 1, {workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', gzip: false, workerBlobURL: false, cacheMethod: 'none'}); await w.setParameters({preserve_interword_spaces: '1'}); return w; };
    const first = !POOL.ws.length; const need = want - POOL.ws.length;
    // 첫 작업자는 바로, 나머지는 함께 만들어 둠
    const made = await Promise.all(Array.from({length: need}, mk)); made.forEach(w => { POOL.ws.push(w); const nx = POOL.q.shift(); if (nx) nx(w); else POOL.free.push(w); });
    if (first) busy(false);
  })(); try { await POOL.init; } finally { POOL.init = null; }
}
async function withWorker(fn) { await poolInit(); let w = POOL.free.pop(); if (!w) w = await new Promise(r => POOL.q.push(r)); try { return await fn(w); } finally { const nx = POOL.q.shift(); if (nx) nx(w); else POOL.free.push(w); } }
async function ocrWorker() { await poolInit(); return POOL.ws[0]; }
async function runPool(list, n, fn) { let i = 0; const go = async () => { while (i < list.length) { const k = i++; await fn(list[k], k); } }; await Promise.all(Array.from({length: Math.min(n, list.length)}, go)); }
function listTerms() { return IM.lists.split(/[\n,;\t]+/).map(s => s.trim()).filter(s => s.length >= 2); }
function hasExif(buf) { const u = new Uint8Array(buf, 0, Math.min(buf.byteLength, 65536)); if (u[0] !== 0xFF || u[1] !== 0xD8) return /exif/i.test(new TextDecoder('latin1').decode(u.slice(0, 4096))) ; for (let i = 2; i < u.length - 10;) { if (u[i] !== 0xFF) break; const m = u[i + 1], L = (u[i + 2] << 8) | u[i + 3]; if (m === 0xE1 && u[i + 4] === 0x45 && u[i + 5] === 0x78 && u[i + 6] === 0x69 && u[i + 7] === 0x66) return true; if (m === 0xDA) break; i += 2 + L; } return false; }
function nameRisk(n) { const b = n.replace(/\.[^.]+$/, ''); const r = []; if (/\d{6,10}/.test(b)) r.push('6–10자리 번호'); if (/[가-힣]{2,4}/.test(b) && [...b.matchAll(/[가-힣]{2,4}/g)].some(m => isKName(m[0]))) r.push('한글 이름으로 보이는 글자'); if (RX.rrn.test(b)) r.push('주민번호'); listTerms().forEach(t => { if (b.includes(t)) r.push('목록 일치'); }); return [...new Set(r)]; }

async function imgAdd(files) {
  const fs = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|bmp|webp|gif|tiff?|pdf)$/i.test(f.name) || f.type === 'application/pdf'); if (!fs.length) return toast('사진 · PDF 파일을 골라 주세요');
  busy(true, '사진 읽는 중…', 0); const before = IM.items.length;
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i]; busy(true, `사진 읽는 중… ${i + 1}/${fs.length}`, i / fs.length);
    try {
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { await pdfAdd(f, i, fs.length); continue; }
      const buf = await f.arrayBuffer(); const bmp = await createImageBitmap(new Blob([buf], {type: f.type || 'image/jpeg'}), {imageOrientation: 'from-image'});
      IM.items.push({kind: 'img', name: f.name, type: f.type, size: f.size, hash: await sha256(buf), bmp, w: bmp.width, h: bmp.height, exif: hasExif(buf), nameRisk: nameRisk(f.name), boxes: [], finds: [], ocr: false, residual: null, thumb: thumbOf(bmp)});
    } catch (e) { toast(f.name + ': 열 수 없는 형식'); }
  }
  const added = IM.items.slice(before); let sr = null; if (IM.set) { busy(true, '마스킹 세트에서 닮은 설정 고르는 중…'); try { sr = await setApply(added, IM.set); api('deid', {op: 'tset_used', id: IM.set}).catch(() => {}); } catch (e) {} }
  busy(false); if (IM.cur < 0) IM.cur = 0; imgDraw();
  if (sr) toast(`마스킹 세트 적용: ${sr.ok}장${sr.unsure ? ` · 애매한 ${sr.unsure}장은 직접 고르세요` : ''}`, 5000);
}
/* PDF: 쪽마다 그림으로 그리고(약 2000px), 글자 층이 있으면 글자 위치를 그대로 씀 */
async function pdfLib() {
  if (window.pdfjsLib) return pdfjsLib;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf/pdf.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF 모듈을 불러오지 못했습니다')); document.head.appendChild(s); });
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf/pdf.worker.min.js', location.href).href; return pdfjsLib;
}
async function pdfAdd(f, fi, fn) {
  const lib = await pdfLib(); const buf = await f.arrayBuffer(); const hash = await sha256(buf);
  const doc = await lib.getDocument({data: new Uint8Array(buf), cMapUrl: new URL('vendor/pdf/cmaps/', location.href).href, cMapPacked: true, standardFontDataUrl: new URL('vendor/pdf/standard_fonts/', location.href).href, isEvalSupported: false, disableAutoFetch: true}).promise;
  let meta = {}; try { meta = (await doc.getMetadata()).info || {}; } catch (e) {}
  const gid = 'pdf' + Object.keys(IM.pdfs).length; const metaRisk = ['Author', 'Title', 'Subject', 'Keywords', 'Creator'].filter(k => meta[k] && String(meta[k]).trim());
  IM.pdfs[gid] = {name: f.name, pages: doc.numPages, hash, metaRisk};
  if (doc.numPages > 300) toast('300쪽까지만 불러옵니다');
  for (let p = 1; p <= Math.min(300, doc.numPages); p++) {
    busy(true, `PDF 읽는 중… ${f.name} ${p}/${doc.numPages}쪽`, (fi + p / doc.numPages) / fn);
    const pg = await doc.getPage(p); const v1 = pg.getViewport({scale: 1}); const sc = Math.min(3, 2000 / Math.max(v1.width, v1.height)); const vp = pg.getViewport({scale: sc});
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pg.render({canvasContext: g, viewport: vp}).promise;
    const tc = await pg.getTextContent(); const lines = pdfLines(tc, vp, lib);
    const bmp = await createImageBitmap(c);
    IM.items.push({kind: 'pdf', gid, page: p, pw: v1.width, ph: v1.height, name: `${f.name} · ${p}쪽`, type: 'application/pdf', size: 0, hash: p === 1 ? hash : '', bmp, w: bmp.width, h: bmp.height, exif: false, nameRisk: p === 1 ? nameRisk(f.name) : [], metaRisk: p === 1 ? metaRisk : [], textLines: lines, hasText: lines.reduce((a, l) => a + l.words.length, 0) >= 3, boxes: [], finds: [], ocr: false, residual: null, thumb: thumbOf(bmp)});
    pg.cleanup();
  }
  await doc.destroy();
}
function pdfLines(tc, vp, lib) {
  const W = [];
  for (const it of tc.items) { if (!it.str || !it.str.trim()) continue;
    const t = lib.Util.transform(vp.transform, it.transform); const fh = Math.hypot(t[2], t[3]) || 10; const x0 = t[4], y0 = t[5] - fh; const tw = (it.width || 0) * vp.scale || fh * it.str.length * .55;
    // 글자 수 비율로 낱말 위치 나누기
    const L = it.str.length; let pos = 0;
    for (const part of it.str.split(/(\s+)/)) { if (part.trim()) W.push({t: part, c: 99, b: {x: x0 + tw * pos / L, y: y0, w: Math.max(2, tw * part.length / L), h: fh * 1.15}}); pos += part.length; } }
  W.sort((a, b) => a.b.y - b.b.y || a.b.x - b.b.x); const lines = [];
  for (const w of W) { const l = lines.find(l => Math.abs(l.y - w.b.y) < w.b.h * .5); if (l) l.words.push(w); else lines.push({y: w.b.y, words: [w]}); }
  lines.forEach(l => l.words.sort((a, b) => a.b.x - b.b.x)); return lines;
}
/* 얼굴: 작은 얼굴 탐지 모델(약 270KB) — 안과 사진은 눈 부위를 남기는 선택지 */
async function faceLib() {
  if (IM.faceReady) return faceapi;
  busy(true, '얼굴 탐지 준비 중…');
  if (!window.faceapi) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/face/face-api.js'; s.onload = ok; s.onerror = () => no(new Error('얼굴 탐지 모듈을 불러오지 못했습니다')); document.head.appendChild(s); });
  const base = new URL('vendor/face/', location.href).href;
  await faceapi.nets.tinyFaceDetector.loadFromUri(base); await faceapi.nets.faceLandmark68TinyNet.loadFromUri(base);
  IM.faceReady = true; busy(false); return faceapi;
}
async function faceBoxes(it) {
  const fa = await faceLib(); const s = Math.min(1, 1280 / Math.max(it.w, it.h)); const c = document.createElement('canvas'); c.width = Math.round(it.w * s); c.height = Math.round(it.h * s); c.getContext('2d').drawImage(it.bmp, 0, 0, c.width, c.height);
  const R = await fa.detectAllFaces(c, new fa.TinyFaceDetectorOptions({inputSize: 512, scoreThreshold: .45})).withFaceLandmarks(true);
  const out = [];
  for (const r of R) { const b = r.detection.box; const fx = b.x / s, fy = b.y / s, fw = b.width / s, fh = b.height / s;
    const ex = fw * .12, top = Math.max(0, fy - fh * .25), L = Math.max(0, fx - ex), Wd = Math.min(it.w - L, fw + 2 * ex), bot = Math.min(it.h, fy + fh * 1.08);
    if (IM.face === 'keepEyes') { const P = r.landmarks.positions.map(p => ({x: p.x / s, y: p.y / s})); const eye = P.slice(36, 48); const brow = P.slice(17, 27);
      const eTop = Math.min(...brow.map(p => p.y)) - fh * .04, eBot = Math.max(...eye.map(p => p.y)) + fh * .1;
      if (eTop > top) out.push({x: L, y: top, w: Wd, h: eTop - top, why: '얼굴 (눈 위)'}); if (bot > eBot) out.push({x: L, y: eBot, w: Wd, h: bot - eBot, why: '얼굴 (눈 아래)'}); }
    else out.push({x: L, y: top, w: Wd, h: bot - top, why: '얼굴'}); }
  return out;
}
function thumbOf(bmp) { const c = document.createElement('canvas'); const s = 128 / Math.max(bmp.width, bmp.height); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .7); }

/* OCR: 속도 설정에 따라 해상도 · 영역(가장자리만) · 반전 읽기를 정하고, 좌표는 원래 크기로 되돌림 */
async function ocrImage(src, W, H, o) {
  o = o || {}; const S = SPD(); const max = o.max || S.ocrMax; const band = o.band != null ? o.band : S.band; const inv = o.invert != null ? o.invert : S.invert;
  const R = band ? [[0, 0, W, Math.round(H * .22)], [0, Math.round(H * .8), W, H - Math.round(H * .8)]] : [[0, 0, W, H]];
  const k = Math.min(1, max / Math.max(W, band ? 0 : H)) * (Math.max(W, H) < 900 ? 2 : 1);
  const jobs = []; for (const r of R) for (const iv of inv ? [false, true] : [false]) jobs.push([r, iv]);
  const out = await Promise.all(jobs.map(([[rx, ry, rw, rh], iv]) => withWorker(async w => {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(rw * k)); c.height = Math.max(1, Math.round(rh * k)); const g = c.getContext('2d');
    if (iv) g.filter = 'grayscale(1) invert(1) contrast(1.5)'; g.drawImage(src, rx, ry, rw, rh, 0, 0, c.width, c.height);
    const {data} = await w.recognize(c, {}, {blocks: true, text: false}); const L = [];
    (data.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => L.push({words: (l.words || []).filter(x => x.text.trim()).map(x => ({t: x.text.trim(), c: x.confidence, b: {x: rx + x.bbox.x0 / k, y: ry + x.bbox.y0 / k, w: (x.bbox.x1 - x.bbox.x0) / k, h: (x.bbox.y1 - x.bbox.y0) / k}}))}))));
    return L; })));
  return out.flat();
}
/* 한 줄의 단어를 이어 붙인 문자열에서 라벨 뒤 값을 찾고, 글자 위치를 다시 단어로 되돌림
   (한글은 '이 름 : 김 서연'처럼 글자 단위로 쪼개 읽히는 일이 많음) */
const H1 = '[가-힣]', SP = '\\s?';
const hj = w => w.split('').join(SP);
const KLAB = ['이름', '성명', '환자명', '환자', '성함', '수진자', '보호자'].map(hj).join('|');
const RX_KV = new RegExp(`(?:${KLAB})\\s?[:：]?\\s?(${H1}(?:${SP}${H1}){1,3})`, 'dg');
const RX_EV = /(?:name|patient|pt\.?\s?name)\s?[:：]?\s?([A-Za-z][A-Za-z,.'-]*(?:\s[A-Za-z][A-Za-z,.'-]*){0,2})/dgi;
const NLAB = ['등록번호', '병록번호', '환자번호', '차트번호', '생년월일', '주민번호', '연락처', '전화'].map(hj).join('|');
const RX_NV = new RegExp(`(?:${NLAB}|ID|MRN|PID|Pt\\.?\\s?No|Chart|DOB|D0B|Birth|No)\\s?[:：#.]?\\s?([A-Za-z]?\\d[\\d\\-./]{3,})`, 'dgi');
function findIds(lines) {
  const terms = listTerms(); const hits = [];
  const add = (w, why) => { if (!hits.some(h => h.w === w)) hits.push({w, why}); };
  for (const L of lines) {
    const W = L.words; let txt = ''; const map = [];
    W.forEach((x, i) => { for (const ch of x.t) { txt += ch; map.push(i); } txt += ' '; map.push(-1); });
    const span = (a, b, why) => { for (let k = a; k < b; k++) if (map[k] >= 0) add(W[map[k]], why); };
    for (const [re, why] of [[RX_KV, '이름 라벨 뒤 값'], [RX_EV, 'Name 뒤 값'], [RX_NV, '번호 · 생년월일 라벨 뒤 값']]) { re.lastIndex = 0; let m; while ((m = re.exec(txt))) { span(m.indices[1][0], m.indices[1][1], why); if (m.index === re.lastIndex) re.lastIndex++; } }
    // 목록 (공백 무시)
    if (terms.length) { let cmp = '', cm = []; for (let k = 0; k < txt.length; k++) if (txt[k] !== ' ') { cmp += txt[k]; cm.push(map[k]); }
      terms.forEach(t => { const q = t.replace(/\s/g, ''); let i = cmp.indexOf(q); while (i >= 0) { for (let k = i; k < i + q.length; k++) add(W[cm[k]], '목록 일치'); i = cmp.indexOf(q, i + 1); } }); }
    W.forEach(x => {
      const t = x.t.replace(/[,;)(\[\]]/g, '');
      if (RX.rrn.test(t)) add(x, '주민번호'); else if (RX.phone.test(t)) add(x, '전화번호'); else if (RX.email.test(t)) add(x, '이메일');
      else if (/^[A-Za-z]?\d{6,10}$/.test(t)) add(x, '번호 (6–10자리)');
      else if (/^[A-Za-z0-9]{1,5}[:：#]\d[\d\-./]{5,}$/.test(t)) add(x, '라벨:번호');
    });
  }
  return hits;
}
async function imgScan(all) {
  const list = all ? IM.items : [IM.items[IM.cur]]; if (!list.length || !list[0]) return;
  const S = SPD(); const t0 = performance.now(); let done = 0; const nImg = list.filter(it => !it.hasText || IM.pdfOcr || S.pdfOcr).length;
  busy(true, `${S.t} 모드로 읽는 중… 0/${list.length}`, 0);
  try {
    if (nImg) await poolInit();
    await runPool(list, nImg ? nWorkers() : 1, async it => {
      const skip = SPEED === 'fast' && (it.tpls || []).length && it.kind !== 'pdf'; // 빠름: 마스킹 설정이 맞은 사진은 글자 인식 생략
      let lines = it.hasText ? it.textLines.slice() : []; if (!skip && (!it.hasText || IM.pdfOcr || S.pdfOcr)) lines = lines.concat(await ocrImage(it.bmp, it.w, it.h, it.kind === 'pdf' ? {band: false} : {}));
      const hits = findIds(lines);
      it.boxes = it.boxes.filter(b => b.src !== 'auto' && b.src !== 'face');
      if (IM.face !== 'off') { try { const F = await faceBoxes(it); F.forEach(f => it.boxes.push(Object.assign(f, {src: 'face', on: true}))); it.faces = F.length; } catch (e) { toast('얼굴 탐지 오류: ' + e.message, 5000); } }
      const nb = []; hits.map(h => Object.assign(pad(h.w.b, .18, it.w, it.h), {src: 'auto', why: h.why, on: true})).sort((a, b) => a.y - b.y || a.x - b.x).forEach(b => {
        const p = nb.find(q => Math.abs((q.y + q.h / 2) - (b.y + b.h / 2)) < Math.min(q.h, b.h) * .5 && b.x <= q.x + q.w + Math.min(q.h, b.h) * .6 && b.x + b.w >= q.x);
        if (p) { const x = Math.min(p.x, b.x), y = Math.min(p.y, b.y); p.w = Math.max(p.x + p.w, b.x + b.w) - x; p.h = Math.max(p.y + p.h, b.y + b.h) - y; p.x = x; p.y = y; if (!p.why.includes(b.why)) p.why += ' · ' + b.why; } else nb.push(b); });
      it.boxes.push(...nb);
      it.finds = hits.map(h => ({why: h.why, n: h.w.t.length})).concat(it.boxes.filter(b => b.src === 'face').map(b => ({why: b.why, n: 0}))); it.reviewed = false; it.words = lines.reduce((a, l) => a + l.words.length, 0); it.ocr = true; it.residual = null; it.speed = SPEED; it.skipped = !!skip;
      done++; busy(true, `${S.t} 모드로 읽는 중… ${done}/${list.length} (동시 ${nImg ? nWorkers() : 1}개)`, done / list.length);
    });
    if (nImg) calib('img', (performance.now() - t0) / 1000 * nWorkers() / nImg * (S.verify === 'none' ? 1 : 1.5));
  } catch (e) { toast('글자 인식 오류: ' + e.message, 6000); }
  busy(false); imgDraw();
}
/* 마스킹한 그림 만들기 */
function render(it, scale) {
  const s = scale || 1; const c = document.createElement('canvas'); c.width = Math.round(it.w * s); c.height = Math.round(it.h * s); const g = c.getContext('2d');
  g.drawImage(it.bmp, 0, 0, c.width, c.height);
  it.boxes.filter(b => b.on).forEach(b => { const x = b.x * s, y = b.y * s, w = b.w * s, h = b.h * s;
    if (IM.mode === 'pixel') { const n = Math.max(1, Math.round(Math.max(w, h) / 6)); const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(w / n)); t.height = Math.max(1, Math.round(h / n)); const tg = t.getContext('2d'); tg.drawImage(c, x, y, w, h, 0, 0, t.width, t.height); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, t.width, t.height, x, y, w, h); g.imageSmoothingEnabled = true; }
    else { g.fillStyle = IM.mode === 'white' ? '#fff' : '#000'; g.fillRect(x, y, w, h); } });
  return c;
}
async function imgVerify(list) {
  const S = SPD(); let res = 0, done = 0;
  if (S.verify === 'none') { list.forEach(it => { it.residual = null; it.resBoxes = []; }); return 0; }
  const o = S.verify === 'band' ? {band: true, max: 1200, invert: false} : S.verify === 'quick' ? {band: false, max: 1400, invert: false} : {};
  busy(true, `마스킹 결과 다시 읽는 중… 0/${list.length}`, 0);
  await runPool(list, nWorkers(), async it => { const c = render(it); const lines = await ocrImage(c, it.w, it.h, it.kind === 'pdf' ? Object.assign({}, o, {band: false}) : o); const hits = findIds(lines);
    it.residual = hits.length; it.resBoxes = hits.map(h => pad(h.w.b, .18, it.w, it.h)); res += hits.length; done++; busy(true, `마스킹 결과 다시 읽는 중… ${done}/${list.length}`, done / list.length); });
  return res;
}
async function imgExport(opt) {
  opt = opt || {}; const A = !!opt.zip; const RD = A ? opt.out : '결과/'; const L = IM.items; if (!L.length) return;
  if (!A && L.some(it => !it.ocr) && !confirm('글자 점검을 하지 않은 사진 · 쪽이 있습니다. 직접 그린 상자와 설정만 적용해 내보낼까요?')) return;
  const unrev = L.filter(x => !x.reviewed).length; if (!A && unrev && !confirm(`검토 완료를 누르지 않은 사진 · 쪽이 ${unrev}개 있습니다. 그래도 진행할까요?`)) return;
  try {
    const res = await imgVerify(L);
    if (!A && res && !confirm(`재검사에서 식별정보로 보이는 글자 ${res}곳이 남아 있습니다 (빨간 점선).\n그래도 내려받을까요? [취소]를 누르면 돌아가 확인할 수 있습니다.`)) { busy(false); IM.cur = L.findIndex(x => x.residual); imgDraw(); return; }
    const zip = opt.zip || new JSZip(); const hashes = []; const rep = [['구분', '결과 파일', '원래 파일 지문(앞 12자)', '쪽', '처리 속도', '가림(자동 글자)', '가림(얼굴)', '가림(설정)', '가림(직접)', '가린 면적 %', '재검사 잔여', '검토 완료', '품질 점검']];
    const qa = it => { const A = it.boxes.filter(b => b.on).reduce((a, b) => a + b.w * b.h, 0) / (it.w * it.h) * 100; const n = k => it.boxes.filter(b => b.on && b.src === k).length;
      const flag = it.residual ? '누락 의심 (재검사 잔여)' : A > 40 ? '과잉 의심 (면적 40% 이상)' : !it.boxes.some(b => b.on) && (it.finds.length || (it.metaRisk || []).length) ? '누락 의심 (찾았는데 가리지 않음)' : '정상';
      return [n('auto'), n('face'), n('tpl'), n('manual'), A.toFixed(1), it.residual == null ? '-' : it.residual, it.reviewed ? '예' : '아니오', flag]; };
    let k = 0, d = 0; const PL = window.PDFLib ? PDFLib : null;
    const imgs = L.filter(x => x.kind !== 'pdf');
    for (const it of imgs) { busy(true, `저장 중… ${++k}/${L.length}`, k / L.length);
      const png = /png|bmp|gif/i.test(it.type); const blob = await new Promise(r => render(it).toBlob(r, png ? 'image/png' : 'image/jpeg', .92));
      const buf = await blob.arrayBuffer(); hashes.push(await sha256(buf));
      const nm = (IM.keepName && !it.nameRisk.length ? it.name.replace(/\.[^.]+$/, '') : 'IMG_' + String(imgs.indexOf(it) + 1).padStart(4, '0')) + (png ? '.png' : '.jpg');
      zip.file(RD + nm, buf); rep.push(['사진', nm, it.hash.slice(0, 12), '', SPEEDS[it.speed || SPEED].t, ...qa(it)]); }
    const gids = [...new Set(L.filter(x => x.kind === 'pdf').map(x => x.gid))];
    if (gids.length) { if (!window.PDFLib) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf-lib.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF 만들기 모듈을 불러오지 못했습니다')); document.head.appendChild(s); });
      for (const gid of gids) { const G = IM.pdfs[gid]; const pages = L.filter(x => x.gid === gid); const out = await PDFLib.PDFDocument.create();
        out.setTitle(''); out.setAuthor(''); out.setSubject(''); out.setKeywords([]); out.setProducer('익명화 도구'); out.setCreator('');
        for (const it of pages) { busy(true, `PDF 다시 만드는 중… ${++k}/${L.length}`, k / L.length);
          const jb = await new Promise(r => render(it).toBlob(r, 'image/jpeg', .9)); const jp = await out.embedJpg(await jb.arrayBuffer());
          const pg = out.addPage([it.pw, it.ph]); pg.drawImage(jp, {x: 0, y: 0, width: it.pw, height: it.ph}); rep.push(['PDF', '', G.hash.slice(0, 12), it.page, SPEEDS[it.speed || SPEED].t, ...qa(it)]); }
        const bytes = await out.save(); hashes.push(await sha256(bytes)); d++;
        const nm = (IM.keepName && !nameRisk(G.name).length ? G.name.replace(/\.pdf$/i, '') : 'DOC_' + String(d).padStart(4, '0')) + '.pdf';
        zip.file(RD + nm, bytes); rep.filter(r => r[0] === 'PDF' && !r[1]).forEach(r => r[1] = nm); } }
    const csv = '﻿' + rep.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    if (A) { zip.file(opt.rep + '사진_PDF_검토보고서.csv', csv); } else { zip.file('처리보고서/검토보고서.csv', csv);
    zip.file('처리보고서/안내.txt', `익명화 도구 처리 결과 (${new Date().toLocaleString('ko-KR')})\r\n처리자: ${ME.name || ''}\r\n\r\n결과/ : 가린 사진 · 다시 만든 PDF (촬영정보 · 문서 정보 · 글자 층 제거)\r\n처리보고서/ : 파일별 가림 내역 · 재검사 · 검토 여부 · 품질 점검(누락 · 과잉 의심)\r\n\r\n원본 파일은 바뀌지 않았습니다. 원본과 결과를 섞어 보관하지 마세요.\r\n`);
    busy(true, '압축 중…', 1); const z = await zip.generateAsync({type: 'uint8array', compression: 'STORE'});
    download(new Blob([z], {type: 'application/zip'}), `마스킹_${today()}.zip`); } busy(false);
    const n = k2 => L.reduce((a, x) => a + x.boxes.filter(b => b.on && b.src === k2).length, 0); const auto = n('auto'), man = n('manual'), tplN = n('tpl'), faceN = n('face');
    const tids = [...new Set(L.flatMap(x => x.boxes.filter(b => b.on && b.tplId).map(b => b.tplId)))]; if (tids.length) api('deid', {op: 'tpl_used', ids: tids}).catch(() => {});
    const before = L.some(x => x.finds.length || x.exif || x.nameRisk.length || (x.metaRisk || []).length) ? 'D' : 'A';
    const flags = rep.slice(1).filter(r => r[r.length - 1] !== '정상').length;
    logDeid({kind: 'img', in_hash: await sha256(new TextEncoder().encode(L.map(x => x.hash).join(''))), out_hash: await sha256(new TextEncoder().encode(hashes.join(''))), n_rows: L.length, n_cols: gids.length, before, after: res ? 'C' : flags ? 'B' : 'A', purpose: (opt.purpose || ($('#imPurpose') || {}).value || '').slice(0, 200),
      summary: {speed: SPEED, boxes: auto + man + tplN + faceN, auto, manual: man, tpl: tplN, face: faceN, residual: res, pdf: gids.length, flags, exif: L.filter(x => x.exif).length, renamed: IM.keepName ? 0 : L.length, mode: IM.mode}});
    if (A) { imgDraw(); return {files: L.length, residual: res, flags, unrev}; }
    toast(res ? `내려받았습니다 (재검사 잔여 ${res}곳)` : `내려받았습니다 · 재검사 잔여 0${flags ? ` · 품질 점검 ${flags}건 확인 필요` : ''}`, 5000);
  } catch (e) { busy(false); if (A) throw e; toast('오류: ' + e.message, 6000); }
  imgDraw();
}

/* ---------- 화면 ---------- */
async function imgInit() { if (!IM.ready) { IM.ready = true; imgDraw(); await tplLoad(); if (!IM.items.length) imgDraw(); } }
function imgDraw() {
  const box = $('#tab-img'); const L = IM.items;
  if (!L.length) {
    box.innerHTML = `<div class="card"><div class="hrow" style="margin-bottom:10px">${setSelect('imSet0', IM.set, '마스킹 세트 불러오기')}<span class="muted sm">세트를 고르고 올리면 사진 · 쪽마다 화면 구성이 가장 닮은 설정으로 가립니다 — <a href="#" id="imGoTpl">세트 만들기</a></span></div><label class="drop multi" id="imDrop"><div class="ic">${IB('upimg')}</div><b>사진 · PDF를 끌어 놓거나 눌러서 고르세요 (여러 개)</b><span class="muted">안저 · OCT · 시야 · 외안부 사진, 검사지 캡처, 검사 결과지 · 의무기록 PDF — jpg · png · bmp · webp · pdf</span><input type="file" id="imFile" accept="image/*,.pdf,application/pdf" multiple hidden></label>
      <div class="note" style="margin-top:12px">사진 · PDF 속 <b>이름 · 병록번호 · 주민번호 · 생년월일 · 연락처</b>를 글자 인식(OCR)이나 PDF 글자 층으로 찾아 자동으로 가리고, 선택하면 <b>얼굴</b>도 가립니다. PDF는 쪽마다 그림으로 다시 만들어 숨은 글자 · 문서 정보까지 지웁니다. 장비 화면 캡처처럼 위치가 같으면 한 장에서 상자를 그려 <b>모든 사진에 같은 위치</b>로 적용할 수 있습니다.</div></div>`;
    const inp = $('#imFile'), dr = $('#imDrop'); inp.onchange = () => imgAdd(inp.files); $('#imSet0').onchange = e => { IM.set = +e.target.value || 0; }; $('#imGoTpl').onclick = e => { e.preventDefault(); showTab('tpl'); };
    dr.ondragover = e => { e.preventDefault(); dr.classList.add('over'); }; dr.ondragleave = () => dr.classList.remove('over'); dr.ondrop = e => { e.preventDefault(); dr.classList.remove('over'); imgAdd(e.dataTransfer.files); };
    return;
  }
  const it = L[IM.cur] || L[0]; const scanned = L.filter(x => x.ocr).length; const totalOn = L.reduce((a, x) => a + x.boxes.filter(b => b.on).length, 0);
  const risk = L.filter(x => x.finds.length).length, exif = L.filter(x => x.exif).length, nr = L.filter(x => x.nameRisk.length).length;
  const xlHas = window.XL && XL.rows && XL.cols.some(c => ['name', 'chart'].includes(c.type));
  box.innerHTML = `<div class="steps"><div class="${scanned ? 'done' : 'on'}"><span>1</span>사진 고르기 · 점검</div><div class="${scanned ? 'on' : ''}"><span>2</span>가림 상자 확인</div><div class="${L.some(x => x.residual === 0) ? 'on' : ''}"><span>3</span>마스킹 · 재검사 · 내려받기</div></div>
   <div class="card"><div class="hrow"><h2>식별정보 점검 — ${L.length}장${Object.keys(IM.pdfs).length ? ` <span class="muted sm">(PDF ${Object.keys(IM.pdfs).length}개 포함)</span>` : ''}</h2><div class="hrow" style="gap:6px"><label class="btn s">＋ 더하기<input type="file" id="imMore" accept="image/*,.pdf,application/pdf" multiple hidden></label><button class="btn s" id="imClear">모두 지우기</button><button class="btn p" id="imScanAll" title="${esc(SPD().d)}">${I.search}모두 점검 · ${SPD().t} (${L.length - scanned}장 · ${estimate({img: L.filter(x => x.kind !== 'pdf' && !x.ocr).length, pdfText: L.filter(x => x.kind === 'pdf' && x.hasText && !x.ocr).length, pdfScan: L.filter(x => x.kind === 'pdf' && !x.hasText && !x.ocr).length})})</button></div></div>
    <div class="metrics" style="margin-top:8px"><div><small>글자 점검</small><b>${scanned}/${L.length}</b></div><div><small>식별정보 발견 사진</small><b>${risk}</b><small>장 · ${L.reduce((a, x) => a + x.finds.length, 0)}곳</small></div><div><small>촬영정보(EXIF) 있음</small><b>${exif}</b><small>장 → 저장 때 지움</small></div><div><small>파일명 · 문서 정보 위험</small><b>${nr + L.filter(x => (x.metaRisk || []).length).length}</b><small>→ 일련번호 · 정보 삭제</small></div></div>
    <div class="opts" style="margin-top:8px"><label class="sm">얼굴 <select id="imFace"><option value="off" ${IM.face === 'off' ? 'selected' : ''}>찾지 않음</option><option value="all" ${IM.face === 'all' ? 'selected' : ''}>얼굴 전체 가리기</option><option value="keepEyes" ${IM.face === 'keepEyes' ? 'selected' : ''}>눈 부위는 남기고 가리기 (외안부 · 안검 사진)</option></select></label>
     ${Object.keys(IM.pdfs).length ? `<label class="chk"><input type="checkbox" id="imPdfOcr" ${IM.pdfOcr ? 'checked' : ''}> PDF도 글자 인식(OCR) 함께 — 스캔 · 그림 속 글자까지</label>` : ''}<span class="muted sm">검토 진행 ${L.filter(x => x.reviewed).length}/${L.length}</span></div>
    <details style="margin-top:10px"><summary class="sm"><b>찾을 이름 · 번호 목록</b> (선택) — 알고 있는 환자 이름 · 병록번호를 넣으면 더 정확합니다${listTerms().length ? ` · ${listTerms().length}개` : ''}</summary>
     <textarea class="list" id="imList" placeholder="한 줄에 하나 또는 쉼표로 (예: 홍길동, 12345678) — 이 목록도 브라우저 밖으로 나가지 않습니다">${esc(IM.lists)}</textarea>${xlHas ? '<button class="btn s" id="imFromXl">${I.sheet}엑셀 탭 파일의 이름 · 병록번호 가져오기</button>' : ''}</details></div>
   <div class="imgwrap"><div class="thumbs">${L.map((x, i) => `<div class="th ${i === IM.cur ? 'on' : ''}" data-i="${i}"><img src="${x.thumb}" alt=""><div><b>${i + 1}. ${esc(x.name.length > 18 ? x.name.slice(0, 16) + '…' : x.name)}</b><small>${x.reviewed ? '<b style="color:var(--ok)">✓ 검토</b> · ' : ''}${x.tm ? (x.tm.ok ? '<span style="color:var(--ok)">세트✓</span> · ' : '<span style="color:var(--warn)">세트?</span> · ') : ''}${x.kind === 'pdf' ? (x.hasText ? 'PDF 글자층 · ' : 'PDF 스캔 · ') : ''}${x.w}×${x.h} · ${x.ocr ? (x.finds.length ? `<span style="color:var(--bad)">발견 ${x.finds.length}</span>` : '발견 없음') : '점검 전'} · 상자 ${x.boxes.filter(b => b.on).length}${x.residual != null ? ` · 잔여 <b style="color:${x.residual ? 'var(--bad)' : 'var(--ok)'}">${x.residual}</b>` : ''}</small></div></div>`).join('')}</div>
    <div><div class="card" style="padding:12px">
      <div class="tools"><b class="sm">${IM.cur + 1}/${L.length}</b><button class="btn s" id="imPrev">◀</button><button class="btn s" id="imNext">▶</button>
       <button class="btn s" id="imScan1">${I.search}이 사진 점검</button><button class="btn s" id="imTop">위 띠</button><button class="btn s" id="imBot">아래 띠</button><button class="btn s" id="imSame">${I.copy}이 상자들을 같은 크기 사진 모두에</button><button class="btn s d" id="imNone">이 사진 상자 지우기</button><button class="btn s ${it.reviewed ? '' : 'p'}" id="imRev" title="단축키 R">${it.reviewed ? '✓ 검토 완료됨' : '검토 완료 (R)'}</button>
       ${setSelect('imSet', IM.set)}<select id="imTpl" class="sm"><option value="">이 사진 설정: ${it.tm && it.tm.ok ? esc(it.tm.name) : '없음'}</option>${it.tm && it.tm.ok ? '<option value="-1">설정 빼기</option>' : ''}${(TP.list || []).map(t => `<option value="${t.id}">→ ${esc(t.name)}${t.device ? ' · ' + esc(t.device) : ''}</option>`).join('')}</select><button class="btn s" id="imTplSave">${I.copy}이 사진 상자로 설정 저장</button>
       <select id="imMode" class="sm"><option value="black" ${IM.mode === 'black' ? 'selected' : ''}>검게 칠하기</option><option value="white" ${IM.mode === 'white' ? 'selected' : ''}>희게 칠하기</option><option value="pixel" ${IM.mode === 'pixel' ? 'selected' : ''}>모자이크</option></select></div>
      <div class="stage"><canvas id="imCv"></canvas></div>
      <div class="legend" style="margin-top:6px"><span><i style="background:rgba(196,50,26,.55)"></i>자동으로 찾은 곳</span><span><i style="background:rgba(91,63,196,.55)"></i>직접 그린 곳</span><span><i style="background:rgba(26,143,76,.55)"></i>마스킹 설정</span><span><i style="background:rgba(230,126,34,.55)"></i>얼굴</span><span><i style="border:2px dashed #ff3b30"></i>재검사에서 남은 곳</span><span>· 끌어서 상자 그리기 · 상자를 누르면 켬/끔 · 더블클릭은 삭제</span></div>
      <div class="findings">${it.tm ? (it.tm.ok ? `<span style="background:#e3f4ea;border-color:#bfe3cd;color:#14713c">설정: ${esc(it.tm.name)}${it.tm.score != null ? ` (닮음 ${Math.round(it.tm.score * 100)}%)` : ''}</span>` : `<span class="hit">세트에서 맞는 설정을 못 찾음 — 가장 닮은 ‘${esc(it.tm.name)}’ ${Math.round(it.tm.score * 100)}%. 위에서 직접 고르세요</span>`) : ''}${it.exif ? '<span class="hit">촬영정보(EXIF) 있음 → 저장 때 지움</span>' : ''}${(it.metaRisk || []).length ? `<span class="hit">PDF 문서 정보(${it.metaRisk.join(', ')}) → 저장 때 지움</span>` : ''}${it.nameRisk.map(r => `<span class="hit">파일명: ${esc(r)}</span>`).join('')}${it.ocr ? (it.finds.length ? it.finds.map(f => `<span class="hit">${esc(f.why)}</span>`).join('') : (it.skipped ? '<span>빠름: 마스킹 설정으로 처리 (글자 인식 생략)</span>' : `<span>읽은 단어 ${it.words || 0}개 · 식별정보 못 찾음</span>`)) : '<span>아직 글자 점검 전</span>'}</div></div>
     <div class="card"><div class="opts"><label class="chk"><input type="checkbox" id="imKeep" ${IM.keepName ? 'checked' : ''}> 원래 파일명 유지 (위험한 이름은 그래도 바꿈)</label></div>
      <div class="bar2"><input id="imPurpose" placeholder="사용 목적 (선택 — 예: 안저 사진 AI 학습)" style="flex:1;min-width:220px"><span class="muted sm">가림 ${totalOn}곳</span><button class="btn p" id="imGo">${I.shield}마스킹 · 재검사 · 결과 ZIP</button></div></div></div></div>`;
  imgBind(); drawStage();
}
function drawStage() {
  const it = IM.items[IM.cur]; const cv = $('#imCv'); if (!it || !cv) return;
  cv.width = it.w; cv.height = it.h; const g = cv.getContext('2d'); g.drawImage(it.bmp, 0, 0);
  const lw = Math.max(2, it.w / 400);
  it.boxes.forEach(b => { g.fillStyle = !b.on ? 'rgba(0,0,0,0)' : b.src === 'auto' ? 'rgba(196,50,26,.55)' : b.src === 'face' ? 'rgba(230,126,34,.55)' : b.src === 'tpl' ? 'rgba(26,143,76,.55)' : 'rgba(91,63,196,.55)'; g.fillRect(b.x, b.y, b.w, b.h); g.lineWidth = lw; g.setLineDash(b.on ? [] : [lw * 3, lw * 2]); g.strokeStyle = b.src === 'auto' ? '#c4321a' : b.src === 'face' ? '#e67e22' : b.src === 'tpl' ? '#1a8f4c' : '#5b3fc4'; g.strokeRect(b.x, b.y, b.w, b.h); });
  (it.resBoxes || []).forEach(b => { g.setLineDash([lw * 3, lw * 2]); g.lineWidth = lw * 1.5; g.strokeStyle = '#ff3b30'; g.strokeRect(b.x, b.y, b.w, b.h); });
  g.setLineDash([]); const d = IM.drawing; if (d) { g.strokeStyle = '#5b3fc4'; g.lineWidth = lw; g.strokeRect(d.x, d.y, d.w, d.h); }
}
function cvPt(e) { const cv = $('#imCv'); const r = cv.getBoundingClientRect(); return {x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height}; }
function hitBox(it, p) { for (let i = it.boxes.length - 1; i >= 0; i--) { const b = it.boxes[i]; if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return i; } return -1; }
function imgBind() {
  const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; }; const it = IM.items[IM.cur];
  $('#imMore').onchange = e => imgAdd(e.target.files);
  on('imClear', () => { if (confirm('불러온 사진 · PDF를 모두 지울까요?')) { IM.items = []; IM.pdfs = {}; IM.cur = -1; imgDraw(); } });
  on('imScanAll', () => imgScan(true)); on('imScan1', () => imgScan(false));
  on('imPrev', () => { IM.cur = (IM.cur - 1 + IM.items.length) % IM.items.length; imgDraw(); }); on('imNext', () => { IM.cur = (IM.cur + 1) % IM.items.length; imgDraw(); });
  on('imTop', () => { it.boxes.push({x: 0, y: 0, w: it.w, h: Math.round(it.h * .08), src: 'manual', on: true}); imgDraw(); });
  on('imBot', () => { it.boxes.push({x: 0, y: Math.round(it.h * .92), w: it.w, h: Math.round(it.h * .08), src: 'manual', on: true}); imgDraw(); });
  on('imNone', () => { it.boxes = []; it.resBoxes = []; imgDraw(); });
  on('imSame', () => { const src = it.boxes.filter(b => b.on); if (!src.length) return toast('먼저 이 사진에 상자를 그리세요'); let n = 0;
    IM.items.forEach((x, i) => { if (i === IM.cur || x.w !== it.w || x.h !== it.h) return; src.forEach(b => { if (!x.boxes.some(y => Math.abs(y.x - b.x) < 2 && Math.abs(y.y - b.y) < 2 && Math.abs(y.w - b.w) < 2)) x.boxes.push({x: b.x, y: b.y, w: b.w, h: b.h, src: 'manual', on: true}); }); n++; });
    toast(n ? `같은 크기(${it.w}×${it.h}) 사진 ${n}장에 상자 ${src.length}개를 적용했습니다` : '같은 크기의 다른 사진이 없습니다'); imgDraw(); });
  on('imGo', imgExport);
  on('imRev', () => imRev());
  const fsel = $('#imFace'); if (fsel) fsel.onchange = () => { IM.face = fsel.value; if (IM.face !== 'off') toast('다시 점검하면 얼굴을 찾습니다'); };
  const po = $('#imPdfOcr'); if (po) po.onchange = () => { IM.pdfOcr = po.checked; };
  on('imTplSave', () => tplFromImg());
  const ss = $('#imSet'); if (ss) ss.onchange = async () => { IM.set = +ss.value || 0; if (!IM.set) { IM.items.forEach(tplClear); toast('세트 설정을 모두 뺐습니다'); return imgDraw(); }
    busy(true, '마스킹 세트에서 닮은 설정 고르는 중…'); const r = await setApply(IM.items, IM.set); busy(false); api('deid', {op: 'tset_used', id: IM.set}).catch(() => {}); toast(`세트 적용: ${r.ok}장${r.unsure ? ` · 애매한 ${r.unsure}장은 직접 고르세요` : ''}`, 5000); imgDraw(); };
  const ts = $('#imTpl'); if (ts) ts.onchange = () => { const v = +ts.value; if (v === -1) { tplClear(it); return imgDraw(); } const t = tplById(v); if (!t) return;
    const same = IM.items.filter(x => x !== it && x.tm && !x.tm.ok && x.tm.id === t.id);
    tplApplyTo(it, t, null); IM.mode = t.mode;
    if (same.length && confirm(`‘${t.name}’이 가장 닮았지만 애매했던 사진 ${same.length}장에도 적용할까요?`)) same.forEach(x => tplApplyTo(x, t, x.tm.score));
    toast(`${1 + (same.length && same[0].tm.ok ? same.length : 0)}장에 ‘${t.name}’을 적용했습니다`); imgDraw(); };
  on('imFromXl', () => { const s = new Set(listTerms()); XL.cols.filter(c => ['name', 'chart'].includes(c.type)).forEach(c => XL.rows.forEach(r => { const v = str(r[c.i]); if (v.length >= 2) s.add(v); })); IM.lists = [...s].join('\n'); toast(`${s.size}개를 목록에 넣었습니다`); imgDraw(); });
  const ta = $('#imList'); if (ta) ta.onchange = () => { IM.lists = ta.value; IM.items.forEach(x => x.nameRisk = nameRisk(x.name)); imgDraw(); };
  $('#imMode').onchange = e => { IM.mode = e.target.value; };
  $('#imKeep').onchange = e => { IM.keepName = e.target.checked; };
  $$('.th').forEach(t => t.onclick = () => { IM.cur = +t.dataset.i; imgDraw(); });
  const cv = $('#imCv'); let down = null, moved = false;
  cv.onmousedown = e => { down = cvPt(e); moved = false; };
  cv.onmousemove = e => { if (!down) return; const p = cvPt(e); if (Math.abs(p.x - down.x) + Math.abs(p.y - down.y) > 6) moved = true; if (moved) { IM.drawing = {x: Math.min(p.x, down.x), y: Math.min(p.y, down.y), w: Math.abs(p.x - down.x), h: Math.abs(p.y - down.y)}; drawStage(); } };
  window.onmouseup = e => { if (!down) return; const d = IM.drawing; IM.drawing = null;
    if (moved && d && d.w > 4 && d.h > 4) { it.boxes.push(Object.assign(d, {src: 'manual', on: true})); it.residual = null; it.resBoxes = []; imgDraw(); }
    else if (!moved) { const i = hitBox(it, down); if (i >= 0) { it.boxes[i].on = !it.boxes[i].on; drawStage(); } }
    down = null; };
  cv.ondblclick = e => { const i = hitBox(it, cvPt(e)); if (i >= 0) { it.boxes.splice(i, 1); imgDraw(); } };
}
function imRev() { const it = IM.items[IM.cur]; if (!it) return; it.reviewed = !it.reviewed; if (it.reviewed) { const nx = IM.items.findIndex((x, i) => i > IM.cur && !x.reviewed); if (nx >= 0) IM.cur = nx; } imgDraw(); }
document.addEventListener('keydown', e => { if (!$('#tab-img').classList.contains('on') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !IM.items.length) return;
  if (e.key === 'r' || e.key === 'R') { e.preventDefault(); imRev(); } else if (e.key === 'ArrowRight') { IM.cur = (IM.cur + 1) % IM.items.length; imgDraw(); } else if (e.key === 'ArrowLeft') { IM.cur = (IM.cur - 1 + IM.items.length) % IM.items.length; imgDraw(); } });

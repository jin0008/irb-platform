/* 마스킹 설정 · 마스킹 세트
   - 마스킹 설정(양식): 장비 화면 · 서식 하나의 가릴 위치(사진 크기에 대한 비율) + ‘화면 지문’
   - 화면 지문: 견본을 32×24 흑백으로 줄이고 가릴 자리는 지운 것 (이름 · 번호 자리는 남지 않음, 사진은 저장하지 않음)
   - 마스킹 세트: 설정 여러 개를 묶은 것. 올릴 때 세트를 고르면 사진마다 화면 구성이 가장 닮은 설정을 골라 적용
     크기만으로 고르지 않음 → 같은 해상도의 다른 장비도 구분 */
'use strict';
const TP = {list: null, sets: [], edit: null};
const DEVICES = ['안저 카메라', 'OCT', '시야검사 (HFA)', '각막지형도', '외안부 · 세극등 사진', '안구 초음파', '생체계측 (IOLMaster)', '형광안저혈관조영', 'ERG · VEP 보고서', '검사 결과지 (PDF)', '검사지 스캔'];
async function tplLoad(force) { if (!TP.list || force) { try { const r = await api('deid', {op: 'tpl_list'}); TP.list = r.items; TP.sets = r.sets || []; } catch (e) { TP.list = TP.list || []; } } return TP.list; }
const tplById = id => (TP.list || []).find(t => t.id === +id);
const setById = id => TP.sets.find(s => s.id === +id);

/* ---------- 화면 지문 ---------- */
const FW = 32, FH = 24;
function fpRaw(src, boxes) {
  const c = document.createElement('canvas'); c.width = FW; c.height = FH; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, FW, FH);
  const d = g.getImageData(0, 0, FW, FH).data; const a = new Uint8Array(FW * FH);
  for (let i = 0; i < FW * FH; i++) a[i] = Math.round(d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114);
  const m = fpMask(boxes); for (let i = 0; i < a.length; i++) if (m[i]) a[i] = 0; return a;
}
function fpMask(boxes) { const m = new Uint8Array(FW * FH); (boxes || []).forEach(b => { for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const cx = (x + .5) / FW, cy = (y + .5) / FH; if (cx >= b.x - .01 && cx <= b.x + b.w + .01 && cy >= b.y - .01 && cy <= b.y + b.h + .01) m[y * FW + x] = 1; } }); return m; }
const fpEnc = a => btoa(String.fromCharCode(...a));
const fpDec = s => { try { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); } catch (e) { return null; } };
/* 닮은 정도 0–1: 가릴 자리를 뺀 나머지의 밝기 패턴(평균을 뺀 값)을 비교 + 가로세로 비율 */
function fpScore(t, src, w, h) {
  const rr = Math.abs(Math.log((w / h) / ((t.w || w) / (t.h || h)))); const ratio = rr <= .06 ? 1 : Math.max(0, 1 - (rr - .06) * 6);
  const A = t.fp ? fpDec(t.fp) : null; if (!A || A.length !== FW * FH) return ratio * .6; // 지문 없는 설정은 비율로만 (낮게)
  const B = fpRaw(src, t.boxes); const m = fpMask(t.boxes); let n = 0, ma = 0, mb = 0;
  for (let i = 0; i < A.length; i++) if (!m[i]) { ma += A[i]; mb += B[i]; n++; } if (!n) return ratio * .6; ma /= n; mb /= n;
  let sa = 0, sb = 0, sab = 0, mad = 0;
  for (let i = 0; i < A.length; i++) if (!m[i]) { const x = A[i] - ma, y = B[i] - mb; sa += x * x; sb += y * y; sab += x * y; mad += Math.abs(x - y); }
  const corr = sa && sb ? sab / Math.sqrt(sa * sb) : 0; const close = Math.max(0, 1 - mad / n / 60);
  return Math.max(0, Math.min(1, (corr * .6 + close * .4))) * ratio;
}
/* 세트 안에서 가장 닮은 설정 고르기 */
function setPick(set, src, w, h) {
  const T = set.tpls.map(tplById).filter(Boolean); if (!T.length) return null;
  const S = T.map(t => ({t, s: fpScore(t, src, w, h)})).sort((a, b) => b.s - a.s); const best = S[0], second = S[1];
  const ok = T.length === 1 ? best.s >= .45 : best.s >= .62 && (!second || best.s - second.s >= .04);
  return {t: best.t, score: best.s, ok, alt: S.slice(0, 3)};
}
function tplBoxes(t, it) { return t.boxes.map(b => ({x: b.x * it.w, y: b.y * it.h, w: b.w * it.w, h: b.h * it.h, src: 'tpl', why: '설정: ' + t.name, tplId: t.id, on: true})); }
function tplApplyTo(it, t, score) { it.boxes = it.boxes.filter(b => b.src !== 'tpl'); it.boxes.push(...tplBoxes(t, it)); it.tpls = [t.name]; it.tm = {id: t.id, name: t.name, score: score == null ? null : score, ok: true}; it.residual = null; it.resBoxes = []; }
function tplClear(it) { it.boxes = it.boxes.filter(b => b.src !== 'tpl'); it.tpls = []; it.tm = null; }
async function setApply(items, setId) {
  await tplLoad(); const set = setById(setId); let ok = 0, unsure = 0; if (!set) return {ok, unsure};
  for (const it of items) { tplClear(it); const p = setPick(set, it.bmp, it.w, it.h); if (!p) continue;
    if (p.ok) { tplApplyTo(it, p.t, p.score); ok++; } else { it.tm = {id: p.t.id, name: p.t.name, score: p.score, ok: false}; unsure++; } }
  return {ok, unsure};
}
/* 예전 함수 이름 호환 */
async function tplAuto(items) { return 0; }
function tplMatch(t, w, h) { return !!t.w && Math.abs(Math.log((w / h) / (t.w / t.h))) <= .06; }

/* ---------- 화면 ---------- */
function sch(t) { const r = t.w && t.h ? t.h / t.w : .7; return `<div class="sch" style="padding-top:${Math.min(r, 1.2) * 100}%">${t.fp ? `<canvas class="fpc" data-fp="${t.id}" width="${FW}" height="${FH}"></canvas>` : ''}${t.boxes.map(b => `<i style="left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%"></i>`).join('')}</div>`; }
function drawFps(root) { $$('canvas.fpc', root).forEach(c => { const t = tplById(c.dataset.fp); const a = t && fpDec(t.fp); if (!a) return; const g = c.getContext('2d'); const im = g.createImageData(FW, FH); a.forEach((v, i) => im.data.set([v, v, v, 255], i * 4)); g.putImageData(im, 0, 0); }); }
async function tplDraw() {
  const box = $('#tab-tpl'); if (TP.edit) return tplEditor();
  box.innerHTML = '<div class="card">불러오는 중…</div>'; await tplLoad(true); const L = TP.list;
  box.innerHTML = `<div class="card"><h2>마스킹 세트 · 설정</h2>
     <div class="flow3"><div><span>1</span><b>설정 만들기</b><p>장비 화면 · 서식마다 견본 사진을 열고 이름 · 번호 자리를 그립니다.</p></div><div><span>2</span><b>세트로 묶기</b><p>‘안과 검사실’처럼 같이 쓰는 설정을 한 세트로 묶습니다.</p></div><div><span>3</span><b>올릴 때 세트 고르기</b><p>사진 · PDF · DICOM을 올리며 세트를 고르면, 사진마다 화면 구성이 가장 닮은 설정을 찾아 가립니다.</p></div></div></div>
   <div class="card"><div class="hrow"><h3 style="margin:0">마스킹 세트</h3><button class="btn p" id="sNew" ${L.length ? '' : 'disabled title="먼저 설정을 만드세요"'}>＋ 새 세트</button></div>
    <div class="tgrid" style="margin-top:10px">${TP.sets.map(s => `<div class="tcard"><b>${esc(s.name)}</b><div class="muted">설정 ${s.tpls.length}개 · ${s.shared ? '기관 공유' : '나만'} · 사용 ${fmtN(s.used)}회 · ${esc(s.owner)}</div>
      <div class="chips">${s.tpls.map(id => { const t = tplById(id); return t ? `<span>${esc(t.name)}</span>` : ''; }).join('')}</div>${s.note ? `<div class="muted">${esc(s.note)}</div>` : ''}
      <div class="acts">${s.canEdit ? `<button class="btn s" data-se="${s.id}">편집</button><button class="btn s d" data-sd="${s.id}">삭제</button>` : ''}</div></div>`).join('') || '<div class="empty" style="grid-column:1/-1">세트가 없습니다. 설정을 만든 뒤 세트로 묶으세요.</div>'}</div></div>
   <div class="card"><div class="hrow"><h3 style="margin:0">마스킹 설정 (장비 화면 · 서식)</h3><div class="hrow" style="gap:6px">${window.IM && IM.items[IM.cur] ? `<button class="btn s" id="tFromImg">${I.copy}사진 마스킹의 현재 사진으로 만들기</button>` : ''}<button class="btn p" id="tNew">＋ 새 설정</button></div></div>
    <p class="muted sm">견본 사진을 열어 만들면 <b>화면 지문</b>(가릴 자리를 지운 32×24 흑백 축소본)이 함께 저장되어 같은 해상도의 다른 장비와도 구분됩니다. 사진 원본은 저장되지 않습니다.</p>
    <div class="tgrid">${L.map(t => `<div class="tcard">${sch(t)}<b>${esc(t.name)}</b><div class="muted">${esc(t.device || '장비 미지정')} · 견본 ${t.w}×${t.h} · 상자 ${t.boxes.length}개</div>
      <div class="muted">${t.fp ? '<span class="st st-ok">화면 지문 있음</span>' : '<span class="st st-req">지문 없음 · 비율로만 판별</span>'} · ${{black: '검게', white: '희게', pixel: '모자이크'}[t.mode]} · ${t.shared ? '공유' : '나만'} · 사용 ${fmtN(t.used)}</div>
      <div class="acts">${t.canEdit ? `<button class="btn s" data-te="${t.id}">편집</button>` : ''}<button class="btn s" data-tc="${t.id}">복제</button>${t.canEdit ? `<button class="btn s d" data-td="${t.id}">삭제</button>` : ''}</div></div>`).join('') || '<div class="empty" style="grid-column:1/-1">아직 저장된 설정이 없습니다.</div>'}</div></div>`;
  drawFps(box);
  $('#tNew').onclick = () => { TP.edit = {name: '', device: '', w: 0, h: 0, boxes: [], mode: 'black', shared: true, note: ''}; tplEditor(); };
  const fi = $('#tFromImg'); if (fi) fi.onclick = () => tplFromImg();
  $$('[data-te],[data-tc]').forEach(b => b.onclick = () => { const t = tplById(b.dataset.te || b.dataset.tc); TP.edit = JSON.parse(JSON.stringify(t)); if (b.dataset.tc) { delete TP.edit.id; TP.edit.name += ' (복제)'; } tplEditor(); });
  $$('[data-td]').forEach(b => b.onclick = async () => { if (!confirm('이 설정을 지울까요? 이 설정이 든 세트에서도 빠집니다.')) return; try { await api('deid', {op: 'tpl_del', id: +b.dataset.td}); TP.list = null; tplDraw(); } catch (e) { toast(e.message); } });
  const sn = $('#sNew'); if (sn) sn.onclick = () => setEditor({name: '', tpls: [], note: '', shared: true});
  $$('[data-se]').forEach(b => b.onclick = () => setEditor(JSON.parse(JSON.stringify(setById(b.dataset.se)))));
  $$('[data-sd]').forEach(b => b.onclick = async () => { if (!confirm('이 세트를 지울까요? (설정은 남습니다)')) return; try { await api('deid', {op: 'tset_del', id: +b.dataset.sd}); TP.list = null; tplDraw(); } catch (e) { toast(e.message); } });
}
function setEditor(s) {
  const m = modal(`<h2>${I.copy}${s.id ? '세트 편집' : '새 마스킹 세트'}</h2>
    <label class="fl">세트 이름 <input id="seN" maxlength="100" value="${esc(s.name)}" placeholder="예: 안과 검사실 기본 · 망막 클리닉"></label>
    <div class="fl">담을 설정 (사진마다 이 중에서 가장 닮은 것을 고릅니다)</div>
    <div class="tgrid" style="max-height:46vh;overflow:auto">${TP.list.map(t => `<label class="tcard pick ${s.tpls.includes(t.id) ? 'on' : ''}"><input type="checkbox" value="${t.id}" ${s.tpls.includes(t.id) ? 'checked' : ''}>${sch(t)}<b>${esc(t.name)}</b><div class="muted">${esc(t.device || '')} · ${t.w}×${t.h}${t.fp ? '' : ' · 지문 없음'}</div></label>`).join('')}</div>
    <label class="fl">메모 <input id="seT" maxlength="300" value="${esc(s.note)}"></label><label class="chk"><input type="checkbox" id="seS" ${s.shared ? 'checked' : ''}> 기관 전체와 공유</label>
    <div class="bar2"><button class="btn" data-x>취소</button><button class="btn p" id="seGo">저장</button></div>`, true);
  drawFps(m); $$('.pick input', m).forEach(i => i.onchange = () => i.closest('.pick').classList.toggle('on', i.checked));
  $('#seGo', m).onclick = async () => { const T = $$('.pick input:checked', m).map(i => +i.value); try { await api('deid', {op: 'tset_save', id: s.id || 0, name: $('#seN', m).value, tpls: T, note: $('#seT', m).value, shared: $('#seS', m).checked}); m.close(); toast('세트를 저장했습니다'); TP.list = null; tplDraw(); } catch (e) { toast(e.message); } };
}
function tplFromImg() {
  const it = IM.items[IM.cur]; const B = it.boxes.filter(b => b.on); if (!B.length) toast('현재 사진에 상자가 없습니다');
  TP.edit = {name: '', device: '', w: it.w, h: it.h, mode: IM.mode, shared: true, note: '', boxes: B.map(b => ({x: b.x / it.w, y: b.y / it.h, w: b.w / it.w, h: b.h / it.h})), bmp: it.bmp};
  showTab('tpl');
}
function tplEditor() {
  const t = TP.edit; const box = $('#tab-tpl');
  box.innerHTML = `<div class="card"><div class="hrow"><h2>${t.id ? '설정 편집' : '새 마스킹 설정'}</h2><button class="btn s" id="tBack">← 목록</button></div>
   <div class="tpled"><div>
     <div class="tools"><label class="btn s ${t.bmp ? '' : 'p'}">${I.image}견본 사진 · PDF 열기<input type="file" id="tSmp" accept="image/*,.pdf,application/pdf" hidden></label><button class="btn s" data-pre="top">위 띠</button><button class="btn s" data-pre="bot">아래 띠</button><button class="btn s" data-pre="tl">왼쪽 위 구석</button><button class="btn s" data-pre="tr">오른쪽 위 구석</button><button class="btn s d" id="tClr">상자 모두 지우기</button></div>
     <div class="stage"><canvas id="tCv"></canvas></div>
     <div class="legend" style="margin-top:6px"><span>끌어서 상자 그리기 · 더블클릭으로 지우기</span><span>견본은 저장되지 않습니다 — 가릴 자리를 지운 32×24 화면 지문만 저장</span></div></div>
    <div>
     <label class="fl">설정 이름 <input id="tN" maxlength="100" value="${esc(t.name)}" placeholder="예: Cirrus OCT 황반 보고서 · 시야검사 HFA"></label>
     <label class="fl">장비 · 서식 <input id="tDv" list="tDvL" maxlength="100" value="${esc(t.device)}"><datalist id="tDvL">${DEVICES.map(d => `<option value="${d}">`).join('')}</datalist></label>
     <div class="row2"><label class="fl">견본 가로(px) <input type="number" id="tW" min="1" value="${t.w || ''}"></label><label class="fl">세로(px) <input type="number" id="tH" min="1" value="${t.h || ''}"></label></div>
     <label class="fl">가리는 방법 <select id="tMd"><option value="black" ${t.mode === 'black' ? 'selected' : ''}>검게 칠하기</option><option value="white" ${t.mode === 'white' ? 'selected' : ''}>희게 칠하기</option><option value="pixel" ${t.mode === 'pixel' ? 'selected' : ''}>모자이크</option></select></label>
     <label class="chk"><input type="checkbox" id="tS" ${t.shared ? 'checked' : ''}> 기관 전체와 공유</label>
     <label class="fl">메모 <input id="tNt" maxlength="300" value="${esc(t.note)}" placeholder="예: 펌웨어 2.1 이후 화면 기준"></label>
     <div class="note ${t.bmp || t.fp ? 'ok' : ''}">${I.info}<div>${t.bmp ? '견본에서 <b>화면 지문</b>을 만들어 저장합니다. 세트에서 이 설정을 고를 때 화면 구성이 닮았는지 봅니다.' : t.fp ? '저장된 화면 지문이 있습니다. 견본을 다시 열면 새로 만듭니다.' : '견본 사진을 열면 화면 지문이 만들어집니다. 없으면 가로세로 비율로만 판별해 정확도가 떨어집니다.'}</div></div>
     <p class="muted sm">상자 ${t.boxes.length}개 · 위치는 비율로 저장되어 해상도가 달라도 같은 자리에 맞습니다.</p>
     <div class="bar2"><button class="btn" id="tCancel">취소</button><button class="btn p" id="tSave">저장</button></div></div></div></div>`;
  tplCanvas(); tplEdBind();
}
function tplDim() { const t = TP.edit; return t.bmp ? {w: t.bmp.width, h: t.bmp.height} : {w: t.w || 1600, h: t.h || 1100}; }
function tplCanvas() {
  const t = TP.edit; const cv = $('#tCv'); if (!cv) return; const {w, h} = tplDim(); cv.width = w; cv.height = h; const g = cv.getContext('2d');
  if (t.bmp) g.drawImage(t.bmp, 0, 0); else { g.fillStyle = '#2b2f3a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.35)'; g.font = Math.round(w / 40) + 'px sans-serif'; g.textAlign = 'center'; g.fillText('견본 사진을 열면 실제 화면 위에 그릴 수 있습니다', w / 2, h / 2); }
  const lw = Math.max(2, w / 400); t.boxes.forEach(b => { g.fillStyle = 'rgba(26,143,76,.55)'; g.fillRect(b.x * w, b.y * h, b.w * w, b.h * h); g.strokeStyle = '#1a8f4c'; g.lineWidth = lw; g.strokeRect(b.x * w, b.y * h, b.w * w, b.h * h); });
  if (TP.drawing) { const d = TP.drawing; g.strokeStyle = '#5b3fc4'; g.lineWidth = lw; g.strokeRect(d.x, d.y, d.w, d.h); }
}
function tplForm() { const t = TP.edit; Object.assign(t, {name: $('#tN').value.trim(), device: $('#tDv').value.trim(), w: +$('#tW').value || 0, h: +$('#tH').value || 0, mode: $('#tMd').value, shared: $('#tS').checked, note: $('#tNt').value.trim()}); }
async function smpOpen(f) {
  if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { const lib = await pdfLib(); const doc = await lib.getDocument({data: new Uint8Array(await f.arrayBuffer()), cMapUrl: new URL('vendor/pdf/cmaps/', location.href).href, cMapPacked: true, isEvalSupported: false}).promise;
    const pg = await doc.getPage(1); const v1 = pg.getViewport({scale: 1}); const vp = pg.getViewport({scale: Math.min(3, 2000 / Math.max(v1.width, v1.height))}); const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({canvasContext: g, viewport: vp}).promise; await doc.destroy(); return createImageBitmap(c); }
  return createImageBitmap(f, {imageOrientation: 'from-image'});
}
function tplEdBind() {
  const t = TP.edit;
  $('#tBack').onclick = $('#tCancel').onclick = () => { TP.edit = null; tplDraw(); };
  $('#tSmp').onchange = async e => { const f = e.target.files[0]; if (!f) return; tplForm(); try { t.bmp = await smpOpen(f); t.w = t.bmp.width; t.h = t.bmp.height; tplEditor(); } catch (er) { toast('열 수 없는 파일입니다'); } };
  $('#tClr').onclick = () => { tplForm(); t.boxes = []; tplEditor(); };
  ['tW', 'tH'].forEach(id => $('#' + id).onchange = () => { tplForm(); if (!t.bmp) tplCanvas(); });
  $$('[data-pre]').forEach(b => b.onclick = () => { tplForm(); const P = {top: {x: 0, y: 0, w: 1, h: .08}, bot: {x: 0, y: .92, w: 1, h: .08}, tl: {x: 0, y: 0, w: .35, h: .12}, tr: {x: .65, y: 0, w: .35, h: .12}}; t.boxes.push(Object.assign({}, P[b.dataset.pre])); tplEditor(); });
  $('#tSave').onclick = async () => { tplForm(); if (!t.name) return toast('설정 이름을 넣으세요'); if (!t.w || !t.h) return toast('견본 사진을 열거나 크기를 넣으세요'); if (!t.boxes.length) return toast('가릴 곳을 하나 이상 그리세요');
    const fp = t.bmp ? fpEnc(fpRaw(t.bmp, t.boxes)) : '';
    try { await api('deid', {op: 'tpl_save', id: t.id || 0, name: t.name, device: t.device, w: t.w, h: t.h, match: 'manual', boxes: t.boxes, mode: t.mode, auto: false, ocr: true, shared: t.shared, note: t.note, fp}); toast('저장했습니다'); TP.edit = null; TP.list = null; tplDraw(); } catch (e) { toast(e.message); } };
  const cv = $('#tCv'); let down = null;
  const pt = e => { const r = cv.getBoundingClientRect(); return {x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height}; };
  cv.onmousedown = e => { down = pt(e); };
  cv.onmousemove = e => { if (!down) return; const p = pt(e); TP.drawing = {x: Math.min(p.x, down.x), y: Math.min(p.y, down.y), w: Math.abs(p.x - down.x), h: Math.abs(p.y - down.y)}; tplCanvas(); };
  cv.onmouseup = () => { const d = TP.drawing; TP.drawing = null; down = null; if (d && d.w > 5 && d.h > 5) { tplForm(); t.boxes.push({x: d.x / cv.width, y: d.y / cv.height, w: d.w / cv.width, h: d.h / cv.height}); tplEditor(); } else tplCanvas(); };
  cv.ondblclick = e => { const p = pt(e); const i = t.boxes.findIndex(b => p.x / cv.width >= b.x && p.x / cv.width <= b.x + b.w && p.y / cv.height >= b.y && p.y / cv.height <= b.y + b.h); if (i >= 0) { tplForm(); t.boxes.splice(i, 1); tplEditor(); } };
}
/* 세트 고르기 (사진 · DICOM · 작업대 공용) */
function setSelect(id, cur, label) { return `<label class="sm setsel">${I.copy}${label || '마스킹 세트'} <select id="${id}"><option value="">불러오지 않음</option>${TP.sets.map(s => `<option value="${s.id}" ${+cur === s.id ? 'selected' : ''}>${esc(s.name)} (설정 ${s.tpls.length})</option>`).join('')}</select></label>`; }

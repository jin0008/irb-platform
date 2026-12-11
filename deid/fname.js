/* 파일명 정리: 파일 · 폴더 이름 속 이름 · 병록번호 · 주민번호 · 전화 · 날짜를 찾아 바꾸고, 내용은 그대로 ZIP으로
   보고서에는 원래 이름을 남기지 않음. 원래 이름 ↔ 새 이름 대응은 사이트 대응표 보관소에만 */
'use strict';
const FN = {files: [], rule: 'strip', prefix: 'FILE', date: 'ym', name: 'drop', keepTree: true, ids: new Map(), names: new Map(), keyCode: ''};
window.FN = FN;
function fnTokens(s) {
  const T = []; const add = (m, type, i) => T.push({s: m, i, type});
  let m; const re = (r, type) => { const g = new RegExp(r.source, 'g'); while ((m = g.exec(s))) { if (!T.some(t => m.index < t.i + t.s.length && t.i < m.index + m[0].length)) add(m[0], type, m.index); if (!m[0].length) g.lastIndex++; } };
  re(RX.rrn, 'rrn'); re(RX.phone, 'phone'); re(RX.email, 'email');
  re(/(?<!\d)(?:19|20)\d{2}[-._]?(?:0[1-9]|1[0-2])[-._]?(?:0[1-9]|[12]\d|3[01])(?!\d)/, 'date');
  re(/(?<![\dA-Za-z])[A-Za-z]?\d{6,10}(?![\d])/, 'id');
  (window.listTerms ? listTerms() : []).forEach(t => { let i = s.indexOf(t); while (i >= 0) { if (!T.some(x => i < x.i + x.s.length && x.i < i + t.length)) add(t, /\d/.test(t) ? 'id' : 'name', i); i = s.indexOf(t, i + 1); } });
  re(/[가-힣]{2,4}/, 'kname'); for (let k = T.length - 1; k >= 0; k--) if (T[k].type === 'kname') { const w = T[k].s; if (SURN.includes(w[0]) && !/(과|병|증|염|약|술|검사|사진|결과|소견|촬영|안저|우안|좌안|양안|외래|병동|수술|보고서|동의서|기록)$/.test(w)) T[k].type = 'name'; else T.splice(k, 1); }
  return T.sort((a, b) => a.i - b.i);
}
const FT = {rrn: '주민번호', phone: '전화', email: '이메일', date: '날짜', id: '번호', name: '이름'};
function fnPseudo(map, k, pre) { if (!map.has(k)) map.set(k, pre + String(map.size + 1).padStart(5, '0')); return map.get(k); }
function fnClean(part) {
  const T = fnTokens(part); let out = '', p = 0;
  for (const t of T) { out += part.slice(p, t.i); p = t.i + t.s.length;
    if (t.type === 'id') { const k = t.s.replace(/^[A-Za-z]/, ''); out += window.AUTO && AUTO.on ? (FN.ids.set(k, AUTO.pid(k)), AUTO.pid(k)) : fnPseudo(FN.ids, k, 'P'); }
    else if (t.type === 'name') out += FN.name === 'pseudo' ? fnPseudo(FN.names, t.s, 'N') : '';
    else if (t.type === 'date') { const d = t.s.replace(/\D/g, ''); out += FN.date === 'keep' ? t.s : FN.date === 'ym' ? d.slice(0, 6) : FN.date === 'y' ? d.slice(0, 4) : ''; }
    else out += ''; }
  out += part.slice(p);
  return out.replace(/[_\-\s.]{2,}/g, m => m[0]).replace(/^[_\-\s.]+|[_\-\s.]+$/g, '') || 'X';
}
function fnPlan() {
  FN.ids = new Map(); FN.names = new Map(); const used = new Set();
  FN.files.forEach((f, i) => {
    const ext = (f.name.match(/\.[A-Za-z0-9]{1,6}$/) || [''])[0]; const base = f.name.slice(0, f.name.length - ext.length);
    const dirs = FN.keepTree ? f.path.split('/').slice(0, -1) : [];
    let nb = FN.rule === 'seq' ? FN.prefix + '_' + String(i + 1).padStart(Math.max(4, String(FN.files.length).length), '0') : fnClean(base);
    const nd = dirs.map(fnClean);
    let full = [...nd, nb + ext.toLowerCase()].join('/'); let k = 2; while (used.has(full)) { full = [...nd, nb + '_' + k++ + ext.toLowerCase()].join('/'); }
    used.add(full); f.out = f.custom || full; f.toks = fnTokens(f.path);
  });
}
async function fnAdd(files) {
  const fs = [...files].filter(f => !/^\.|Thumbs\.db$|desktop\.ini$/i.test(f.name)); if (!fs.length) return;
  for (const f of fs) FN.files.push({file: f, name: f.name, path: f.webkitRelativePath || f.name, size: f.size, custom: ''});
  FN.keyCode = ''; fnPlan(); fnDraw();
}
function hl(s, T) { let o = '', p = 0; for (const t of T) { o += esc(s.slice(p, t.i)) + `<mark title="${FT[t.type]}">${esc(t.s)}</mark>`; p = t.i + t.s.length; } return o + esc(s.slice(p)); }
function fnDraw() {
  const box = $('#tab-fn'); const L = FN.files;
  if (!L.length) { box.innerHTML = `<div class="card"><label class="drop multi" id="fnDrop"><div class="ic">${IB('file')}</div><b>이름을 정리할 파일을 끌어 놓거나 고르세요 (여러 개)</b><span class="muted">어떤 형식이든 — 파일 내용은 바꾸지 않고 이름만 바꿉니다</span><input type="file" id="fnFile" multiple hidden></label>
      <div class="hrow" style="justify-content:center;margin-top:8px"><label class="btn s">${I.image}폴더째 고르기 (폴더 이름도 정리)<input type="file" id="fnDir" webkitdirectory multiple hidden></label></div>
      <div class="note" style="margin-top:12px">${I.info}<div>‘홍길동_12345678_20261102_OCT.jpg’처럼 이름에 환자 정보가 든 파일을 ‘P00001_202611_OCT.jpg’로 바꿉니다. 같은 번호는 같은 가명 번호가 됩니다. 원래 이름 ↔ 새 이름 대응은 보고서에 남기지 않고, 원하면 <b>대응표 보관소</b>에만 암호화해 둡니다.</div></div></div>`;
    const a = $('#fnFile'), b = $('#fnDir'), dr = $('#fnDrop'); a.onchange = () => fnAdd(a.files); b.onchange = () => fnAdd(b.files);
    dr.ondragover = e => { e.preventDefault(); dr.classList.add('over'); }; dr.ondragleave = () => dr.classList.remove('over'); dr.ondrop = e => { e.preventDefault(); dr.classList.remove('over'); fnAdd(e.dataTransfer.files); }; return; }
  const risky = L.filter(f => f.toks.length).length; const byType = {}; L.forEach(f => f.toks.forEach(t => byType[FT[t.type]] = (byType[FT[t.type]] || 0) + 1));
  const kinds = {img: L.filter(f => /\.(jpe?g|png|bmp|webp|gif|tiff?|pdf)$/i.test(f.name)).length, dcm: L.filter(f => /\.dcm$/i.test(f.name) || !/\.[a-z0-9]{2,5}$/i.test(f.name)).length, xl: L.filter(f => /\.(xlsx?|csv|tsv)$/i.test(f.name)).length};
  box.innerHTML = `<div class="card"><div class="hrow"><h2>${I.file}파일명 정리 — ${fmtN(L.length)}개</h2><div class="hrow" style="gap:6px"><label class="btn s">＋ 더하기<input type="file" id="fnMore" multiple hidden></label><button class="btn s" id="fnClr">모두 지우기</button></div></div>
    <div class="metrics" style="margin-top:8px"><div><small>식별정보가 든 이름</small><b>${risky}</b><small>/ ${L.length}개</small></div><div style="grid-column:span 3"><small>찾은 것</small><b style="font-size:15px">${Object.entries(byType).map(([k, v]) => k + ' ' + v).join(' · ') || '없음'}</b></div></div>
    <div class="opts" style="margin-top:10px"><label class="sm">방식 <select id="fnRule"><option value="strip" ${FN.rule === 'strip' ? 'selected' : ''}>식별 부분만 바꾸기 (나머지 이름 유지)</option><option value="seq" ${FN.rule === 'seq' ? 'selected' : ''}>모두 일련번호로</option></select></label>
     ${FN.rule === 'seq' ? `<label class="sm">머리글 <input class="opt" id="fnPre" value="${esc(FN.prefix)}" maxlength="12" style="width:90px"></label>` : `<label class="sm">이름 <select id="fnName"><option value="drop" ${FN.name === 'drop' ? 'selected' : ''}>지우기</option><option value="pseudo" ${FN.name === 'pseudo' ? 'selected' : ''}>가명 (N00001)</option></select></label><label class="sm">날짜 <select id="fnDate"><option value="ym" ${FN.date === 'ym' ? 'selected' : ''}>연월만</option><option value="y" ${FN.date === 'y' ? 'selected' : ''}>연도만</option><option value="drop" ${FN.date === 'drop' ? 'selected' : ''}>지우기</option><option value="keep" ${FN.date === 'keep' ? 'selected' : ''}>그대로</option></select></label>`}
     <label class="chk"><input type="checkbox" id="fnTree" ${FN.keepTree ? 'checked' : ''}> 폴더 구조 유지 (폴더 이름도 정리)</label></div>
    ${kinds.img || kinds.dcm || kinds.xl ? `<div class="note">${I.info}<div>파일명만 바뀌고 <b>내용 속 식별정보는 그대로</b>입니다. ${kinds.img ? `사진 · PDF ${kinds.img}개는 <a href="#" id="fnToImg">사진 · PDF 마스킹</a>,` : ''} ${kinds.dcm ? `DICOM ${kinds.dcm}개는 <a href="#" id="fnToDcm">DICOM</a>,` : ''} ${kinds.xl ? `엑셀 ${kinds.xl}개는 엑셀 익명화에서` : ''} 내용도 처리하세요 (거기서도 파일명은 일련번호로 바뀝니다).</div></div>` : ''}</div>
   <div class="card"><div class="tbw"><table class="tb"><thead><tr><th>#</th><th>지금 이름 (찾은 곳 표시)</th><th>바꿀 이름 (직접 고칠 수 있음)</th><th>크기</th></tr></thead><tbody>
    ${L.slice(0, 1000).map((f, i) => `<tr><td class="sm">${i + 1}</td><td class="sm">${hl(f.path, f.toks)}</td><td><input data-fo="${i}" value="${esc(f.out)}" style="width:100%;font-size:13px" class="mono"></td><td class="sm nw">${fmtN(Math.round(f.size / 1024))}KB</td></tr>`).join('')}</tbody></table></div>
    <div class="bar2"><input id="fnPurpose" placeholder="사용 목적 (선택)" style="flex:1;min-width:200px">${FN.keyCode ? `<span class="tag t-pseudo" style="padding:6px 10px">${I.lock} 대응표 보관 ${esc(FN.keyCode)}</span>` : `<button class="btn d" id="fnKey">${I.key}대응표 사이트에 보관</button>`}<button class="btn p" id="fnGo">${I.down}이름 바꾼 ZIP 내려받기</button></div></div>`;
  fnBind();
}
function fnBind() {
  $('#fnMore').onchange = e => fnAdd(e.target.files);
  $('#fnClr').onclick = () => { if (confirm('목록을 비울까요?')) { FN.files = []; FN.keyCode = ''; fnDraw(); } };
  const re = () => { FN.keyCode = ''; FN.files.forEach(f => f.custom = ''); fnPlan(); fnDraw(); };
  $('#fnRule').onchange = e => { FN.rule = e.target.value; re(); };
  const pre = $('#fnPre'); if (pre) pre.onchange = () => { FN.prefix = pre.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'FILE'; re(); };
  const nm = $('#fnName'); if (nm) nm.onchange = () => { FN.name = nm.value; re(); };
  const dt = $('#fnDate'); if (dt) dt.onchange = () => { FN.date = dt.value; re(); };
  $('#fnTree').onchange = e => { FN.keepTree = e.target.checked; re(); };
  $$('[data-fo]').forEach(i => i.onchange = () => { const f = FN.files[+i.dataset.fo]; const v = i.value.trim().replace(/\\/g, '/').replace(/\.\.+\//g, ''); const T = fnTokens(v); if (T.length && !confirm(`바꿀 이름에 아직 ${T.map(t => FT[t.type]).join(', ')}이(가) 보입니다. 그대로 쓸까요?`)) { i.value = f.out; return; } f.custom = v; f.out = v; FN.keyCode = ''; });
  const ti = $('#fnToImg'); if (ti) ti.onclick = e => { e.preventDefault(); showTab('img'); imgAdd(FN.files.filter(f => /\.(jpe?g|png|bmp|webp|gif|tiff?|pdf)$/i.test(f.name)).map(f => f.file)); };
  const td = $('#fnToDcm'); if (td) td.onclick = e => { e.preventDefault(); showTab('dcm'); dcmAdd(FN.files.filter(f => /\.dcm$/i.test(f.name) || !/\.[a-z0-9]{2,5}$/i.test(f.name)).map(f => f.file)); };
  $('#fnGo').onclick = fnExport;
  const k = $('#fnKey'); if (k) k.onclick = fnKeySave;
}
async function fnExport(opt) {
  opt = opt || {}; const A = !!opt.zip; const L = FN.files; const left = L.filter(f => fnTokens(f.out).length);
  if (!A && left.length && !confirm(`바꾼 이름 ${left.length}개에 아직 식별정보로 보이는 글자가 있습니다. 그래도 내려받을까요?`)) return;
  const zip = opt.zip || new JSZip(); const rep = [['새 이름', '찾아 바꾼 항목', '크기(바이트)', '내용 지문(SHA-256 앞 12자)', '품질 점검']]; const hs = [];
  try { for (let i = 0; i < L.length; i++) { const f = L[i]; if (i % 5 === 0) { busy(true, `묶는 중… ${i + 1}/${L.length}`, i / L.length); await tick(); }
      const buf = await f.file.arrayBuffer(); const h = await sha256(buf); hs.push(h); zip.file((A ? opt.out : '결과/') + f.out, buf);
      rep.push([f.out, [...new Set(f.toks.map(t => FT[t.type]))].join(' · ') || '-', f.size, h.slice(0, 12), fnTokens(f.out).length ? '누락 의심 (새 이름에 식별정보)' : '정상']); }
    if (A) zip.file(opt.rep + '기타_파일명보고서.csv', '\ufeff' + rep.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')); else {
    zip.file('처리보고서/파일명보고서.csv', '﻿' + rep.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'));
    zip.file('처리보고서/안내.txt', `파일명 정리 결과 (${new Date().toLocaleString('ko-KR')})\r\n처리자: ${ME.name || ''}\r\n파일 내용은 바뀌지 않았습니다 (지문으로 확인 가능). 원래 이름은 이 보고서에 남기지 않았습니다${FN.keyCode ? ` — 대응표 보관소 ${FN.keyCode}` : ''}.\r\n`);
    busy(true, '압축 중…', 1); const z = await zip.generateAsync({type: 'uint8array', compression: 'STORE'}); download(new Blob([z], {type: 'application/zip'}), `파일명정리_${today()}.zip`); } busy(false);
    logDeid({kind: 'fn', in_hash: await sha256(new TextEncoder().encode(hs.join(''))), out_hash: await sha256(new TextEncoder().encode(L.map(f => f.out).join('|'))), n_rows: L.length, n_cols: 0, before: L.some(f => f.toks.length) ? 'D' : 'A', after: left.length ? 'C' : 'A', purpose: (opt.purpose || ($('#fnPurpose') || {}).value || '').slice(0, 200), summary: {files: L.length, renamed: L.filter(f => f.toks.length).length, rule: FN.rule, ids: FN.ids.size}});
    if (A) return {files: L.length, flags: left.length}; toast('내려받았습니다'); } catch (e) { busy(false); if (A) throw e; toast('오류: ' + e.message, 6000); }
}
function fnKeySave() {
  const L = FN.files; const keep = new Date(); keep.setFullYear(keep.getFullYear() + 3);
  const m = modal(`<h2>${I.key}파일명 대응표를 사이트에 보관</h2><p class="muted">원래 파일 이름 ↔ 새 이름 <b>${L.length}쌍</b>${FN.ids.size ? `과 이름 속 번호 ↔ 가명 번호 <b>${FN.ids.size}쌍</b>` : ''}을 암호화해 보관합니다. 승인받은 사람만 조회할 수 있습니다.</p>
    <label class="fl">자료 이름 <input id="kfT" maxlength="100"></label><label class="fl">보관 기한 <input type="date" id="kfK" value="${keep.toISOString().slice(0, 10)}"></label><div class="bar2"><button class="btn" data-x>취소</button><button class="btn p" id="kfGo">${I.lock}암호화해 보관</button></div>`);
  $('#kfGo', m).onclick = async () => { const t = $('#kfT', m).value.trim(); if (!t) return toast('자료 이름을 넣어 주세요');
    const E = L.map(f => ['파일명', f.out.slice(0, 200), f.path.replace(new RegExp(RX.rrn.source, 'g'), '[주민번호]').slice(0, 250)]).concat([...FN.ids].map(([o, p]) => ['파일명 속 번호', p, o]));
    try { const r = await api('deid', {op: 'key_save', title: t, purpose: ($('#fnPurpose').value || '').trim(), keep_until: $('#kfK', m).value, cols: [{name: '파일명', type: 'file', n: L.length}, {name: '파일명 속 번호', type: 'chart', n: FN.ids.size}], entries: E}); FN.keyCode = r.code; m.close(); toast('보관 번호 ' + r.code); fnDraw(); } catch (e) { toast(e.message, 5000); } };
}

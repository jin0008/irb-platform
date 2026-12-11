/* 작업대: 파일 · 폴더를 한꺼번에 넣으면 형식별로 나눠 한 번에 처리
   - 엑셀 · CSV · TSV → 표 익명화 / 사진 · PDF → 글자 · 얼굴 가리기 / DICOM → 머리글 · 화면 글자 / 그 밖 → 파일명만
   - 한 묶음 안에서는 같은 원래 번호 = 같은 가명 번호 · 같은 날짜 이동 (엑셀 · DICOM · 파일명 공통)
   - 결과는 ZIP 하나: 결과/형식별 폴더 + 처리보고서/ */
'use strict';
const AUTO = {on: false, files: [], pmap: new Map(), smap: new Map(), last: null, keyCode: '',
  opt: {face: 'off', pdfOcr: false, top: 0, vault: true, purpose: '', set: 0}};
window.AUTO = AUTO;
AUTO.pid = k => { k = String(k).trim(); if (!AUTO.pmap.has(k)) AUTO.pmap.set(k, 'P' + String(AUTO.pmap.size + 1).padStart(5, '0')); return AUTO.pmap.get(k); };
AUTO.shift = (k, n) => { k = String(k).trim(); if (!AUTO.smap.has(k)) { let x = 0; n = Math.max(1, n || 30); while (!x) x = rnd(2 * n + 1) - n; AUTO.smap.set(k, x); } return AUTO.smap.get(k); };
const GRP = {
  xl: {t: '표 데이터', s: 'xlsx · xls · csv · tsv', ic: 'sheet', tab: 'xl', how: '열 판별 → 권장 처리(가명 · 범주화 · 날짜 이동 · 글자 속 식별정보 삭제) → 재진단'},
  img: {t: '사진 · PDF', s: 'jpg · png · bmp · webp · pdf', ic: 'image', tab: 'img', how: '글자 인식 · PDF 글자 층 → 이름 · 번호 가리기, 마스킹 설정 자동 적용, 재검사'},
  dcm: {t: 'DICOM', s: '.dcm · 확장자 없는 의료영상', ic: 'dicom', tab: 'dcm', how: '표준 규칙(PS3.15)으로 머리글 정리, 비압축 영상의 화면 글자 지움'},
  etc: {t: '그 밖의 파일', s: '문서 · 압축 · 기타', ic: 'file', tab: 'fn', how: '내용은 그대로, 파일 · 폴더 이름 속 식별정보만 바꿈'}};
async function grpOf(f) {
  const n = f.name.toLowerCase();
  if (/\.(xlsx|xls|xlsm|csv|tsv)$/.test(n)) return 'xl';
  if (/\.(jpe?g|png|bmp|webp|gif|tiff?|pdf)$/.test(n) || /^image\//.test(f.type) || f.type === 'application/pdf') return 'img';
  if (/\.(dcm|dicom)$/.test(n)) return 'dcm';
  if (f.size > 132 && (!/\.[a-z0-9]{1,5}$/.test(n) || /\.(ima|img|\d+)$/.test(n))) { try { const b = new Uint8Array(await f.slice(128, 132).arrayBuffer()); if (String.fromCharCode(...b) === 'DICM') return 'dcm'; } catch (e) {} }
  return 'etc';
}
async function autoAdd(files) {
  tplLoad().catch(() => {});
  const fs = [...files].filter(f => !/^\.|^Thumbs\.db$|^desktop\.ini$/i.test(f.name)); if (!fs.length) return;
  busy(true, '파일 나누는 중…', 0);
  for (let i = 0; i < fs.length; i++) { if (i % 50 === 0) { busy(true, `파일 나누는 중… ${i + 1}/${fs.length}`, i / fs.length); await tick(); }
    const f = fs[i]; const path = f.webkitRelativePath || f.name; if (AUTO.files.some(x => x.path === path && x.f.size === f.size)) continue; AUTO.files.push({f, path, g: await grpOf(f)}); }
  busy(false); AUTO.last = null; homeDraw();
}
const fsz = n => n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';

function homeDraw() {
  const box = $('#tab-home'); const F = AUTO.files; const by = k => F.filter(x => x.g === k); const o = AUTO.opt;
  let h = `<div class="hero"><div><h1>비식별 작업대</h1><p>파일이나 폴더를 통째로 넣으세요. 형식별로 나눠 알맞은 방법으로 한 번에 처리하고, 결과와 보고서를 ZIP 하나로 돌려 드립니다.</p></div>
    <div class="pills"><span>${I.lock} 이 PC 밖으로 안 나감</span><span>${I.key} 같은 환자 = 같은 가명</span><span>${I.shield} 원본은 그대로</span></div></div>`;
  h += `<div class="card"><label class="drop multi big2" id="auDrop"><div class="ic">${IB('upsheet')}</div><b>여기에 파일 · 폴더를 한꺼번에 끌어 놓으세요</b><span class="muted">엑셀 · CSV · 사진 · PDF · DICOM · 그 밖의 파일 섞여 있어도 됩니다</span><input type="file" id="auFile" multiple hidden></label>
    <div class="hrow" style="justify-content:center;margin-top:8px;gap:8px"><label class="btn s">${I.image}폴더째 고르기<input type="file" id="auDir" webkitdirectory multiple hidden></label>${F.length ? '<button class="btn s" id="auClr">비우기</button>' : ''}</div></div>`;
  if (F.length) {
    h += `<div class="card"><div class="hrow"><h2>나눈 결과 — ${fmtN(F.length)}개 · ${fsz(F.reduce((a, x) => a + x.f.size, 0))}</h2><span class="muted sm">분류가 틀리면 아래 목록에서 바꿀 수 있습니다</span></div>
      <div class="ggrid">${Object.entries(GRP).map(([k, g]) => { const L = by(k); return `<div class="gcard ${L.length ? '' : 'off'}"><div class="gi">${IB(g.ic)}</div><div><small>${g.s}</small><b>${g.t} <span>${L.length}</span></b><p>${g.how}</p>${L.length ? `<button class="btn s" data-hand="${k}">직접 검토하며 처리 →</button>` : ''}</div></div>`; }).join('')}</div>
      <details style="margin-top:10px"><summary class="sm">파일 목록 · 분류 바꾸기</summary><div class="tbw" style="max-height:36vh;margin-top:6px"><table class="tb"><tbody>${F.slice(0, 2000).map((x, i) => `<tr><td class="sm">${esc(x.path)}</td><td class="sm nw">${fsz(x.f.size)}</td><td><select data-g="${i}" class="sm">${Object.entries(GRP).map(([k, g]) => `<option value="${k}" ${x.g === k ? 'selected' : ''}>${g.t}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div></details></div>
     <div class="card"><div class="hrow"><h3 style="margin:0">한 번에 처리 설정</h3><div class="spd2">${Object.entries(SPEEDS).map(([k, v]) => `<button data-sp2="${k}" class="${SPEED === k ? 'on' : ''}"><b>${v.t}</b><small>${v.s}</small></button>`).join('')}</div></div>
      <p class="sm muted" style="margin:8px 0">${esc(SPD().d)} <b style="color:var(--ink)">예상 ${estimate({img: by('img').filter(x => !/\.pdf$/i.test(x.f.name)).length, pdfText: by('img').filter(x => /\.pdf$/i.test(x.f.name)).reduce((a, x) => a + Math.max(1, Math.round(x.f.size / 60000)), 0), dcm: by('dcm').length, rows: by('xl').reduce((a, x) => a + x.f.size / 120, 0), etc: by('etc').length})}</b> <span class="muted">(이 PC에서 동시 ${nWorkers()}개 · 한 번 돌리면 이 PC 기준으로 더 정확해집니다)</span></p><div class="opts">
      ${by('img').length || by('dcm').length ? setSelect('auSet', o.set, '마스킹 세트') : ''}
      ${by('img').length ? `<label class="sm">사진 속 얼굴 <select data-ao="face"><option value="off" ${o.face === 'off' ? 'selected' : ''}>찾지 않음</option><option value="all" ${o.face === 'all' ? 'selected' : ''}>얼굴 전체 가리기</option><option value="keepEyes" ${o.face === 'keepEyes' ? 'selected' : ''}>눈 부위는 남기기</option></select></label>` : ''}
      ${F.some(x => /\.pdf$/i.test(x.f.name)) ? `<label class="chk"><input type="checkbox" data-ao="pdfOcr" ${o.pdfOcr ? 'checked' : ''}> PDF도 글자 인식 함께</label>` : ''}
      ${by('dcm').length ? `<label class="sm">DICOM 화면 위쪽 <input type="number" class="opt" data-ao="top" value="${o.top}" min="0" max="50" style="width:60px">% 지우기</label>` : ''}
      <label class="chk"><input type="checkbox" data-ao="vault" ${o.vault && !ME.offline ? 'checked' : ''} ${ME.offline ? 'disabled' : ''}> 가명 번호 대응표를 사이트 보관소에 암호화 보관${ME.offline ? ' (오프라인이라 불가)' : ''}</label></div>
      <div class="note">${I.info}<div>이 묶음 안에서는 <b>같은 병록번호 = 같은 가명 번호 · 같은 날짜 이동</b>이 엑셀 · DICOM · 파일명에 똑같이 적용되어, 처리한 뒤에도 자료끼리 이어 볼 수 있습니다. 자동 처리 결과는 처리보고서의 <b>품질 점검</b>을 꼭 확인하세요. 꼼꼼히 봐야 하는 자료는 ‘직접 검토하며 처리’를 쓰세요.</div></div>
      <div class="bar2"><input id="auPurpose" value="${esc(o.purpose)}" placeholder="사용 목적 (선택 — 예: 근시 코호트 AI 학습)" style="flex:1;min-width:240px"><button class="btn p" id="auGo">${I.shield}모두 자동 처리 · 결과 ZIP</button></div></div>`;
  }
  if (AUTO.last) { const R = AUTO.last; h += `<div class="card"><div class="hrow"><h2>처리 결과</h2><span class="tag ${R.flags ? 't-direct' : 't-pseudo'}">${R.flags ? `품질 점검 확인 ${R.flags}건` : '품질 점검 모두 정상'}</span></div>
      <table class="tb"><thead><tr><th>구분</th><th>파일</th><th>결과</th><th>품질 점검</th></tr></thead><tbody>${R.rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="sm">${esc(r[2])}</td><td>${r[3] ? `<span class="st st-req">${esc(String(r[3]))}건 확인</span>` : '<span class="st st-ok">정상</span>'}</td></tr>`).join('')}</tbody></table>
      <p class="muted sm">${SPEEDS[R.speed].t} 모드 · 걸린 시간 ${R.sec >= 60 ? Math.floor(R.sec / 60) + '분 ' : ''}${R.sec % 60}초. 환자(원래 번호) ${fmtN(R.patients)}명에게 가명 번호를 붙였습니다.${R.key ? ` 대응표 보관 번호 <b>${esc(R.key)}</b>.` : R.patients ? ' 대응표는 보관하지 않았습니다.' : ''} ZIP은 자동으로 내려받았습니다.</p></div>`; }
  h += toolsHtml();
  box.innerHTML = h; homeBind();
}
function toolsHtml() {
  const T = [['xl', 'sheet', '표 데이터', 'Excel · CSV · TSV', '열마다 진단 · 처리 · 재진단'], ['img', 'pdf', 'PDF 문서', 'PDF', '글자 층 · 스캔 쪽 가리기, 다시 만든 PDF'], ['img', 'image', '사진', 'Image', '글자 · 얼굴 가리기, 촬영정보 삭제'], ['dcm', 'dicom', 'DICOM', 'DICOM', '머리글 정리 · 화면 글자'], ['fn', 'file', '파일명', 'File name', '이름 · 번호 · 날짜 바꾸기'], ['img', 'scan', '글자 재검사', 'OCR review', '남은 식별정보 · 검토 완료'], ['tpl', 'copy', '마스킹 설정', 'Templates', '반복 사진의 가릴 위치'], ['vault', 'key', '대응표 보관소', 'Key vault', '승인제 조회 · 기록'], ['log', 'log', '처리 기록', 'Log', '건수 · 방법 · 지문']];
  return `<div class="card"><h3 style="margin-top:0">하나씩 직접 하기</h3><div class="tgrid2">${T.map(([k, ic, t, en, d]) => `<button class="tool" data-go="${k}">${I[ic]}<div><b>${t}</b><small>${en}</small><span>${d}</span></div></button>`).join('')}</div></div>`;
}
function homeBind() {
  const a = $('#auFile'), b = $('#auDir'), dr = $('#auDrop'); a.onchange = () => autoAdd(a.files); b.onchange = () => autoAdd(b.files);
  dr.ondragover = e => { e.preventDefault(); dr.classList.add('over'); }; dr.ondragleave = () => dr.classList.remove('over');
  dr.ondrop = async e => { e.preventDefault(); dr.classList.remove('over'); const items = [...(e.dataTransfer.items || [])]; const ents = items.map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (ents.some(x => x.isDirectory)) { const out = []; const walk = (en, pre) => new Promise(ok => { if (en.isFile) en.file(f => { try { Object.defineProperty(f, 'webkitRelativePath', {value: pre + f.name}); } catch (er) {} out.push(f); ok(); }, () => ok()); else { const rd = en.createReader(); const all = []; const rd1 = () => rd.readEntries(async es => { if (!es.length) { for (const c of all) await walk(c, pre + en.name + '/'); ok(); } else { all.push(...es); rd1(); } }, () => ok()); rd1(); } });
      busy(true, '폴더 읽는 중…'); for (const en of ents) await walk(en, ''); busy(false); autoAdd(out); } else autoAdd(e.dataTransfer.files); };
  const c = $('#auClr'); if (c) c.onclick = () => { AUTO.files = []; AUTO.last = null; homeDraw(); };
  $$('[data-g]').forEach(s => s.onchange = () => { AUTO.files[+s.dataset.g].g = s.value; homeDraw(); });
  $$('[data-ao]').forEach(i => i.onchange = () => { const k = i.dataset.ao; AUTO.opt[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Math.max(0, Math.min(50, +i.value || 0)) : i.value; });
  const p = $('#auPurpose'); if (p) p.onchange = () => { AUTO.opt.purpose = p.value; };
  const st = $('#auSet'); if (st) st.onchange = () => { AUTO.opt.set = +st.value || 0; };
  $$('[data-hand]').forEach(b => b.onclick = () => { const k = b.dataset.hand; const fs = AUTO.files.filter(x => x.g === k).map(x => x.f); showTab(GRP[k].tab);
    if (k === 'xl') { if (fs.length > 1) toast(`표 파일 ${fs.length}개 중 첫 파일을 엽니다. 나머지는 차례로 여세요`, 4500); xlRead(fs[0]); }
    else if (k === 'img') imgAdd(fs); else if (k === 'dcm') dcmAdd(fs); else fnAdd(AUTO.files.filter(x => x.g === k).map(x => x.f)); });
  $$('[data-go]').forEach(b => b.onclick = () => showTab(b.dataset.go));
  $$('[data-sp2]').forEach(b => b.onclick = () => setSpeed(b.dataset.sp2));
  const g = $('#auGo'); if (g) g.onclick = autoRun;
}

async function autoRun() {
  const F = AUTO.files; if (!F.length) return; const by = k => F.filter(x => x.g === k).map(x => x.f);
  if ((IM.items.length || DC.files.length || FN.files.length || XL.rows) && !confirm('다른 화면에서 작업 중인 파일이 있습니다. 자동 처리를 시작하면 그 화면들이 비워집니다. 계속할까요?')) return;
  AUTO.opt.purpose = ($('#auPurpose') || {}).value || AUTO.opt.purpose; const o = AUTO.opt; const purpose = o.purpose.slice(0, 200);
  AUTO.on = true; AUTO.pmap = new Map(); AUTO.smap = new Map();
  const zip = new JSZip(); const rows = []; let flags = 0; const t0 = Date.now();
  try {
    // 1) 표
    const X = by('xl');
    for (let i = 0; i < X.length; i++) { XL.rows = null; XL.logged = 0; busy(true, `표 데이터 ${i + 1}/${X.length}`, 0);
      await xlRead(X[i]); if (!XL.rows) { rows.push(['표 데이터', `DATA_${String(i + 1).padStart(4, '0')}`, '읽지 못함', 1]); flags++; continue; }
      await xlConvert(); const nm = 'DATA_' + String(i + 1).padStart(4, '0');
      const r = await xlDownload({zip, out: '결과/표/', rep: '처리보고서/표/', name: nm, purpose, fmt: XL.fmt === 'xlsx' || !XL.fmt ? 'xlsx' : XL.fmt});
      const fx = r.flags + (/[CD]/.test(r.grade1) ? 1 : 0); rows.push(['표 데이터', nm, `${fmtN(r.rows)}행 · 등급 ${r.grade0} → ${r.grade1}${/[CD]/.test(r.grade1) ? ' (k-익명성 보완 필요)' : ''}`, fx]); flags += fx; }
    // 2) 사진 · PDF
    const M = by('img');
    if (M.length) { Object.assign(IM, {items: [], pdfs: {}, cur: -1, face: o.face, pdfOcr: o.pdfOcr, set: o.set}); await imgAdd(M);
      if (IM.items.length) { await imgScan(true); const r = await imgExport({zip, out: '결과/사진_PDF/', rep: '처리보고서/', purpose});
        rows.push(['사진 · PDF', `${M.length}개 (${IM.items.length}장 · 쪽)`, `재검사 잔여 ${r.residual} · 검토 안 함 ${r.unrev}`, r.flags + r.residual]); flags += r.flags + r.residual; } }
    // 3) DICOM
    const D = by('dcm');
    if (D.length) { Object.assign(DC, {files: [], cur: 0, keyCode: ''}); DC.o.top = o.top; DC.o.set = o.set; await dcmAdd(D);
      if (DC.files.length) { const r = await dcmExport({zip, out: '결과/DICOM/', rep: '처리보고서/', purpose}); rows.push(['DICOM', `${r.files}개`, `환자 ${r.patients}명`, r.flags + (D.length - DC.files.length)]); flags += r.flags + (D.length - DC.files.length); }
      else { rows.push(['DICOM', `${D.length}개`, '읽지 못함', D.length]); flags += D.length; } }
    // 4) 그 밖
    const E = F.filter(x => x.g === 'etc');
    if (E.length) { Object.assign(FN, {files: [], keyCode: '', rule: 'strip'}); for (const x of E) FN.files.push({file: x.f, name: x.f.name, path: x.path, size: x.f.size, custom: ''}); fnPlan();
      const r = await fnExport({zip, out: '결과/기타/', rep: '처리보고서/', purpose}); rows.push(['그 밖의 파일', `${r.files}개`, '이름만 정리 (내용 그대로)', r.flags]); flags += r.flags; }
    // 대응표
    let key = '';
    if (o.vault && !ME.offline && AUTO.pmap.size) { busy(true, '대응표를 암호화해 보관하는 중…', 1);
      try { const r = await api('deid', {op: 'key_save', title: `작업대 일괄 처리 ${new Date().toLocaleString('ko-KR')}`, purpose, cols: [{name: '환자 번호 (표 · DICOM · 파일명 공통)', type: 'chart', n: AUTO.pmap.size}], entries: [...AUTO.pmap].map(([orig, p]) => ['환자 번호', p, orig])}); key = r.code; }
      catch (e) { toast('대응표 보관 실패: ' + e.message, 6000); } }
    const sum = [['구분', '파일', '결과', '품질 점검 확인 건수'], ...rows];
    zip.file('처리보고서/요약.csv', '﻿' + sum.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'));
    zip.file('처리보고서/안내.txt', `비식별 작업대 일괄 처리 (${new Date().toLocaleString('ko-KR')})\r\n처리자: ${ME.name || '(오프라인)'}\r\n처리 속도 ${SPD().t}(${SPD().s}) · 파일 ${F.length}개 · 환자(원래 번호) ${AUTO.pmap.size}명 · 걸린 시간 ${Math.round((Date.now() - t0) / 1000)}초\r\n\r\n결과/표 · 사진_PDF · DICOM · 기타 : 형식별 결과\r\n처리보고서/ : 형식별 보고서와 요약 (원본 값 · 원래 파일명 없음)\r\n\r\n같은 원래 번호는 표 · DICOM · 파일명 어디서든 같은 가명 번호와 같은 날짜 이동을 받았습니다.\r\n대응표: ${key ? '사이트 보관소 ' + key : '보관하지 않음 (가명 번호를 되돌릴 수 없음)'}\r\n원본 파일은 바뀌지 않았습니다.\r\n`);
    busy(true, '압축 중…', 1); const z = await zip.generateAsync({type: 'uint8array', compression: 'STORE'}); download(new Blob([z], {type: 'application/zip'}), `비식별_일괄_${today()}.zip`);
    AUTO.last = {rows, flags, patients: AUTO.pmap.size, key, sec: Math.round((Date.now() - t0) / 1000), speed: SPEED}; toast(flags ? `끝났습니다 · 품질 점검 ${flags}건 확인 필요` : '끝났습니다 · 품질 점검 모두 정상', 5000);
  } catch (e) { toast('자동 처리 오류: ' + e.message, 7000); console.error(e); }
  finally { AUTO.on = false; busy(false); }
  showTab('home'); homeDraw();
}

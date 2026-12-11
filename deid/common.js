/* 익명화 도구 공통: 로그인 확인(포털 토큰), 서버 기록, 화면 도구
   원본 데이터 · 파일명은 서버로 보내지 않는다 */
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmtN = n => (+n || 0).toLocaleString('ko-KR');
const I = {dicom:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="5"/><path d="M12 7v10M7 12h10"/></svg>',file:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15l2 2 4-4"/></svg>',home:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/></svg>',pdf:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><rect x="8" y="12" width="8" height="5" rx="1" fill="currentColor"/></svg>',face:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01M8.5 15a4 4 0 0 0 7 0"/></svg>',scan:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg>',wifi:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.4-1.7M12 20h.01"/></svg>',sheet:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/></svg>',image:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>',log:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',help:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/></svg>',lock:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',info:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',print:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7"/></svg>',key:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M15 8l2 2"/></svg>',down:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',shield:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',search:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',copy:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',upsheet:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6M12 11v8"/></svg>',upimg:'<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="15" height="13" rx="2"/><circle cx="8" cy="10" r="1.5"/><path d="m18 14-4-4-8 8M21 8v10a2 2 0 0 1-2 2H7"/></svg>'};
const IB = k => I[k].replace('class="i"', 'class="i big"');
const ME = {name: '', role: '', ok: false};
let TK = '';
try { TK = sessionStorage.getItem('irb_tk') || ''; } catch (e) {}

async function api(a, data) {
  const r = await fetch('../irb/api.php?a=' + encodeURIComponent(a), {method: 'POST', credentials: 'same-origin',
    headers: {'X-IRB': '1', 'X-IRB-Token': TK, 'Content-Type': 'application/json'}, body: JSON.stringify(data || {})});
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok || !j || j.error) throw new Error((j && j.error) || '서버 오류 (' + r.status + ')');
  return j;
}
function toast(m, ms) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms || 3200); }
function busy(on, msg, pct) { $('#busy').hidden = !on; if (msg != null) $('#busyMsg').textContent = msg; $('#busyBar').style.width = (pct == null ? 0 : Math.round(pct * 100)) + '%'; $('#busyBar').parentNode.style.visibility = pct == null ? 'hidden' : 'visible'; }
const tick = () => new Promise(r => setTimeout(r, 0));
async function sha256(buf) { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
const today = () => { const d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
/* 무작위 정수 (암호학적 난수) */
function rnd(n) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
/* 처리 기록: 오프라인이면 이 PC에 잠시 모았다가(원본 값 없음) 연결되면 보냄 */
function logQ(a) { try { if (a) localStorage.setItem('deid_q', JSON.stringify(a)); return JSON.parse(localStorage.getItem('deid_q') || '[]'); } catch (e) { return []; } }
async function logDeid(o) { o = Object.assign({op: 'log', at_local: new Date().toISOString()}, o); if (ME.offline) { const q = logQ(); q.push(o); logQ(q.slice(-500)); return; } try { await api('deid', o); } catch (e) { const q = logQ(); q.push(o); logQ(q.slice(-500)); } }
async function logFlush() { const q = logQ(); if (!q.length) return; const rest = []; for (const o of q) { try { await api('deid', o); } catch (e) { rest.push(o); } } try { localStorage.setItem('deid_q', JSON.stringify(rest)); } catch (e) {} if (q.length > rest.length) toast(`오프라인 처리 기록 ${q.length - rest.length}건을 서버에 올렸습니다`); }

/* 탭 */
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (!b) return; showTab(b.dataset.tab); });
function showTab(k) { $$('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.tab === k)); $$('.tab').forEach(x => x.classList.toggle('on', x.id === 'tab-' + k)); if (k === 'log') drawLog(); if (k === 'img' && window.imgInit) imgInit(); if (k === 'vault' && window.vaultDraw) vaultDraw(); if (k === 'dcm' && window.dcmDraw && !DC.drawn) { DC.drawn = 1; dcmDraw(); } if (k === 'fn' && window.fnDraw && !FN.drawn) { FN.drawn = 1; fnDraw(); } if (k === 'home') homeDraw(); if (k === 'tpl' && window.tplDraw) tplDraw(); if (k !== 'vault' && window.vaultClear) vaultClear(); try { history.replaceState(null, '', '#' + k); } catch (e) {} }
/* 처리 중인 파일이 있으면 창을 닫기 전에 확인 */
window.addEventListener('beforeunload', e => { if ((window.XL && XL.rows) || (window.IM && IM.items && IM.items.length)) { e.preventDefault(); e.returnValue = ''; } });

/* 로그인 확인 */
(async function () {
  const offline = why => { ME.offline = true; $('#who').innerHTML = `${I.wifi} 오프라인 모드`; document.body.classList.add('off'); $('#offBar').hidden = false; $('#offWhy').textContent = why; };
  if (!navigator.onLine) offline('인터넷 · 서버에 연결되어 있지 않습니다.');
  else if (!TK) { $('#gate').hidden = false; }
  else try { const r = await api('deid', {op: 'ping'}); Object.assign(ME, r, {ok: true}); $('#who').textContent = r.name + (r.dept ? ' · ' + r.dept : ''); logFlush(); }
  catch (e) { if (e instanceof TypeError || /Failed to fetch|NetworkError|Load failed/.test(e.message)) offline('서버에 닿지 않습니다.'); else { $('#gmsg').textContent = e.message.includes('로그인') || e.message.includes('401') ? '로그인이 만료되었습니다. 포털에서 다시 로그인하세요.' : e.message; $('#gate').hidden = false; } }
  $('#gOff').onclick = () => { $('#gate').hidden = true; offline('로그인하지 않고 이 PC 안에서만 씁니다.'); };
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
  const h = (location.hash || '').slice(1) || 'home'; if (['home', 'xl', 'img', 'dcm', 'fn', 'tpl', 'vault', 'log', 'help'].includes(h)) showTab(h);
})();

/* 처리 기록 */
async function drawLog() {
  const box = $('#tab-log'); box.innerHTML = '<div class="card">불러오는 중…</div>';
  try {
    const r = await api('deid', {op: 'list', all: ME.role === 'admin' && drawLog.all ? 1 : 0});
    box.innerHTML = `<div class="card"><div class="hrow"><h2>처리 기록</h2>${ME.role === 'admin' ? `<label class="chk"><input type="checkbox" id="lgAll" ${drawLog.all ? 'checked' : ''}> 기관 전체 보기</label>` : ''}</div>
      <p class="muted">원본 값과 파일명은 남기지 않습니다. 입력 · 결과 파일의 SHA-256 지문으로 어떤 파일을 처리했는지 나중에 대조할 수 있습니다.</p>
      <table class="tb"><thead><tr><th>일시</th>${r.all ? '<th>처리자</th>' : ''}<th>종류</th><th>규모</th><th>등급</th><th>목적</th><th>처리 요약</th><th>입력 → 결과 지문</th></tr></thead><tbody>
      ${r.items.map(x => `<tr><td class="nw">${esc(x.at)}</td>${r.all ? `<td>${esc(x.user || '')}<div class="muted">${esc(x.dept || '')}</div></td>` : ''}<td>${{img: '사진 · PDF', xlsx: '엑셀', dcm: 'DICOM', fn: '파일명'}[x.kind] || x.kind}</td><td class="nw">${x.kind === 'img' ? fmtN(x.rows) + '장' + (x.cols ? ` (PDF ${x.cols})` : '') : x.kind === 'dcm' ? fmtN(x.rows) + '개 · 환자 ' + fmtN(x.cols) : x.kind === 'fn' ? fmtN(x.rows) + '개' : fmtN(x.rows) + '행 × ' + fmtN(x.cols) + '열'}</td>
        <td class="nw"><span class="gd g${esc(x.before)}">${esc(x.before || '-')}</span> → <span class="gd g${esc(x.after)}">${esc(x.after || '-')}</span></td><td>${esc(x.purpose || '')}</td>
        <td class="sm">${esc(sumText(x))}</td><td class="mono sm">${esc((x.inHash || '').slice(0, 12))}… → ${esc((x.outHash || '').slice(0, 12))}…</td></tr>`).join('') || `<tr><td colspan="8" class="empty">아직 기록이 없습니다</td></tr>`}</tbody></table></div>`;
    const c = $('#lgAll'); if (c) c.onchange = () => { drawLog.all = c.checked; drawLog(); };
  } catch (e) { box.innerHTML = `<div class="card">${esc(e.message)}</div>`; }
}
function sumText(x) { const s = x.summary || {}; if (x.kind === 'img') return `가림 ${fmtN(s.boxes)}곳 · 글자 ${fmtN(s.auto)} / 얼굴 ${fmtN(s.face || 0)} / 설정 ${fmtN(s.tpl || 0)} / 직접 ${fmtN(s.manual)} · 재검사 잔여 ${fmtN(s.residual)}${s.flags ? ' · 품질 점검 ' + s.flags : ''}`; if (x.kind === 'dcm') return `날짜 ${s.date === 'shift' ? '이동' : s.date} · UID ${s.uid ? '새로' : '유지'} · 사설 태그 ${s.priv ? '삭제' : '유지'} · 화면 글자 지움 ${fmtN(s.masked)}${s.flags ? ' · 품질 점검 ' + s.flags : ''}`; if (x.kind === 'fn') return `${s.rule === 'seq' ? '일련번호' : '식별 부분 바꾸기'} · 바뀐 이름 ${fmtN(s.renamed)} · 가명 번호 ${fmtN(s.ids)}`; return Object.entries(s.methods || {}).map(([k, v]) => k + ' ' + v).join(' · '); }

/* 대화상자 */
function modal(html, wide) {
  const w = document.createElement('div'); w.className = 'mdl'; w.innerHTML = `<div class="mbox${wide ? ' wide' : ''}">${html}</div>`; document.body.appendChild(w);
  w.close = () => w.remove(); w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-x]')) w.close(); });
  setTimeout(() => { const f = w.querySelector('input,select,textarea'); if (f) f.focus(); }, 30); return w;
}
const plusDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };


/* 처리 속도: 빠름(필수만) · 표준 · 정밀 — 모든 도구가 함께 씀 */
const SPEEDS = {
  fast: {t: '빠름', s: '필수만', d: '사진은 위 · 아래 가장자리(이름 · 번호가 주로 찍히는 곳)만 읽고, 마스킹 설정 · 촬영정보 삭제 · 파일명 정리를 합니다. 재검사도 가장자리만. 장비 캡처처럼 위치가 일정한 사진에 알맞습니다.', ocrMax: 1400, band: true, invert: false, verify: 'band', pdfOcr: false, cost: {img: 1.2, pdf: .3, pdfOcr: 1.2}},
  std: {t: '표준', s: '권장', d: '사진 전체를 읽어 이름 · 번호 · 주민번호 · 연락처를 찾고, 가린 뒤 한 번 더 빠르게 재검사합니다.', ocrMax: 2000, band: false, invert: false, verify: 'quick', pdfOcr: false, cost: {img: 4, pdf: .3, pdfOcr: 4}},
  deep: {t: '정밀', s: '꼼꼼히', d: '고해상도로 두 번 읽고(어두운 바탕의 밝은 글자까지), PDF도 글자 인식을 함께 하며, 재검사도 전체를 정밀하게 합니다. 표의 메모 속 숫자 · 날짜, DICOM 설명문까지 지웁니다.', ocrMax: 2600, band: false, invert: true, verify: 'full', pdfOcr: true, cost: {img: 11, pdf: 4, pdfOcr: 9}}};
let SPEED = 'std'; try { SPEED = localStorage.getItem('deid_speed') || 'std'; } catch (e) {} if (!SPEEDS[SPEED]) SPEED = 'std';
const SPD = () => SPEEDS[SPEED];
const nWorkers = () => Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 4) / 2)));
function speedApply() {
  const deep = SPEED === 'deep';
  if (window.XL) { XL.scrubDigits = deep; XL.scrubDates = deep; }
  if (window.DC) DC.o.desc = deep ? 'drop' : 'scrub';
}
function setSpeed(k) { if (!SPEEDS[k]) return; SPEED = k; try { localStorage.setItem('deid_speed', k); } catch (e) {} speedApply(); speedBar(); toast(`처리 속도: ${SPEEDS[k].t} — ${SPEEDS[k].s}`);
  const on = ($('.tab.on') || {}).id; if (on === 'tab-home' && window.homeDraw) homeDraw(); if (on === 'tab-img' && window.imgDraw) imgDraw(); if (on === 'tab-dcm' && window.dcmDraw) dcmDraw(); if (on === 'tab-xl' && window.xlDraw && window.XL && XL.step === 3) xlDraw(); }
function speedBar() { const b = $('#speed'); if (!b) return; b.innerHTML = `<span class="sm muted">처리 속도</span>${Object.entries(SPEEDS).map(([k, v]) => `<button data-sp="${k}" class="${SPEED === k ? 'on' : ''}" title="${esc(v.d)}">${v.t}<small>${v.s}</small></button>`).join('')}`; $$('[data-sp]', b).forEach(x => x.onclick = () => setSpeed(x.dataset.sp)); }
/* 예상 시간: 이 PC에서 잰 값이 있으면 그걸로 */
function calib(kind, sec) { try { const k = 'deid_cal_' + SPEED + '_' + kind; const o = +localStorage.getItem(k) || sec; localStorage.setItem(k, String(o * .6 + sec * .4)); } catch (e) {} }
function costOf(kind) { try { const v = +localStorage.getItem('deid_cal_' + SPEED + '_' + kind); if (v) return v; } catch (e) {} return SPD().cost[kind]; }
function estimate(n) { const s = Math.round(((n.img || 0) * costOf('img') + (n.pdfScan || 0) * costOf('pdfOcr') + (n.pdfText || 0) * (SPD().pdfOcr ? costOf('pdfOcr') : costOf('pdf'))) / nWorkers() + (n.dcm || 0) * .05 + (n.rows || 0) / 20000 + (n.etc || 0) * .02);
  return s < 5 ? '몇 초' : s < 60 ? `약 ${Math.ceil(s / 5) * 5}초` : `약 ${Math.floor(s / 60)}분${s % 60 >= 15 ? ' ' + Math.round(s % 60 / 15) * 15 + '초' : ''}`; }
document.addEventListener('DOMContentLoaded', () => { speedBar(); speedApply(); });

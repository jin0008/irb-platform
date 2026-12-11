/* 엑셀 익명화: ① 파일 → ② 익명화 진단 → ③ 처리 방법 → ④ 변환 · 재진단 · 내려받기
   모든 처리는 브라우저 메모리에서만. 원본 값은 어디에도 보내지 않음 */
'use strict';
const XL = {step: 1, file: null, inHash: '', wb: null, sheet: '', hdr: 0, raw: null, rows: null, head: [], cols: [], diag: null, out: null, outDiag: null, map: null, k: 5};
window.XL = XL;
/* 열 유형: cls = direct(직접식별) · quasi(준식별) · text(자유 텍스트) · gen(일반) */
const TY = {
  name: ['환자 이름', 'direct'], rrn: ['주민등록번호', 'direct'], chart: ['병록번호 · 환자번호', 'direct'], phone: ['전화번호', 'direct'], email: ['이메일', 'direct'],
  addr: ['주소', 'direct'], idx: ['기타 고유번호 (보험 · 카드 · 기기 등)', 'direct'],
  birth: ['생년월일', 'quasi'], date: ['날짜 (방문 · 검사 · 수술일)', 'quasi'], age: ['나이', 'quasi'], sex: ['성별', 'quasi'], zip: ['우편번호', 'quasi'], staff: ['의료진 이름', 'quasi'], region: ['지역 (시 · 도)', 'quasi'],
  text: ['자유 텍스트 (메모 · 소견)', 'text'], gen: ['일반 (진단 · 검사값 등)', 'gen']};
const MT = {
  keep: '그대로 두기', drop: '열 삭제', pseudo: '가명 번호로 바꾸기 (P00001)', hash: '해시값으로 바꾸기 (결합용)', mask: '일부 가리기 (홍*동)',
  year: '연도만 남기기', ym: '연 · 월만 남기기', shift: '날짜 이동 (환자별 무작위)', agegrp: '연령대로 (생년월일 → 5세 구간)',
  age5: '5세 구간 (90세 이상 묶음)', age10: '10세 구간 (90세 이상 묶음)', region1: '시 · 도까지만', region2: '시 · 군 · 구까지만', zip3: '앞 3자리만',
  scrub: '글자 속 식별정보 지우기', rare: '드문 값 묶기 (기타)'};
const MT_FOR = {
  name: ['drop', 'pseudo', 'hash', 'mask', 'keep'], rrn: ['drop', 'mask', 'hash', 'keep'], chart: ['pseudo', 'hash', 'drop', 'mask', 'keep'], phone: ['drop', 'mask', 'keep'], email: ['drop', 'mask', 'keep'],
  addr: ['region1', 'region2', 'drop', 'keep'], idx: ['drop', 'pseudo', 'hash', 'mask', 'keep'],
  birth: ['year', 'agegrp', 'ym', 'shift', 'drop', 'keep'], date: ['shift', 'ym', 'year', 'drop', 'keep'], age: ['age5', 'age10', 'keep', 'drop'], sex: ['keep', 'drop'],
  zip: ['zip3', 'drop', 'keep'], staff: ['drop', 'pseudo', 'keep'], region: ['keep', 'rare', 'drop'], text: ['scrub', 'drop', 'keep'], gen: ['keep', 'rare', 'scrub', 'drop']};
const MT_DEF = {name: 'drop', rrn: 'drop', chart: 'pseudo', phone: 'drop', email: 'drop', addr: 'region1', idx: 'drop', birth: 'year', date: 'shift', age: 'age5', sex: 'keep', zip: 'zip3', staff: 'drop', region: 'keep', text: 'scrub', gen: 'keep'};

/* ---------- 패턴 ---------- */
const RX = {
  rrn: /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?[-–]?\s?[1-8](?:\d{6}|\*{6})(?!\d)/,
  phone: /(?<!\d)(?:01[016789]|0[2-6]\d?)[-.\s)]?\d{3,4}[-.\s]?\d{4}(?!\d)/,
  email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/,
  digits: /(?<![\d.])\d{6,10}(?![\d.])/
};
const SURN = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예봉경사부';
const isKName = s => /^[가-힣]{2,4}$/.test(s) && SURN.includes(s[0]) && !/(과|병|증|염|약|술|사|원|실|팀|군|구|시|도|동|기|성|형|급|차|번|안|목)$/.test(s);
const H = (h, re) => re.test(String(h || '').replace(/\s/g, ''));
const str = v => v == null ? '' : v instanceof Date ? isNaN(v) ? '' : fmtDate(v) : String(v).trim();
const fmtDate = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function toDate(v) {
  if (v instanceof Date) return isNaN(v) ? null : v;
  const s = String(v == null ? '' : v).trim(); let m;
  if ((m = s.match(/^(\d{4})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})일?(?:[ T].*)?$/))) { const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d : null; }
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/)) && +m[1] > 1900 && +m[1] < 2100) { const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d : null; }
  return null;
}

/* ---------- 열 유형 자동 판별 ---------- */
function detect(head, vals) {
  const V = vals.map(str).filter(Boolean); const n = V.length || 1; const uniq = new Set(V).size / n;
  const share = f => V.filter(f).length / n; const avgLen = V.reduce((a, b) => a + b.length, 0) / n;
  const r = (t, why, conf) => ({type: t, why, conf: conf || 0.9});
  if (!V.length) return r('gen', '빈 열', 0.3);
  if (share(v => RX.rrn.test(v)) >= 0.3) return r('rrn', '주민번호 형식 ' + Math.round(share(v => RX.rrn.test(v)) * 100) + '%');
  if (H(head, /주민|rrn|ssn/i)) return r('rrn', '제목: ' + head);
  if (H(head, /등록번호|병록|차트|환자번호|환자ID|병원번호|MRN|PtNo|PatientID|PID|^ID$|^No\.?ID/i)) return r('chart', '제목: ' + head);
  if (H(head, /환자명|^이름$|^성명$|환자이름|^name$|patientname|수진자/i)) return r('name', '제목: ' + head);
  if (H(head, /의사|주치의|담당|간호사|검사자|판독의|처방의|기록자|작성자|doctor|physician|nurse/i) && share(isKName) >= 0.4) return r('staff', '제목 + 이름 형식');
  if (H(head, /전화|연락처|휴대|핸드폰|phone|mobile|tel/i) || share(v => RX.phone.test(v)) >= 0.4) return r('phone', H(head, /전화|연락처|휴대|핸드폰|phone|mobile|tel/i) ? '제목: ' + head : '전화번호 형식');
  if (H(head, /메일|email/i) || share(v => RX.email.test(v)) >= 0.4) return r('email', '이메일 형식');
  if (H(head, /보험|카드|계좌|여권|면허|외국인|IP주소|기기번호|일련번호|serial|account/i)) return r('idx', '제목: ' + head);
  if (H(head, /우편|zip|postal/i)) return r('zip', '제목: ' + head);
  if (H(head, /주소|address|거주|주거지/i)) return r('addr', '제목: ' + head);
  if (H(head, /^(시도|시군구|지역|거주지역|region|city)$/i)) return r('region', '제목: ' + head);
  if (H(head, /생년|생일|출생|birth|dob/i)) return r('birth', '제목: ' + head);
  if (H(head, /성별|^sex$|gender|남녀/i)) return r('sex', '제목: ' + head);
  if (H(head, /^(나이|연령|만나이|age)/i) && share(v => /^\d{1,3}(\.\d+)?(세)?$/.test(v)) >= 0.7) return r('age', '제목: ' + head);
  const ds = vals.filter(v => str(v)).map(toDate).filter(Boolean).length / n;
  if (ds >= 0.6) return r('date', '날짜 ' + Math.round(ds * 100) + '%');
  if (share(isKName) >= 0.6 && uniq >= 0.3 && avgLen <= 4) return r('name', '한글 이름 형식 ' + Math.round(share(isKName) * 100) + '%', 0.7);
  if (share(v => /^[A-Za-z]?\d{6,10}$/.test(v)) >= 0.8 && uniq >= 0.5) return r('chart', '6–10자리 번호 · 고유값 ' + Math.round(uniq * 100) + '%', 0.6);
  if (share(v => /(특별시|광역시|도|시)\s?\S+(시|군|구)/.test(v)) >= 0.5) return r('addr', '주소 형식', 0.7);
  if (H(head, /메모|비고|소견|경과|기록|내용|note|comment|remark|판독|history|주호소|증상|소감|사유|설명/i) || avgLen >= 18) return r('text', H(head, /메모|비고|소견|경과|기록|내용|note|comment|remark|판독|history/i) ? '제목: ' + head : '긴 글 (평균 ' + Math.round(avgLen) + '자)', 0.7);
  return r('gen', '', 0.5);
}

/* ---------- 파일 읽기 ---------- */
async function xlRead(f) {
  if (f.size > 80 * 1048576) return toast('80MB 이하 파일만 처리할 수 있습니다');
  busy(true, '파일 읽는 중…');
  try {
    const buf = await f.arrayBuffer(); XL.inHash = await sha256(buf);
    let wb;
    XL.fmt = /\.tsv$/i.test(f.name) ? 'tsv' : /\.(csv|txt)$/i.test(f.name) ? 'csv' : 'xlsx';
    if (XL.fmt !== 'xlsx') {
      let txt; try { txt = new TextDecoder('utf-8', {fatal: true}).decode(buf); } catch (e) { txt = new TextDecoder('euc-kr').decode(buf); }
      txt = txt.replace(/^\ufeff/, '');
      if (XL.fmt === 'tsv' || (/\.txt$/i.test(f.name) && txt.split('\n', 5).every(l => !l.trim() || l.includes('\t')))) { XL.fmt = 'tsv'; const aoa = txt.split(/\r?\n/).filter((l, i, a) => l.length || i < a.length - 1).map(l => l.split('\t')); wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1'); }
      else wb = XLSX.read(txt.replace(/^﻿/, ''), {type: 'string', cellDates: true, raw: false});
    } else wb = XLSX.read(buf, {type: 'array', cellDates: true});
    Object.assign(XL, {file: {name: f.name, size: f.size}, wb, sheet: wb.SheetNames[0], out: null, outDiag: null, map: null});
    xlSheet(XL.sheet);
  } catch (e) { toast('파일을 읽지 못했습니다: ' + e.message); }
  busy(false);
}
function xlSheet(name) {
  XL.sheet = name; const ws = XL.wb.Sheets[name];
  XL.raw = XLSX.utils.sheet_to_json(ws, {header: 1, raw: true, defval: '', blankrows: false});
  // 제목 행: 앞 10줄 중 글자 칸이 가장 많은 줄
  let best = 0, bs = -1; XL.raw.slice(0, 10).forEach((r, i) => { const s = r.filter(v => typeof v === 'string' && v.trim() && !/^\d+$/.test(v.trim())).length; if (s > bs) { bs = s; best = i; } });
  xlHeader(best);
}
function xlHeader(i) {
  XL.hdr = i; const W = Math.max(0, ...XL.raw.slice(i, i + 200).map(r => r.length));
  XL.head = Array.from({length: W}, (_, c) => str(XL.raw[i][c]) || ('열' + (c + 1)));
  XL.rows = XL.raw.slice(i + 1).filter(r => r.some(v => str(v) !== ''));
  XL.cols = XL.head.map((h, c) => { const vals = XL.rows.slice(0, 2000).map(r => r[c]); const d = detect(h, vals); return {i: c, name: h, type: d.type, why: d.why, conf: d.conf, auto: d.type, method: MT_DEF[d.type], qi: TY[d.type][1] === 'quasi' && d.type !== 'date' && d.type !== 'staff', opt: {}}; });
  XL.diag = diagnose(XL.rows, XL.cols, false); XL.step = 2; XL.out = null; xlDraw();
}

/* ---------- 진단 ---------- */
function diagnose(rows, cols, after) {
  const N = rows.length; const res = {n: N, directCols: [], textHits: 0, textHitCells: [], qi: [], kmin: N, uniq: 0, lt5: 0, avgRisk: 0, rare: [], exactDates: [], masked: [], checks: []};
  const names = new Set(); cols.forEach(c => { if (c.type === 'name' && !(after && c.done)) rows.forEach(r => { const v = str(r[c.i]); if (v.length >= 2) names.add(v); }); });
  const nameRe = names.size ? new RegExp([...names].sort((a, b) => b.length - a.length).slice(0, 3000).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')) : null;
  cols.forEach(c => {
    const cls = after ? c.acls : TY[c.type][1]; const filled = rows.filter(r => str(r[c.i]) !== '').length;
    if (!filled) return;
    if (cls === 'direct') res.directCols.push(c.name);
    if (cls === 'masked') res.masked.push(c.name);
    if (cls === 'text' || cls === 'gen') rows.forEach((r, ri) => { const v = str(r[c.i]).replace(/\[(이름|번호|전화|이메일|주민번호|날짜)\]/g, ' '); if (!v || v.length < 2) return; if (RX.rrn.test(v) || RX.phone.test(v) || RX.email.test(v) || (cls === 'text' && /(환자명|성명|이름|등록번호|병록번호)\s*[:：]?\s*\S/.test(v)) || (cls === 'text' && nameRe && nameRe.test(v))) { res.textHits++; if (res.textHitCells.length < 30) res.textHitCells.push([ri, c.i]); } });
    if ((c.type === 'date' || c.type === 'birth') && cls !== 'masked' && !(after && ['year', 'ym', 'agegrp', 'shift'].includes(c.method))) { const ex = rows.filter(r => toDate(r[c.i])).length; if (ex / filled > 0.5) res.exactDates.push(c.name); }
    if ((cls === 'gen' || cls === 'quasi') && !['date', 'birth', 'age'].includes(c.type)) { const cnt = new Map(); rows.forEach(r => { const v = str(r[c.i]); if (v) cnt.set(v, (cnt.get(v) || 0) + 1); }); const distinct = cnt.size; if (distinct > 1 && distinct <= filled * 0.5 && distinct < 500) { const rare = [...cnt.values()].filter(x => x < 3).length; if (rare) res.rare.push({col: c.name, n: rare}); } }
  });
  const Q = cols.filter(c => c.qi && !(after && c.method === 'drop')); res.qi = Q.map(c => c.name);
  if (Q.length && N) {
    const key = r => Q.map(c => str(r[c.i])).join('\u0001');
    const g = new Map(); rows.forEach(r => { const k = key(r); g.set(k, (g.get(k) || 0) + 1); });
    let kmin = Infinity, u = 0, lt5 = 0, risk = 0; rows.forEach(r => { const k = g.get(key(r)); if (k < kmin) kmin = k; if (k === 1) u++; if (k < 5) lt5++; risk += 1 / k; });
    Object.assign(res, {kmin, uniq: u, lt5, avgRisk: risk / N, groups: g.size});
    if (Q.length > 1 && kmin < 5) res.tips = Q.map(q => { const Q2 = Q.filter(x => x !== q); const g2 = new Map(); rows.forEach(r => { const k = Q2.map(c => str(r[c.i])).join('\u0001'); g2.set(k, (g2.get(k) || 0) + 1); }); let m = Infinity; g2.forEach(v => { if (v < m) m = v; }); return {col: q.name, k: m}; }).sort((a, b) => b.k - a.k);
  } else Object.assign(res, {kmin: N, avgRisk: N ? 1 / N : 0, groups: 1});
  // 등급
  const C = res.checks;
  C.push([res.directCols.length ? 'no' : 'ok', res.directCols.length ? `직접식별 열 ${res.directCols.length}개 남음: ${res.directCols.join(', ')}` : '직접식별 열 없음 (이름 · 번호 · 연락처 · 주소)']);
  C.push([res.textHits ? 'no' : 'ok', res.textHits ? `글자 속 식별정보 ${fmtN(res.textHits)}칸 (주민번호 · 전화 · 이메일 · 환자 이름 등)` : '메모 · 소견 글자 속 식별정보 없음']);
  if (res.masked.length) C.push(['wa', `일부만 가린 열 ${res.masked.length}개 (${res.masked.join(', ')}) — 다른 정보와 합치면 알아볼 수 있음`]);
  C.push([!Q.length ? 'wa' : res.kmin >= 5 ? 'ok' : res.kmin >= 2 ? 'wa' : 'no', !Q.length ? '준식별자(나이 · 성별 · 지역 등)를 고르지 않아 k-익명성을 계산하지 않았습니다' : `k-익명성 최소 k = ${res.kmin} (같은 조합인 사람이 최소 ${res.kmin}명) · 유일한 기록 ${fmtN(res.uniq)}건`]);
  if (res.tips && res.tips[0].k > res.kmin) C.push(['wa', `준식별자 조정 효과: ${res.tips.slice(0, 3).map(t => `‘${t.col}’ 빼면 k=${t.k}`).join(' · ')} — 범주를 넓히거나(예: 10세 구간), k 미만 기록 빼기를 쓰세요`]);
  if (res.exactDates.length) C.push(['wa', `정확한 날짜가 남은 열: ${res.exactDates.join(', ')} — 날짜 이동 · 연월로 바꾸기 권장`]);
  if (res.rare.length) C.push(['wa', `드문 값(2건 이하)이 있는 열: ${res.rare.slice(0, 6).map(x => x.col + ' ' + x.n + '개').join(', ')} — 희귀질환 · 소수 집단은 재식별 단서`]);
  res.grade = res.directCols.length || res.textHits ? 'D' : (Q.length && res.kmin < 2) ? 'C' : (res.masked.length || (Q.length && res.kmin < 5) || res.exactDates.length) ? 'B' : 'A';
  if (res.grade === 'A' && res.rare.length) res.grade = 'B';
  return res;
}
const GRADE = {A: ['적정', '직접식별자 없음 · k ≥ 5'], B: ['양호', '직접식별자 없음 · 보완 권장 사항 있음'], C: ['주의', '유일한 조합의 기록이 있음'], D: ['위험', '직접식별정보가 남아 있음']};
function gradeBox(d, t) { return `<div class="gradebox g${d.grade}"><div class="sm" style="opacity:.85">${t || ''}</div><div class="g">${d.grade}</div><div class="gl">${GRADE[d.grade][0]}</div><small>${GRADE[d.grade][1]}</small></div>`; }
function metrics(d) { return `<div class="metrics"><div><small>직접식별 열</small><b>${d.directCols.length}</b></div><div><small>글자 속 식별정보</small><b>${fmtN(d.textHits)}</b><small>칸</small></div><div><small>최소 k · 유일 기록</small><b>${d.qi.length ? d.kmin : '–'}</b><small>${d.qi.length ? '유일 ' + fmtN(d.uniq) + '건 (' + (d.n ? Math.round(d.uniq / d.n * 1000) / 10 : 0) + '%)' : '준식별자 없음'}</small></div><div><small>평균 재식별 위험</small><b>${d.qi.length ? (d.avgRisk * 100).toFixed(1) + '%' : '–'}</b><small>기록당 1/k 평균</small></div></div>`; }

/* ---------- 변환 ---------- */
const keyCol = () => XL.cols.find(c => c.type === 'chart' && c.method !== 'keep') || XL.cols.find(c => c.type === 'chart') || XL.cols.find(c => c.type === 'name') || XL.cols.find(c => c.type === 'rrn');
function maskStr(type, v) {
  const s = str(v); if (!s) return '';
  if (type === 'rrn') return s.replace(/(\d{6})\s?[-–]?\s?(\d)\d{6}/, '$1-$2******');
  if (type === 'phone') return s.replace(/(\d{2,3})([-.\s)]?)(\d{3,4})([-.\s]?)(\d{4})/, (m, a, b, c, d2, e) => a + b + '*'.repeat(c.length) + d2 + e);
  if (type === 'email') return s.replace(/^(.)[^@]*(@.*)$/, '$1***$2');
  if (type === 'name' || type === 'staff') return s.length <= 2 ? s[0] + '*' : s[0] + '*'.repeat(s.length - 2) + s[s.length - 1];
  if (s.length <= 4) return s[0] + '*'.repeat(s.length - 1);
  return s.slice(0, 2) + '*'.repeat(s.length - 4) + s.slice(-2);
}
function region(v, lv) {
  const t = str(v).split(/\s+/).filter(Boolean); if (!t.length) return '';
  const short = x => x.replace(/특별자치시|특별자치도|특별시|광역시/, '').replace(/^(충청|전라|경상)(남|북)도$/, (m, a, b) => ({충청: '충', 전라: '전', 경상: '경'}[a]) + b).replace(/^(경기|강원|제주)도$/, '$1');
  return lv === 1 ? short(t[0]) : short(t[0]) + (t[1] ? ' ' + t[1] : '');
}
function ageNum(v) { const m = str(v).match(/^(\d{1,3})(\.\d+)?/); return m ? +m[1] : null; }
function ageGrp(a, w) { if (a == null) return ''; if (a >= 90) return '90+'; const lo = Math.floor(a / w) * w; return lo + '–' + (lo + w - 1); }
async function hmac(keyRaw, v) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(keyRaw), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']); const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(v)); return [...new Uint8Array(s)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''); }
function scrubber(names, opt) {
  const nameRe = names.size ? new RegExp([...names].sort((a, b) => b.length - a.length).slice(0, 5000).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g') : null;
  return s => { let t = str(s); if (!t) return t;
    t = t.replace(new RegExp(RX.rrn.source, 'g'), '[주민번호]').replace(new RegExp(RX.email.source, 'g'), '[이메일]').replace(new RegExp(RX.phone.source, 'g'), '[전화]');
    t = t.replace(/(환자명|성명|이름)(\s*[:：]?\s*)([가-힣]{2,4})/g, '$1$2[이름]').replace(/(보호자|주치의|담당의)(\s*[:：]\s*)([가-힣]{2,4})/g, '$1$2[이름]').replace(/(등록번호|병록번호|환자번호|차트번호|ID)(\s*[:：#]?\s*)([A-Za-z]?\d{4,12})/gi, '$1$2[번호]');
    if (nameRe) t = t.replace(nameRe, '[이름]');
    if (opt.digits) t = t.replace(new RegExp(RX.digits.source, 'g'), '[번호]');
    if (opt.dates) t = t.replace(/\b(19|20)\d{2}[-./년]\s?\d{1,2}[-./월]\s?\d{1,2}일?/g, '[날짜]');
    return t; };
}
async function xlConvert() {
  busy(true, '익명화하는 중…', 0); await tick();
  const C = XL.cols, R = XL.rows; const kc = keyCol(); const N = R.length;
  const keyOf = r => kc ? str(r[kc.i]) : '';
  // 가명 번호 · 날짜 이동량 (같은 환자 = 같은 값)
  const pseudoMaps = {}; const shift = new Map(); const sd = Math.max(1, +XL.shiftDays || 30);
  const hkey = (XL.hkey || '').trim() || [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const names = new Set(); C.filter(c => c.type === 'name' || c.type === 'staff').forEach(c => R.forEach(r => { const v = str(r[c.i]); if (v.length >= 2) names.add(v); }));
  const scrub = scrubber(names, {digits: !!XL.scrubDigits, dates: !!XL.scrubDates});
  const rareSets = {}; C.filter(c => c.method === 'rare').forEach(c => { const cnt = new Map(); R.forEach(r => { const v = str(r[c.i]); if (v) cnt.set(v, (cnt.get(v) || 0) + 1); }); rareSets[c.i] = new Set([...cnt].filter(([, n]) => n < XL.k).map(x => x[0])); });
  const hcache = new Map();
  for (const c of C) if (c.method === 'hash') { for (const r of R) { const v = str(r[c.i]); if (v && !hcache.has(c.i + '|' + v)) hcache.set(c.i + '|' + v, await hmac(hkey, v)); } }
  const keep = C.filter(c => c.method !== 'drop');
  const out = []; const changed = [];
  for (let ri = 0; ri < N; ri++) {
    if (ri % 2000 === 0) { busy(true, `익명화하는 중… ${fmtN(ri)}/${fmtN(N)}행`, ri / N); await tick(); }
    const r = R[ri]; const o = []; const ch = [];
    for (const c of keep) {
      const v = r[c.i]; const s = str(v); let w = v;
      if (s !== '') switch (c.method) {
        case 'pseudo': { if (window.AUTO && AUTO.on && ['chart', 'idx'].includes(c.type)) { w = AUTO.pid(s); break; } const m = pseudoMaps[c.i] = pseudoMaps[c.i] || new Map(); if (!m.has(s)) m.set(s, (c.opt.prefix || (c.type === 'staff' ? 'D' : 'P')) + String(m.size + 1).padStart(Math.max(5, String(N).length), '0')); w = m.get(s); break; }
        case 'hash': w = hcache.get(c.i + '|' + s); break;
        case 'mask': w = maskStr(c.type, s); break;
        case 'year': { const d = toDate(v); w = d ? d.getFullYear() : (s.match(/(19|20)\d{2}/) || [''])[0]; break; }
        case 'ym': { const d = toDate(v); w = d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') : s.slice(0, 7); break; }
        case 'agegrp': { const d = toDate(v); w = d ? ageGrp(new Date().getFullYear() - d.getFullYear(), 5) : ''; break; }
        case 'shift': { const d = toDate(v); if (!d) { w = ''; break; } const k = keyOf(r) || ('row' + ri); if (!shift.has(k)) { let x = 0; if (window.AUTO && AUTO.on && keyOf(r)) x = AUTO.shift(k, sd); while (!x) x = rnd(2 * sd + 1) - sd; shift.set(k, x); } const nd = new Date(d); nd.setDate(nd.getDate() + shift.get(k)); w = nd; break; }
        case 'age5': w = ageGrp(ageNum(v), 5); break;
        case 'age10': w = ageGrp(ageNum(v), 10); break;
        case 'region1': w = region(v, 1); break;
        case 'region2': w = region(v, 2); break;
        case 'zip3': w = s.replace(/\D/g, '').slice(0, 3); break;
        case 'scrub': w = scrub(s); break;
        case 'rare': w = rareSets[c.i].has(s) ? '기타' : v; break;
      }
      o.push(w); ch.push(str(w) !== s);
    }
    out.push(o); changed.push(ch);
  }
  // 변환 뒤 열 정보 (진단용)
  let sup = 0;
  const ocols = keep.map((c, j) => Object.assign({}, c, {i: j, done: true, qi: c.qi || (c.type === 'addr' && /^region/.test(c.method)), acls: ['pseudo', 'hash'].includes(c.method) ? 'pseudo' : c.method === 'mask' ? 'masked' : c.method === 'scrub' ? 'text' : c.method === 'keep' ? TY[c.type][1] : (TY[c.type][1] === 'direct' ? 'gen' : TY[c.type][1])}));
  if (XL.suppress) { const Q = ocols.filter(c => c.qi); if (Q.length) { const key = r => Q.map(c => str(r[c.i])).join('\u0001'); const g = new Map(); out.forEach(r => { const k = key(r); g.set(k, (g.get(k) || 0) + 1); }); for (let i = out.length - 1; i >= 0; i--) if (g.get(key(out[i])) < XL.k) { out.splice(i, 1); changed.splice(i, 1); sup++; } } }
  busy(true, '다시 진단하는 중…', 1); await tick();
  XL.out = {sup, head: keep.map(c => c.name), rows: out, changed, cols: ocols, kcName: kc ? kc.name : '', shifted: shift.size, sd, hashKeyed: !!(XL.hkey || '').trim()};
  XL.outDiag = diagnose(out, ocols, true);
  XL.map = Object.keys(pseudoMaps).length ? Object.entries(pseudoMaps).map(([ci, m]) => ({col: C[ci].name, m})) : null;
  XL.keyCode = ''; XL.step = 4; busy(false); xlDraw();
  const methods = {}; C.forEach(c => { const k = MT[c.method].split(' (')[0]; methods[k] = (methods[k] || 0) + 1; });
  if (sup) methods['k 미만 기록 제외'] = sup;
  XL.logSummary = {methods, types: Object.fromEntries(C.map(c => [TY[c.type][0], c.method])), kBefore: XL.diag.qi.length ? XL.diag.kmin : null, kAfter: XL.outDiag.qi.length ? XL.outDiag.kmin : null, textBefore: XL.diag.textHits, textAfter: XL.outDiag.textHits};
}
async function xlDownload(opt) {
  opt = opt || {}; const o = XL.out; if (!o) return;
  if (!opt.zip && XL.map && !XL.keyCode && !confirm('대응표를 보관하지 않았습니다.\n보관하지 않으면 나중에 가명 번호가 누구인지 확인할 수 없습니다 (동의 철회 · 추적 관찰 불가).\n그래도 내려받을까요?')) return;
  const fmt = opt.fmt || ($('#xlFmt') || {}).value || 'xlsx'; const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet([o.head, ...o.rows], {cellDates: true, dateNF: 'yyyy-mm-dd'});
  ws['!cols'] = o.head.map(h => ({wch: Math.min(40, Math.max(8, String(h).length * 2))})); XLSX.utils.book_append_sheet(wb, ws, '익명화 데이터');
  let data, ext; if (fmt === 'xlsx') { data = new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'})); ext = 'xlsx'; }
  else { const txt = XLSX.utils.sheet_to_csv(ws, {FS: fmt === 'tsv' ? '\t' : ',', dateNF: 'yyyy-mm-dd'}); data = new TextEncoder().encode('﻿' + txt); ext = fmt; }
  const rb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(rb, XLSX.utils.aoa_to_sheet(reportAoa()), '처리 내역'); const rep = new Uint8Array(XLSX.write(rb, {type: 'array', bookType: 'xlsx'}));
  if (opt.zip) { opt.zip.file(`${opt.out}${opt.name}.${ext}`, data); opt.zip.file(`${opt.rep}${opt.name}_처리내역.xlsx`, rep); }
  const zip = opt.zip ? null : new JSZip(); if (zip) { zip.file(`결과/익명화_${today()}.${ext}`, data); zip.file(`처리보고서/처리내역_${today()}.xlsx`, rep);
  zip.file('처리보고서/안내.txt', `엑셀 익명화 결과 (${new Date().toLocaleString('ko-KR')})\r\n처리자: ${ME.name || ''}\r\n결과/ : 익명화한 데이터\r\n처리보고서/ : 판별 · 처리 방법 · 등급 · 품질 점검(누락 · 과잉) — 원본 값 없음\r\n원본 파일은 바뀌지 않았습니다.${XL.keyCode ? `\r\n대응표: 사이트 보관소 ${XL.keyCode}` : ''}\r\n`);
  const z = await zip.generateAsync({type: 'uint8array', compression: 'DEFLATE'}); download(new Blob([z], {type: 'application/zip'}), `익명화_${today()}.zip`); }
  const outHash = await sha256(data);
  if (!XL.logged) { XL.logged = 1; const Q = xlQA(); XL.logSummary.flags = Q.filter(q => q.flag !== '정상').length; logDeid({kind: 'xlsx', in_hash: XL.inHash, out_hash: outHash, n_rows: o.rows.length, n_cols: XL.cols.length, before: XL.diag.grade, after: XL.outDiag.grade, purpose: (opt.purpose || ($('#xlPurpose') || {}).value || '').slice(0, 200), summary: XL.logSummary}); }
  return {rows: o.rows.length, grade0: XL.diag.grade, grade1: XL.outDiag.grade, flags: xlQA().filter(q => q.flag !== '정상').length};
}
/* 품질 점검: 열마다 바뀐 칸 · 그대로인 칸으로 누락 · 과잉 의심 */
function xlQA() {
  const o = XL.out; if (!o) return []; const R = [];
  XL.cols.forEach(c => { const cls = TY[c.type][1];
    if (c.method === 'drop') { R.push({col: c.name, m: MT[c.method], n: XL.rows.filter(r => str(r[c.i]) !== '').length, chg: '-', same: '-', flag: '정상', why: '열 삭제'}); return; }
    const j = o.cols.findIndex(x => x.name === c.name && x.method === c.method); if (j < 0) return;
    let n = 0, chg = 0; o.rows.forEach((r, ri) => { if (str(r[j]) !== '' || o.changed[ri][j]) { n++; if (o.changed[ri][j]) chg++; } }); const same = n - chg;
    let flag = '정상', why = '';
    if (c.method === 'keep' && cls === 'direct') { flag = '누락 의심'; why = '직접식별 열을 그대로 둠'; }
    else if (['pseudo', 'hash', 'mask', 'region1', 'region2', 'zip3', 'year', 'ym', 'agegrp', 'shift', 'age5', 'age10'].includes(c.method) && n && same / n > .05 && cls === 'direct') { flag = '누락 의심'; why = `처리했는데 ${same}칸이 그대로`; }
    else if (c.method === 'shift' && same) { flag = '누락 의심'; why = `날짜로 읽지 못한 칸 ${same}개`; }
    else if (c.method === 'scrub' && cls === 'gen' && n && chg / n > .3) { flag = '과잉 의심'; why = `일반 열의 ${Math.round(chg / n * 100)}%가 바뀜`; }
    else if (c.method === 'rare' && n && chg / n > .2) { flag = '과잉 의심'; why = `${Math.round(chg / n * 100)}%가 ‘기타’로 묶임`; }
    else if (c.method === 'scrub') { const left = XL.outDiag.textHitCells.filter(([, ci]) => ci === j).length; if (left) { flag = '누락 의심'; why = `지운 뒤에도 식별정보 ${left}칸`; } }
    R.push({col: c.name, m: MT[c.method], n, chg, same, flag, why}); });
  if (o.sup / XL.rows.length > .1) R.push({col: '(기록 전체)', m: 'k 미만 기록 빼기', n: XL.rows.length, chg: o.sup, same: o.rows.length, flag: '과잉 의심', why: `기록의 ${Math.round(o.sup / XL.rows.length * 100)}%를 뺌 — 범주를 넓히는 편이 나을 수 있음`});
  return R;
}
function reportAoa() {
  const d0 = XL.diag, d1 = XL.outDiag, o = XL.out;
  return [['익명화 처리 내역'], ['처리 일시', new Date().toLocaleString('ko-KR')], ['처리자', ME.name || ''], ['원본 파일 지문 (SHA-256)', XL.inHash], ['원본 규모', `${XL.rows.length}행 × ${XL.cols.length}열`], ['결과 규모', `${o.rows.length}행 × ${o.head.length}열`],
    ['익명화 등급', `${d0.grade} (${GRADE[d0.grade][0]}) → ${d1.grade} (${GRADE[d1.grade][0]})`], ['준식별자', d1.qi.join(', ') || '없음'], ['최소 k', `${d0.qi.length ? d0.kmin : '-'} → ${d1.qi.length ? d1.kmin : '-'}`], ['글자 속 식별정보', `${d0.textHits} → ${d1.textHits}칸`],
    o.sup ? ['기록 제외', `준식별자 조합이 ${XL.k}건 미만인 기록 ${o.sup}건을 뺐습니다`] : [],
    o.shifted ? ['날짜 이동', `환자 ${o.shifted}명, 환자별 ±${o.sd}일 안에서 무작위 (같은 환자는 같은 일수, 간격 유지 · 이동량은 저장하지 않음)`] : [], [],
    ['열', '판별 유형', '판별 근거', '처리 방법', '준식별자'], ...XL.cols.map(c => [c.name, TY[c.type][0], c.type === c.auto ? c.why : '사용자 지정', MT[c.method], c.qi ? '예' : '']),
    XL.map ? ['대응표', XL.keyCode ? `사이트 대응표 보관소 ${XL.keyCode} (암호화 보관 · 승인자만 조회)` : '보관하지 않음 (가명 번호를 원래 번호로 되돌릴 수 없음)'] : [],
    [], ['품질 점검', '처리', '값 있는 칸', '바뀐 칸', '그대로인 칸', '판정', '이유'], ...xlQA().map(q => [q.col, q.m, q.n, q.chg, q.same, q.flag, q.why]),
    [], ['※ 이 표에는 원본 값이 들어 있지 않습니다. 대응표는 파일로 만들지 않고 사이트 보관소에만 둡니다.']].filter(r => r);
}
function xlMapSave() {
  if (!XL.map || XL.keyCode) return; const n = XL.map.reduce((a, x) => a + x.m.size, 0);
  const keep = new Date(); keep.setFullYear(keep.getFullYear() + 3);
  const m = modal(`<h2>${I.key}대응표를 사이트에 보관</h2>
    <p class="muted">가명 번호와 원래 번호 <b>${fmtN(n)}쌍</b>(${XL.map.map(x => esc(x.col)).join(', ')})을 암호화해 이 사이트에만 보관합니다. 파일로 내려받을 수 없고, <b>관리책임자가 승인한 사람만</b> 기간을 정해 한 번에 20건씩 조회할 수 있습니다. 조회할 때마다 사유와 함께 기록됩니다.</p>
    <label class="fl">자료 이름 <input id="kmT" maxlength="100" placeholder="예: 근시 코호트 2026 1차 (환자 이름 · 번호는 넣지 마세요)"></label>
    <label class="fl">사용 목적 <input id="kmP" maxlength="200" value="${esc((($('#xlPurpose') || {}).value || ''))}"></label>
    <label class="fl">보관 기한 <input type="date" id="kmK" value="${keep.toISOString().slice(0, 10)}"> <span class="muted sm">기한이 지나면 관리책임자가 파기합니다</span></label>
    <div class="bar2"><button class="btn" data-x>취소</button><button class="btn p" id="kmGo">${I.lock}암호화해 보관</button></div>`);
  $('#kmGo', m).onclick = async () => {
    const t = $('#kmT', m).value.trim(); if (!t) return toast('자료 이름을 넣어 주세요');
    const E = []; XL.map.forEach(({col, m: mp}) => mp.forEach((ps, orig) => E.push([col, ps, orig])));
    busy(true, '대응표를 암호화해 보관하는 중…');
    try { const r = await api('deid', {op: 'key_save', title: t, purpose: $('#kmP', m).value.trim(), keep_until: $('#kmK', m).value, cols: XL.map.map(x => ({name: x.col, type: (XL.cols.find(c => c.name === x.col) || {}).type, n: x.m.size})), entries: E});
      XL.keyCode = r.code; m.close(); toast(`보관 번호 ${r.code} — ${fmtN(r.n)}쌍 보관`); xlDraw(); }
    catch (e) { toast(e.message, 5000); }
    busy(false);
  };
}

/* ---------- 화면 ---------- */
function stepsBar() { const S = ['파일 고르기', '익명화 진단', '처리 방법', '변환 · 내려받기']; return `<div class="steps">${S.map((t, i) => `<div class="${XL.step === i + 1 ? 'on' : XL.step > i + 1 ? 'done' : ''}"><span>${i + 1}</span>${t}</div>`).join('')}</div>`; }
function sampleOf(c) { const v = []; for (const r of XL.rows) { const s = str(r[c.i]); if (s && !v.includes(s)) v.push(s); if (v.length >= 3) break; } return v.join(' · '); }
function colStats(c) { const n = XL.rows.length || 1; const f = XL.rows.filter(r => str(r[c.i]) !== ''); return {fill: Math.round(f.length / n * 100), uniq: f.length ? Math.round(new Set(f.map(r => str(r[c.i]))).size / f.length * 100) : 0}; }
function xlDraw() {
  const box = $('#tab-xl'); let h = stepsBar();
  if (XL.step === 1 || !XL.rows) {
    h += `<div class="card"><label class="drop" id="xlDrop"><div class="ic">${IB('upsheet')}</div><b>엑셀 · CSV · TSV 파일을 끌어 놓거나 눌러서 고르세요</b><span class="muted">xlsx · xls · csv · tsv · 80MB 이하 — 파일은 이 브라우저 밖으로 나가지 않습니다</span><input type="file" id="xlFile" accept=".xlsx,.xls,.xlsm,.csv,.tsv,.txt" hidden></label>
      <div class="note" style="margin-top:12px">${I.info}진단만 먼저 해 볼 수도 있습니다. 파일을 고르면 열마다 식별정보인지 자동으로 판별하고, 지금 상태로 내보내도 되는지 등급으로 알려 줍니다.</div></div>`;
    box.innerHTML = h; const inp = $('#xlFile'), dr = $('#xlDrop');
    inp.onchange = () => inp.files[0] && xlRead(inp.files[0]);
    dr.ondragover = e => { e.preventDefault(); dr.classList.add('over'); }; dr.ondragleave = () => dr.classList.remove('over');
    dr.ondrop = e => { e.preventDefault(); dr.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) xlRead(f); };
    return;
  }
  const d = XL.diag;
  const fileBar = `<div class="card hrow"><div><b>${esc(XL.file.name)}</b> <span class="muted sm">${fmtN(XL.rows.length)}행 × ${XL.cols.length}열 · 지문 ${XL.inHash.slice(0, 12)}…</span></div>
    <div class="hrow" style="gap:8px">${XL.wb.SheetNames.length > 1 ? `<label class="sm">시트 <select id="xlSh">${XL.wb.SheetNames.map(s => `<option ${s === XL.sheet ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` : ''}
    <label class="sm">제목 행 <select id="xlHd">${XL.raw.slice(0, 10).map((r, i) => `<option value="${i}" ${i === XL.hdr ? 'selected' : ''}>${i + 1}행: ${esc(r.slice(0, 4).map(str).join(' | ').slice(0, 40))}</option>`).join('')}</select></label>
    <button class="btn s" id="xlNew">다른 파일</button></div></div>`;
  if (XL.step === 2) {
    h += fileBar + `<div class="card"><h2>익명화 진단 — 지금 이 파일을 그대로 내보내면?</h2><div class="diag">${gradeBox(d, '현재 등급')}<div>${metrics(d)}<ul class="checks">${d.checks.map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join('')}</ul></div></div></div>
     <div class="card"><div class="hrow"><h2>열별 판별 결과</h2><span class="muted sm">판별이 틀리면 유형을 바꾸세요. <b>준식별자</b>는 나이 · 성별 · 지역처럼 여러 개를 합치면 사람을 좁힐 수 있는 항목입니다.</span></div>
     <div class="tbw"><table class="tb"><thead><tr><th>열</th><th>판별 유형</th><th>근거</th><th>예시 값</th><th>채움</th><th>고유값</th><th>준식별자</th></tr></thead><tbody>
     ${XL.cols.map(c => { const st = colStats(c); const cls = TY[c.type][1]; return `<tr class="${cls}"><td><b>${esc(c.name)}</b></td><td><select data-ty="${c.i}">${Object.entries(TY).map(([k, [l]]) => `<option value="${k}" ${k === c.type ? 'selected' : ''}>${l}</option>`).join('')}</select> <span class="tag t-${cls}">${{direct: '직접식별', quasi: '준식별', text: '글자', gen: '일반'}[cls]}</span></td><td class="sm muted">${esc(c.type === c.auto ? c.why : '직접 지정')}</td><td><div class="smp" title="${esc(sampleOf(c))}">${esc(sampleOf(c))}</div></td><td class="nw">${st.fill}%</td><td class="nw">${st.uniq}%</td><td><input type="checkbox" data-qi="${c.i}" ${c.qi ? 'checked' : ''}></td></tr>`; }).join('')}</tbody></table></div>
     <div class="bar2"><span class="muted sm">진단은 이 화면에서만 보입니다.</span><button class="btn p" id="xlGo3">처리 방법 정하기 →</button></div></div>`;
  }
  if (XL.step === 3) {
    const kc = keyCol();
    h += fileBar + `<div class="card"><div class="hrow"><h2>열마다 처리 방법</h2><div class="hrow" style="gap:8px"><span class="tag t-${d.grade === 'A' ? 'pseudo' : 'direct'}">현재 ${d.grade} ${GRADE[d.grade][0]}</span><button class="btn s" id="xlBack2">← 진단으로</button></div></div>
     <p class="muted sm">권장 방법이 미리 골라져 있습니다. 같은 환자는 같은 가명 번호 · 같은 날짜 이동량을 받습니다 ${kc ? `(환자 구분 열: <b>${esc(kc.name)}</b>)` : '(환자 구분 열이 없어 행마다 따로 처리)'}.</p>
     <div class="tbw"><table class="tb"><thead><tr><th>열</th><th>유형</th><th>처리 방법</th><th>설정</th><th>예시 (처리 전 → 후)</th></tr></thead><tbody>
     ${XL.cols.map(c => { const cls = TY[c.type][1]; const ex = sampleOf(c).split(' · ')[0] || ''; return `<tr class="${cls}"><td><b>${esc(c.name)}</b></td><td><span class="tag t-${cls}">${esc(TY[c.type][0])}</span></td>
       <td><select data-mt="${c.i}">${MT_FOR[c.type].map(k => `<option value="${k}" ${k === c.method ? 'selected' : ''}>${MT[k]}${k === MT_DEF[c.type] ? ' · 권장' : ''}</option>`).join('')}</select></td>
       <td class="sm">${c.method === 'pseudo' ? `머리글자 <input class="opt" data-pf="${c.i}" value="${esc(c.opt.prefix || (c.type === 'staff' ? 'D' : 'P'))}" maxlength="4">` : c.method === 'shift' ? `±<input class="opt" type="number" min="1" max="365" id="xlSd" value="${XL.shiftDays || 30}">일` : c.method === 'rare' ? `${XL.k}건 미만 → 기타` : c.method === 'hash' ? '아래 결합 키 사용' : ''}</td>
       <td class="sm"><span class="muted">${esc(ex.slice(0, 24))}</span>${ex ? ' → <b>' + esc(previewOne(c, ex)) + '</b>' : ''}</td></tr>`; }).join('')}</tbody></table></div>
     <div class="opts"><label class="chk"><input type="checkbox" id="xlSdg" ${XL.scrubDigits ? 'checked' : ''}> 글자 속 6–10자리 숫자도 지우기</label><label class="chk"><input type="checkbox" id="xlSdt" ${XL.scrubDates ? 'checked' : ''}> 글자 속 날짜도 지우기</label>
      <label class="chk"><input type="checkbox" id="xlSup" ${XL.suppress ? 'checked' : ''}> 준식별자 조합이 k건 미만인 기록 빼기</label>
      <label class="sm">k (드문 값 · 기록 빼기 기준) <input type="number" class="opt" id="xlK" min="2" max="20" value="${XL.k}">건</label>${XL.cols.some(c => c.method === 'hash') ? `<label class="sm">결합 키 <input id="xlHk" type="password" value="${esc(XL.hkey || '')}" placeholder="비우면 이번만 쓰는 임의 키"> <span class="muted">같은 키 = 다른 파일에서도 같은 해시</span></label>` : ''}</div>
     <div class="bar2"><button class="btn p" id="xlRun">익명화 실행 →</button></div></div>`;
  }
  if (XL.step === 4 && XL.out) {
    const o = XL.out, d1 = XL.outDiag; const P = Math.min(30, o.rows.length);
    h += fileBar + `<div class="card"><h2>결과 — 처리 전과 후</h2>${o.sup ? `<p class="muted sm">k 미만 기록 ${fmtN(o.sup)}건을 뺐습니다 (${fmtN(XL.rows.length)} → ${fmtN(o.rows.length)}행)</p>` : ''}<div class="cmp">${gradeBox(d, '처리 전')}<div class="arrow">→</div>${gradeBox(d1, '처리 후')}</div>
      <div style="margin-top:12px">${metrics(d1)}<ul class="checks">${d1.checks.map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join('')}</ul></div>
      ${d1.grade === 'A' || d1.grade === 'B' ? `<div class="note ok">직접식별정보는 모두 처리되었습니다.${XL.map ? ' 가명 번호가 있으므로 이 파일은 <b>가명정보</b>입니다 — 연구 · 학습에 쓰려면 IRB · DRB 절차를 따르세요.' : ''}</div>` : `<div class="note red">아직 위험 요소가 남아 있습니다. <a href="#" id="xlBack3">처리 방법</a>을 바꿔 다시 실행하세요.</div>`}</div>
     ${(() => { const Q = xlQA(); const bad = Q.filter(q => q.flag !== '정상'); return `<div class="card"><div class="hrow"><h2>품질 점검 — 누락 · 과잉</h2><span class="tag ${bad.length ? 't-direct' : 't-pseudo'}">${bad.length ? `확인 필요 ${bad.length}` : '모두 정상'}</span></div>
      <div class="tbw" style="max-height:34vh"><table class="tb"><thead><tr><th>열</th><th>처리</th><th>값 있는 칸</th><th>바뀐 칸</th><th>그대로</th><th>판정</th></tr></thead><tbody>${Q.map(q => `<tr><td><b>${esc(q.col)}</b></td><td class="sm">${esc(q.m)}</td><td class="nw">${fmtN(q.n)}</td><td class="nw">${q.chg === '-' ? '-' : fmtN(q.chg)}</td><td class="nw">${q.same === '-' ? '-' : fmtN(q.same)}</td><td>${q.flag === '정상' ? '<span class="st st-ok">정상</span>' : `<span class="st st-${q.flag === '누락 의심' ? 'destroyed' : 'req'}">${q.flag}</span> <span class="sm muted">${esc(q.why)}</span>`}</td></tr>`).join('')}</tbody></table></div></div>`; })()}
     <div class="card"><div class="hrow"><h2>미리 보기 (앞 ${P}행)</h2><span class="muted sm">노란 칸 = 바뀐 값</span></div><div class="prev"><table><thead><tr>${o.head.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${o.rows.slice(0, P).map((r, ri) => `<tr>${r.map((v, j) => `<td class="${o.changed[ri][j] ? 'chg' : ''}">${esc(str(v))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="bar2"><input id="xlPurpose" placeholder="사용 목적 (선택, 처리 기록에 남음 — 예: 근시 예측 모델 학습)" style="flex:1;min-width:240px"><button class="btn" id="xlBack4">← 방법 바꾸기</button>${XL.map ? (XL.keyCode ? `<span class="tag t-pseudo" style="padding:6px 10px">${I.lock} 대응표 보관 ${esc(XL.keyCode)}</span>` : `<button class="btn d" id="xlMap">${I.key}대응표 사이트에 보관</button>`) : ''}<button class="btn" id="xlRep">${I.print}처리 보고서</button><select id="xlFmt" class="sm"><option value="xlsx">결과 형식: xlsx</option><option value="csv" ${XL.fmt === 'csv' ? 'selected' : ''}>결과 형식: csv</option><option value="tsv" ${XL.fmt === 'tsv' ? 'selected' : ''}>결과 형식: tsv</option></select><button class="btn p" id="xlDl">${I.down}결과 · 보고서 ZIP 내려받기</button></div></div>`;
  }
  box.innerHTML = h; xlBind();
}
function previewOne(c, ex) { const r = []; r[c.i] = ex; const save = XL.rows; try { const s = str(ex);
  switch (c.method) { case 'drop': return '(열 삭제)'; case 'keep': return s; case 'pseudo': return (c.opt.prefix || (c.type === 'staff' ? 'D' : 'P')) + '00001'; case 'hash': return '3f9a…(16자리)'; case 'mask': return maskStr(c.type, s); case 'year': { const d = toDate(ex); return d ? d.getFullYear() : s.slice(0, 4); } case 'ym': { const d = toDate(ex); return d ? fmtDate(d).slice(0, 7) : s.slice(0, 7); } case 'agegrp': { const d = toDate(ex); return d ? ageGrp(new Date().getFullYear() - d.getFullYear(), 5) : ''; } case 'shift': return '±' + (XL.shiftDays || 30) + '일 안에서 이동'; case 'age5': return ageGrp(ageNum(ex), 5); case 'age10': return ageGrp(ageNum(ex), 10); case 'region1': return region(ex, 1); case 'region2': return region(ex, 2); case 'zip3': return s.replace(/\D/g, '').slice(0, 3); case 'scrub': return scrubber(new Set(), {digits: XL.scrubDigits, dates: XL.scrubDates})(s).slice(0, 30); case 'rare': return '드물면 기타'; } } finally { XL.rows = save; } return s; }
function xlBind() {
  const on = (id, ev, f) => { const e = $('#' + id); if (e) e[ev] = f; };
  on('xlNew', 'onclick', () => { if (!confirm('지금 작업을 지우고 다른 파일을 고를까요?')) return; Object.assign(XL, {step: 1, rows: null, wb: null, raw: null, out: null, outDiag: null, map: null, logged: 0}); xlDraw(); });
  on('xlSh', 'onchange', e => xlSheet(e.target.value));
  on('xlHd', 'onchange', e => xlHeader(+e.target.value));
  on('xlGo3', 'onclick', () => { XL.step = 3; xlDraw(); });
  on('xlBack2', 'onclick', () => { XL.step = 2; xlDraw(); });
  on('xlRun', 'onclick', xlConvert);
  on('xlBack3', 'onclick', e => { e.preventDefault(); XL.step = 3; xlDraw(); });
  on('xlBack4', 'onclick', () => { XL.step = 3; XL.logged = 0; xlDraw(); });
  on('xlDl', 'onclick', () => xlDownload());
  on('xlMap', 'onclick', xlMapSave);
  on('xlRep', 'onclick', xlReport);
  on('xlSd', 'onchange', e => { XL.shiftDays = Math.max(1, Math.min(365, +e.target.value || 30)); });
  on('xlSdg', 'onchange', e => { XL.scrubDigits = e.target.checked; xlDraw(); });
  on('xlSdt', 'onchange', e => { XL.scrubDates = e.target.checked; xlDraw(); });
  on('xlK', 'onchange', e => { XL.k = Math.max(2, Math.min(20, +e.target.value || 5)); xlDraw(); });
  on('xlSup', 'onchange', e => { XL.suppress = e.target.checked; });
  on('xlHk', 'onchange', e => { XL.hkey = e.target.value; });
  $$('[data-ty]').forEach(s => s.onchange = () => { const c = XL.cols[+s.dataset.ty]; c.type = s.value; c.method = MT_DEF[c.type]; c.qi = TY[c.type][1] === 'quasi' && !['date', 'staff'].includes(c.type); XL.diag = diagnose(XL.rows, XL.cols, false); xlDraw(); });
  $$('[data-qi]').forEach(s => s.onchange = () => { XL.cols[+s.dataset.qi].qi = s.checked; XL.diag = diagnose(XL.rows, XL.cols, false); xlDraw(); });
  $$('[data-mt]').forEach(s => s.onchange = () => { XL.cols[+s.dataset.mt].method = s.value; xlDraw(); });
  $$('[data-pf]').forEach(s => s.onchange = () => { XL.cols[+s.dataset.pf].opt.prefix = s.value.replace(/[^A-Za-z가-힣_-]/g, '').slice(0, 4) || 'P'; });
}
function xlReport() {
  const A = reportAoa(); const w = window.open('', '_blank'); if (!w) return toast('팝업이 막혀 있습니다');
  w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>익명화 처리 보고서</title><style>body{font:14px/1.6 'Malgun Gothic',sans-serif;margin:30px;color:#111}table{border-collapse:collapse;width:100%;margin-top:10px}td,th{border:1px solid #999;padding:5px 8px;text-align:left;font-size:13px}h1{font-size:20px}</style></head><body><h1>익명화 처리 보고서</h1><table>${A.slice(1).map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table><p style="font-size:12px;color:#555">연구지원 포털 익명화 도구 · 이 보고서에는 원본 값이 들어 있지 않습니다.</p></body></html>`);
  w.document.close(); setTimeout(() => w.print(), 300);
}
xlDraw();

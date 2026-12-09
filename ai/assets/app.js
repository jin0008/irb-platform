// 위험등급 자동 산정: lib/risk.php 의 ai_risk()와 같은 규칙
const MATRIX = [['L','L','M','H'],['L','M','M','H'],['M','M','H','H'],['H','H','H','H']];
const REVIEW = {L:'면제 확인 · 5영업일', M:'신속심의 · 10영업일', H:'정규심의 · 다음 정기회의', X:'금지 사용 · 반려 대상'};
const NAME = {L:'저위험', M:'중위험', H:'고위험', X:'금지'};

function aiRisk(f) {
  const d = +(f.get('data_grade') || 0), a = +(f.get('autonomy_grade') || 0), deploy = f.get('deploy_type') || '';
  const reasons = [], prohibited = [];
  if (d >= 1 && (deploy === 'overseas' || deploy === 'personal_sub')) prohibited.push('환자정보를 해외 서버·개인 구독형 서비스에 입력');
  if (d >= 1 && f.get('train_on_input')) prohibited.push('입력을 저장·학습하는 서비스에 환자정보 입력');
  if (f.getAll('flags[]').length) prohibited.push('금지 사용 자가점검 ' + f.getAll('flags[]').length + '개 해당');
  let tier = MATRIX[d][a];
  reasons.push(`기본 D${d}×A${a} → ${tier}`);
  let up = 0;
  if (f.get('mod_vulnerable')) { up++; reasons.push('취약 환자 직접 대상 +1'); }
  if (f.get('mod_external_api') || deploy === 'domestic_cloud') { up++; reasons.push('외부 업체 모델 API +1'); }
  if (f.get('mod_multi_agent')) { up++; reasons.push('다른 에이전트·코드 실행 +1'); }
  const order = ['L','M','H'];
  tier = order[Math.min(2, order.indexOf(tier) + up)];
  if (prohibited.length) tier = 'X';
  return {tier, reasons, prohibited, d, a};
}

function renderRisk() {
  const form = document.getElementById('appForm');
  if (!form) return;
  const r = aiRisk(new FormData(form));
  const big = document.getElementById('riskTier');
  big.textContent = r.tier + ' ' + NAME[r.tier];
  big.className = 'tier-big ' + ({L:'green', M:'amber', H:'red', X:'red'})[r.tier];
  document.getElementById('riskReview').textContent = REVIEW[r.tier];
  const ul = document.getElementById('riskReasons');
  ul.replaceChildren(...r.reasons.map(t => Object.assign(document.createElement('li'), {textContent: t})));
  const block = document.getElementById('riskBlock');
  block.hidden = !r.prohibited.length;
  block.textContent = r.prohibited.length ? '규정 제13조 금지 사용: ' + r.prohibited.join(', ') : '';
  const mm = document.getElementById('miniMatrix');
  mm.replaceChildren();
  for (let d = 3; d >= 0; d--) for (let a = 0; a < 4; a++) {
    const c = document.createElement('span');
    c.className = 'mm-' + MATRIX[d][a] + (d === r.d && a === r.a ? ' here' : '');
    c.title = `D${d} × A${a}`;
    mm.appendChild(c);
  }
}

document.addEventListener('input', renderRisk);
document.addEventListener('change', renderRisk);
document.addEventListener('DOMContentLoaded', renderRisk);

// 확인창, 인쇄 (CSP 때문에 인라인 스크립트 대신 data 속성 사용)
document.addEventListener('click', e => {
  const c = e.target.closest('[data-confirm]');
  if (c && !confirm(c.dataset.confirm)) e.preventDefault();
  if (e.target.closest('[data-print]')) window.print();
});
document.addEventListener('change', e => {
  if (e.target.matches('.demo select')) e.target.form.submit();
});

// 공급 업체 › 모델 · 버전 2단 선택 (실제 값은 vendor · model_name 입력칸에 들어감 — 스크립트가 없어도 입력칸으로 작성 가능)
(function () {
  const box = document.querySelector('.mdl[data-catalog]');
  if (!box) return;
  let cat = [];
  try { cat = JSON.parse(box.dataset.catalog || '[]'); } catch (e) {}
  const vs = box.querySelector('.mdl-v'), vt = box.querySelector('.mdl-vt'), ms = box.querySelector('.mdl-m'), mt = box.querySelector('.mdl-mt');
  const CUSTOM = '__custom', SELF = '자체 개발';
  const opt = (v, t) => Object.assign(document.createElement('option'), {value: v, textContent: t || v});
  vs.replaceChildren(opt('', '업체를 고르세요'), ...cat.map(c => opt(c.vendor)), opt(SELF), opt(CUSTOM, '기타 (직접 입력)'));
  const fillModels = v => {
    const c = cat.find(x => x.vendor === v);
    const list = c ? c.models : [];
    ms.replaceChildren(opt('', v ? '모델 · 버전을 고르세요' : '먼저 업체를 고르세요'), ...list.map(m => opt(m)), opt(CUSTOM, '목록에 없음 (직접 입력)'));
    ms.disabled = !v;
  };
  const show = (el, on) => { el.hidden = !on; el.classList.toggle('show', on); };
  // 처음 화면: 저장된 값으로 고름
  const v0 = vt.value.trim(), m0 = mt.value.trim();
  const hitV = cat.find(c => c.vendor === v0) || (v0 && cat.find(c => c.models.includes(m0)));
  if (hitV) { vs.value = hitV.vendor; if (!v0) vt.value = hitV.vendor; }
  else if (v0 === SELF || v0 === '자체') vs.value = SELF;
  else if (v0) vs.value = CUSTOM;
  fillModels(vs.value === CUSTOM ? '' : vs.value);
  if (vs.value === CUSTOM) ms.disabled = false;
  if (m0 && [...ms.options].some(o => o.value === m0)) ms.value = m0; else if (m0) ms.value = CUSTOM;
  show(vt, vs.value === CUSTOM); show(mt, ms.value === CUSTOM || vs.value === CUSTOM || vs.value === SELF);
  vs.addEventListener('change', () => {
    const v = vs.value;
    vt.value = v === CUSTOM ? '' : v;
    show(vt, v === CUSTOM);
    fillModels(v === CUSTOM || v === SELF ? '' : v);
    if (v === CUSTOM || v === SELF) { ms.disabled = true; ms.replaceChildren(opt(CUSTOM, '직접 입력')); ms.value = CUSTOM; mt.value = ''; show(mt, true); mt.focus(); }
    else { mt.value = ''; show(mt, false); }
    if (v === CUSTOM) vt.focus();
  });
  ms.addEventListener('change', () => {
    const m = ms.value;
    if (m === CUSTOM) { mt.value = ''; show(mt, true); mt.focus(); }
    else { mt.value = m; show(mt, false); }
    mt.dispatchEvent(new Event('input', {bubbles: true}));
  });
})();

// ? 도움말: 하나만 열리게, 바깥을 누르면 닫힘
document.addEventListener('click', e => {
  const cur = e.target.closest('details.hlp');
  document.querySelectorAll('details.hlp[open]').forEach(d => { if (d !== cur) d.open = false; });
  if (cur && e.target.closest('summary')) { e.preventDefault(); cur.open = !cur.open; }
});

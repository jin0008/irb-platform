/* 대응표 보관소: 가명 번호 ↔ 원래 번호 조회
   - 파일 내려받기 · 복사 · 일괄 조회 없음 (한 번에 20건, 하루 200건)
   - 관리책임자(admin) 승인 + 기간 + 비밀번호 재확인(10분) + 조회 사유 → 모두 기록, 자료 만든 사람에게 알림
   - 결과는 화면에만, 열람자 이름 워터마크, 60초 뒤 · 탭을 떠나면 지움 */
'use strict';
const VT = {sub: 'sets', sets: [], admin: false, unlock: null, pending: 0, cur: null, acl: null, res: null, timer: 0};
const ST = {ok: '열람 가능', req: '승인 대기', denied: '반려', revoked: '회수', expired: '기간 만료', active: '보관 중', destroyed: '파기'};
function vaultClear() { if (VT.res) { VT.res = null; clearInterval(VT.timer); const b = $('#vRes'); if (b) b.innerHTML = ''; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) vaultClear(); });

async function vaultDraw() {
  const box = $('#tab-vault'); box.innerHTML = '<div class="card">불러오는 중…</div>';
  try { const r = await api('deid', {op: 'key_sets'}); Object.assign(VT, {sets: r.items, admin: r.admin, unlock: r.unlockUntil, pending: r.pending}); }
  catch (e) { box.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (VT.admin && (VT.sub === 'acl' || VT.sub === 'views')) { try { VT.acl = await api('deid', {op: 'key_acl'}); } catch (e) { toast(e.message); } }
  vRender();
}
function vRender() {
  const box = $('#tab-vault');
  let h = `<div class="card"><div class="hrow"><h2>${I.key}대응표 보관소</h2><span class="muted sm">가명 번호가 누구인지 확인하는 열쇠입니다. 사이트 밖으로 내보낼 수 없습니다.</span></div>
    <div class="sub2"><button data-vs="sets" class="${VT.sub === 'sets' ? 'on' : ''}">보관된 대응표</button>${VT.cur ? `<button data-vs="look" class="${VT.sub === 'look' ? 'on' : ''}">조회 · ${esc(VT.cur.code)}</button>` : ''}
    ${VT.admin ? `<button data-vs="acl" class="${VT.sub === 'acl' ? 'on' : ''}">열람 권한 관리${VT.pending ? `<span class="cnt">${VT.pending}</span>` : ''}</button><button data-vs="views" class="${VT.sub === 'views' ? 'on' : ''}">조회 기록</button>` : ''}</div>`;
  if (VT.sub === 'sets') h += vSets();
  if (VT.sub === 'look') h += vLook();
  if (VT.sub === 'acl') h += vAcl();
  if (VT.sub === 'views') h += vViews();
  box.innerHTML = h + '</div>'; vBind();
}
function vSets() {
  return `<p class="muted sm">엑셀 익명화에서 <b>대응표 사이트에 보관</b>을 누르면 여기에 쌓입니다. 원래 번호는 암호화되어 있고, 조회는 관리책임자가 승인한 사람만 할 수 있습니다${VT.admin ? ' (관리책임자도 자신에게 권한을 부여해야 조회됩니다)' : ''}.</p>
  <div class="tbw"><table class="tb"><thead><tr><th>보관 번호</th><th>자료 이름 · 목적</th><th>건수</th><th>가명 처리 열</th><th>만든 사람</th><th>보관일 · 기한</th><th>상태</th><th>내 권한</th><th></th></tr></thead><tbody>
  ${VT.sets.map(s => { const my = s.my; const live = s.status === 'active'; return `<tr><td class="mono nw"><b>${esc(s.code)}</b></td><td>${esc(s.title)}<div class="muted sm">${esc(s.purpose)}</div></td><td class="nw">${fmtN(s.n)}</td>
    <td class="sm">${s.cols.map(c => esc(c.name)).join(', ')}</td><td class="nw">${esc(s.owner)}<div class="muted sm">${esc(s.ownerDept || '')}</div></td><td class="nw sm">${esc((s.at || '').slice(0, 10))}<div class="muted">~ ${esc(s.keepUntil || '')}</div></td>
    <td><span class="st st-${s.status}">${ST[s.status]}</span></td><td class="nw">${my ? `<span class="st st-${my.status}">${ST[my.status]}</span>${my.status === 'ok' && my.until ? `<div class="muted sm">~ ${esc(my.until)}</div>` : ''}` : '<span class="muted sm">없음</span>'}</td>
    <td class="nw">${!live ? '' : my && my.status === 'ok' ? `<button class="btn s p" data-look="${s.id}">${I.search}조회</button>` : my && my.status === 'req' ? '' : `<button class="btn s" data-req="${s.id}">열람 신청</button>`}${VT.admin && live ? ` <button class="btn s d" data-kill="${s.id}">파기</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">보관된 대응표가 없습니다</td></tr>'}</tbody></table></div>`;
}
function vLook() {
  const s = VT.cur; const un = VT.unlock && new Date(VT.unlock.replace(' ', 'T')) > new Date();
  return `<div class="note">${I.info}<div><b>${esc(s.code)} · ${esc(s.title)}</b> — ${fmtN(s.n)}쌍. 조회 결과는 이 화면에만 60초 동안 보이고, 조회한 가명 번호 · 사유 · 시각이 기록되며 자료를 만든 사람에게 알림이 갑니다.</div></div>
  ${un ? `<div class="row2"><div><label class="fl">찾는 번호 (한 줄에 하나, 최대 20개) <textarea id="vQ" rows="6" placeholder="P00012&#10;P00031"></textarea></label></div>
     <div><div class="fl">찾는 방향<div style="margin-top:6px"><label class="chk"><input type="radio" name="vD" value="p2o" checked> 가명 번호 → 원래 번호</label><br><label class="chk"><input type="radio" name="vD" value="o2p"> 원래 번호 → 가명 번호 <span class="muted sm">(동의 철회 · 자료 삭제 요청 때)</span></label></div></div>
      <label class="fl">조회 사유 (필수) <input id="vW" maxlength="300" placeholder="예: 대상자 동의 철회로 해당 자료 삭제"></label>
      <div class="bar2" style="justify-content:flex-start"><button class="btn p" id="vGo">${I.search}조회</button><span class="muted sm">비밀번호 확인 ~ ${esc(VT.unlock.slice(11, 16))}까지</span></div></div></div>
     <div id="vRes"></div>`
   : `<div class="card" style="max-width:420px;margin:14px 0"><h3 style="margin-top:0">${I.lock} 비밀번호 다시 확인</h3><p class="muted sm">대응표를 조회하려면 포털 비밀번호를 다시 넣어야 합니다. 확인 후 10분 동안 조회할 수 있습니다.</p>
     <input type="password" id="vPw" autocomplete="current-password" style="width:100%"><div class="bar2"><button class="btn p" id="vUn">확인</button></div></div>`}`;
}
function vAcl() {
  const A = VT.acl; if (!A) return '<p>불러오는 중…</p>';
  const req = A.acl.filter(a => a.status === 'req'), live = A.acl.filter(a => a.status === 'ok'), old = A.acl.filter(a => !['req', 'ok'].includes(a.status));
  const sets = VT.sets.filter(s => s.status === 'active');
  return `<h3>열람 신청 ${req.length ? `<span class="cnt">${req.length}</span>` : ''}</h3>
  <div class="tbw"><table class="tb"><thead><tr><th>신청일</th><th>신청자</th><th>대응표</th><th>사유</th><th>열람 기한</th><th>메모</th><th></th></tr></thead><tbody>
  ${req.map(a => `<tr><td class="nw sm">${esc(a.at)}</td><td>${esc(a.user)}<div class="muted sm">${esc(a.dept || '')}</div></td><td class="mono">${esc(a.code)}</td><td>${esc(a.reason)}</td>
    <td><input type="date" id="vu${a.id}" value="${plusDays(30)}" max="${plusDays(365)}"></td><td><input id="vn${a.id}" placeholder="승인 · 반려 메모"></td><td class="nw"><button class="btn s p" data-ap="${a.id}">승인</button> <button class="btn s" data-dn="${a.id}">반려</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">대기 중인 신청이 없습니다</td></tr>'}</tbody></table></div>
  <h3>직접 권한 주기</h3>
  <div class="hrow" style="justify-content:flex-start;gap:8px"><select id="gU"><option value="">사용자</option>${A.users.map(u => `<option value="${u.id}">${esc(u.name)} · ${esc(u.dept || '')}</option>`).join('')}</select>
   <select id="gS"><option value="0">모든 대응표</option>${sets.map(s => `<option value="${s.id}">${esc(s.code)} ${esc(s.title)}</option>`).join('')}</select>
   <label class="sm">기한 <input type="date" id="gT" value="${plusDays(30)}" max="${plusDays(365)}"></label><input id="gN" placeholder="부여 사유 (필수)" style="flex:1;min-width:200px"><button class="btn p s" id="gGo">권한 주기</button></div>
  <h3>현재 권한</h3>
  <div class="tbw"><table class="tb"><thead><tr><th>사용자</th><th>대응표</th><th>기한</th><th>승인자 · 일시</th><th>사유 · 메모</th><th></th></tr></thead><tbody>
  ${live.map(a => `<tr><td>${esc(a.user)}<div class="muted sm">${esc(a.dept || '')}</div></td><td class="mono">${esc(a.code)}</td><td class="nw">~ ${esc(a.until || '')}</td><td class="sm">${esc(a.by || '')}<div class="muted">${esc(a.decidedAt || '')}</div></td><td class="sm">${esc(a.reason)}${a.note ? '<div class="muted">' + esc(a.note) + '</div>' : ''}</td><td><button class="btn s d" data-rv="${a.id}">회수</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">열람 권한이 있는 사람이 없습니다</td></tr>'}</tbody></table></div>
  ${old.length ? `<details style="margin-top:10px"><summary class="sm">지난 기록 ${old.length}건</summary><table class="tb">${old.map(a => `<tr><td class="sm nw">${esc(a.at)}</td><td>${esc(a.user)}</td><td class="mono">${esc(a.code)}</td><td><span class="st st-${a.status}">${ST[a.status]}</span></td><td class="sm">${esc(a.reason)} ${a.note ? '· ' + esc(a.note) : ''}</td><td class="sm">${esc(a.by || '')}</td></tr>`).join('')}</table></details>` : ''}`;
}
function vViews() {
  const A = VT.acl; if (!A) return '<p>불러오는 중…</p>';
  return `<p class="muted sm">조회 기록에는 원래 번호를 남기지 않고, 조회한 가명 번호만 남깁니다. 기록은 위변조 확인 원장에도 함께 들어갑니다.</p>
  <div class="tbw"><table class="tb"><thead><tr><th>일시</th><th>조회자</th><th>대응표</th><th>방향</th><th>조회 · 찾음</th><th>가명 번호</th><th>사유</th><th>IP</th></tr></thead><tbody>
  ${A.views.map(v => `<tr><td class="nw sm">${esc(v.at)}</td><td>${esc(v.user)}</td><td class="mono">${esc(v.code)}</td><td class="sm">${v.dir === 'o2p' ? '원래→가명' : '가명→원래'}</td><td class="nw">${v.q} · ${v.found}</td><td class="mono sm">${esc(v.pseudos)}</td><td class="sm">${esc(v.reason)}</td><td class="mono sm">${esc(v.ip)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">조회 기록이 없습니다</td></tr>'}</tbody></table></div>`;
}
function wmark(t) { const s = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="140"><text x="10" y="80" transform="rotate(-18 150 70)" font-size="15" font-family="sans-serif" fill="#c4321a">${t.replace(/[<&]/g, '')}</text></svg>`; return `url("data:image/svg+xml;utf8,${encodeURIComponent(s)}")`; }
function vShow(r) {
  VT.res = r; let left = 60; const b = $('#vRes'); if (!b) return;
  const draw = () => { b.innerHTML = `<div class="secure" style="margin-top:12px"><div class="wm" style="background-image:${wmark(r.viewer + ' · ' + r.at)}"></div><div class="tm"><span>${I.lock} 열람자 ${esc(r.viewer)} · ${esc(r.at)} · 기록됨</span><span>${left}초 뒤 지워짐 <a href="#" id="vX" style="color:#fff">지금 닫기</a></span></div>
    <table class="tb"><thead><tr><th>찾은 값</th><th>열</th><th>가명 번호</th><th>원래 번호</th></tr></thead><tbody>${r.items.map(x => x.found ? `<tr><td class="mono">${esc(x.q)}</td><td>${esc(x.col)}</td><td class="mono">${esc(x.pseudo)}</td><td class="mono"><b>${esc(x.orig)}</b></td></tr>` : `<tr><td class="mono">${esc(x.q)}</td><td colspan="3" class="muted">없음</td></tr>`).join('')}</tbody></table></div>`;
    const x = $('#vX'); if (x) x.onclick = e => { e.preventDefault(); vaultClear(); }; };
  draw(); clearInterval(VT.timer); VT.timer = setInterval(() => { left--; if (left <= 0 || !VT.res) return vaultClear(); const s = b.querySelector('.tm span:last-child'); if (s) s.firstChild.nodeValue = left + '초 뒤 지워짐 '; }, 1000);
  ['copy', 'cut', 'contextmenu', 'dragstart'].forEach(ev => b.addEventListener(ev, e => e.preventDefault()));
}
function vBind() {
  $$('[data-vs]').forEach(b => b.onclick = () => { vaultClear(); VT.sub = b.dataset.vs; if (VT.sub === 'acl' || VT.sub === 'views') { VT.acl = null; vaultDraw(); } else vRender(); });
  $$('[data-look]').forEach(b => b.onclick = () => { VT.cur = VT.sets.find(s => s.id === +b.dataset.look); VT.sub = 'look'; vRender(); });
  $$('[data-req]').forEach(b => b.onclick = () => { const s = VT.sets.find(x => x.id === +b.dataset.req);
    const m = modal(`<h2>${I.key}열람 신청 · ${esc(s.code)}</h2><p class="muted">관리책임자가 승인하면 정해진 기간 동안 조회할 수 있습니다.</p><label class="fl">필요한 이유 <textarea id="rqW" rows="3" maxlength="300" placeholder="예: 추적 관찰 대상자 확인 (IRB 승인번호 2026-xx)"></textarea></label><div class="bar2"><button class="btn" data-x>취소</button><button class="btn p" id="rqGo">신청</button></div>`);
    $('#rqGo', m).onclick = async () => { try { await api('deid', {op: 'key_req', set_id: s.id, reason: $('#rqW', m).value}); m.close(); toast('신청했습니다. 관리책임자에게 알림이 갔습니다'); vaultDraw(); } catch (e) { toast(e.message); } }; });
  $$('[data-kill]').forEach(b => b.onclick = () => { const s = VT.sets.find(x => x.id === +b.dataset.kill);
    const m = modal(`<h2>대응표 파기 · ${esc(s.code)}</h2><p>원래 번호 ${fmtN(s.n)}쌍을 <b>되돌릴 수 없게 지웁니다</b>. 이후 이 자료의 가명 번호는 누구인지 확인할 수 없습니다.</p><label class="fl">파기 사유 <input id="kW" placeholder="예: 보관 기한 만료 · 연구 종료"></label><label class="fl">확인을 위해 보관 번호 <b>${esc(s.code)}</b>를 입력 <input id="kC"></label><div class="bar2"><button class="btn" data-x>취소</button><button class="btn p" id="kGo" style="background:var(--bad);border-color:var(--bad)">파기</button></div>`);
    $('#kGo', m).onclick = async () => { if ($('#kC', m).value.trim() !== s.code) return toast('보관 번호가 맞지 않습니다'); try { await api('deid', {op: 'key_destroy', set_id: s.id, reason: $('#kW', m).value}); m.close(); toast('파기했습니다'); vaultDraw(); } catch (e) { toast(e.message); } }; });
  const un = $('#vUn'); if (un) { const go = async () => { try { const r = await api('deid', {op: 'key_unlock', password: $('#vPw').value}); VT.unlock = r.until; vRender(); } catch (e) { toast(e.message); } }; un.onclick = go; $('#vPw').onkeydown = e => { if (e.key === 'Enter') go(); }; }
  const g = $('#vGo'); if (g) g.onclick = async () => {
    const q = $('#vQ').value.split(/[\n,;\t]+/).map(s => s.trim()).filter(Boolean); if (!q.length) return toast('번호를 넣어 주세요'); if (q.length > 20) return toast('한 번에 20개까지입니다');
    try { const r = await api('deid', {op: 'key_lookup', set_id: VT.cur.id, dir: ($('input[name=vD]:checked') || {}).value, q, reason: $('#vW').value}); $('#vQ').value = ''; vShow(r); }
    catch (e) { if (/비밀번호/.test(e.message)) { VT.unlock = null; vRender(); } toast(e.message, 4000); } };
  $$('[data-ap],[data-dn],[data-rv]').forEach(b => b.onclick = async () => {
    const id = +(b.dataset.ap || b.dataset.dn || b.dataset.rv); const act = b.dataset.ap ? 'approve' : b.dataset.dn ? 'deny' : 'revoke';
    let note = ($('#vn' + id) || {}).value || ''; if (act === 'revoke') { note = prompt('회수 사유') || ''; if (!note) return; }
    try { await api('deid', {op: 'key_decide', act, id, note, until: ($('#vu' + id) || {}).value}); toast({approve: '승인했습니다', deny: '반려했습니다', revoke: '회수했습니다'}[act]); VT.acl = null; vaultDraw(); } catch (e) { toast(e.message); } });
  const gg = $('#gGo'); if (gg) gg.onclick = async () => { try { await api('deid', {op: 'key_decide', act: 'grant', user_id: +$('#gU').value, set_id: +$('#gS').value, until: $('#gT').value, note: $('#gN').value}); toast('권한을 주었습니다'); VT.acl = null; vaultDraw(); } catch (e) { toast(e.message); } };
}

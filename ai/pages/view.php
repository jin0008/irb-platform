<?php
$a = app_or_404((int)($_GET['id'] ?? 0));
$id = (int)$a['id'];
$risk = ai_risk($a);
$tier = $a['risk_tier'] ?: $a['risk_tier_auto'];
$req = open_request($id);
$myRv = row('SELECT * FROM ai_reviewers WHERE app_id=? AND user_id=? ORDER BY id DESC', [$id, me()['id']]);
$reviewers = rows('SELECT r.*, u.name FROM ai_reviewers r JOIN ai_users u ON u.id=r.user_id WHERE app_id=? ORDER BY CASE slot WHEN \'primary\' THEN 0 WHEN \'security\' THEN 1 ELSE 2 END', [$id]);
$files = rows('SELECT * FROM ai_files WHERE app_id=? ORDER BY id DESC', [$id]);
$decisions = rows('SELECT * FROM ai_decisions WHERE app_id=? ORDER BY id DESC', [$id]);
$reports = rows('SELECT * FROM ai_reports WHERE app_id=? ORDER BY id DESC', [$id]);
$parent = $a['parent_id'] ? row('SELECT * FROM ai_apps WHERE id=?', [$a['parent_id']]) : null;
$owner = is_owner($a);
$staff = is_staff();
$live = in_array($a['status'], LIVE_STATUSES, true);
$postPhase = in_array($a['status'], ['approved', 'pilot', 'suspended', 'expired', 'closed', 'revoked', 'replaced'], true);
$overdue = ($live && $a['next_report_due'] && $a['next_report_due'] < today()) ? (int)((strtotime(today()) - strtotime($a['next_report_due'])) / 86400) : 0;

$steps = ['draft' => '작성', 'submitted' => '접수·행정검토', 'in_review' => '심의', 'decided' => '판정·통보', 'live' => '운영·사후관리', 'end' => '종료'];
$stepOf = ['draft' => 'draft', 'submitted' => 'submitted', 'rereview' => 'submitted', 'returned' => 'submitted', 'in_review' => 'in_review',
    'supplement' => 'decided', 'supp_submitted' => 'decided', 'rejected' => 'decided', 'approved' => 'live', 'pilot' => 'live', 'suspended' => 'live',
    'expired' => 'end', 'closed' => 'end', 'revoked' => 'end', 'replaced' => 'end'];
$curStep = array_search($stepOf[$a['status']] ?? 'draft', array_keys($steps), true);

page_head($a['title']);
?>
<div class="pagehead">
  <div class="crumbs"><a href="<?= url('home') ?>">대시보드</a> / <?= h($a['app_no'] ?: '작성중') ?></div>
  <h1><?= h($a['title']) ?> <?= status_badge($a['status']) ?> <?= tier_badge($tier) ?></h1>
  <p class="muted"><?= h($a['dept']) ?> · 신청자 <?= h(user_name($a['applicant_id'])) ?> · <?= ['new' => '신규', 'change' => '변경심의', 'renewal' => '갱신'][$a['kind']] ?>
    <?= $a['review_type'] ? ' · ' . REVIEW_TYPES[$a['review_type']] : '' ?>
    <?= $parent ? ' · 원 승인 <a href="' . url('view', ['id' => $parent['id']]) . '">' . h($parent['approval_no'] ?: $parent['app_no']) . '</a>' : '' ?></p>
</div>
<ol class="stepper"><?php $i = 0; foreach ($steps as $k => $t): ?><li class="<?= $i < $curStep ? 'done' : ($i === $curStep ? 'cur' : '') ?>"><?= $t ?></li><?php $i++; endforeach; ?></ol>

<?php if ($risk['prohibited']): ?><div class="callout red"><b>금지 사용 해당</b> (규정 제13조)<ul><?php foreach ($risk['prohibited'] as $p): ?><li><?= h($p) ?></li><?php endforeach; ?></ul></div><?php endif; ?>
<?php if ($req): ?><div class="callout amber" id="request"><b><?= $req['kind'] === 'rereview' ? '재검토 요청' : '보완 요청' ?></b> <span class="muted small"><?= h($req['created_at']) ?></span><div><?= nl($req['items']) ?></div></div><?php endif; ?>
<?php if ($overdue): ?><div class="callout <?= $overdue > 60 ? 'red' : 'amber' ?>">정기보고가 <?= $overdue ?>일 지났습니다 (기한 <?= h($a['next_report_due']) ?>). <?= $overdue > 60 ? '규정 제28조에 따라 승인 정지 대상입니다.' : '30일을 넘기면 독촉, 60일을 넘기면 승인 정지 대상입니다.' ?></div><?php endif; ?>

<div class="layout2">
<div>

<?php /* ── 행정검토 (간사) ── */ if ($staff && $a['status'] === 'submitted'): ?>
<section class="card action" id="admin">
  <h2>행정검토</h2>
  <p class="small">자동 산정 <?= tier_badge($a['risk_tier_auto']) ?> → <?= $risk['review'] ? REVIEW_TYPES[$risk['review']] : '반려 대상' ?>. 서류 완결성과 등급을 확인하세요.</p>
  <?php if ($a['risk_tier_auto'] === 'X'): ?>
    <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="admin_return"><input type="hidden" name="id" value="<?= $id ?>">
      <label>반려 사유<textarea name="reason" rows="2"><?= h(implode("\n", $risk['prohibited'])) ?></textarea></label>
      <button class="btn danger" data-confirm="반려하면 심의 없이 종결됩니다.">반려 (제15조 ③)</button></form>
  <?php else: ?>
  <form method="post" class="assign"><?= csrf_field() ?><input type="hidden" name="a" value="assign"><input type="hidden" name="id" value="<?= $id ?>">
    <div class="row3">
      <label>위험등급<select name="tier"><?php foreach (['L', 'M', 'H'] as $t): ?><option value="<?= $t ?>" <?= $a['risk_tier_auto'] === $t ? 'selected' : '' ?>><?= $t ?> <?= TIERS[$t][0] ?></option><?php endforeach; ?></select></label>
      <label>심의 유형<select name="review_type"><?php foreach (REVIEW_TYPES as $k => $t): ?><option value="<?= $k ?>" <?= $risk['review'] === $k ? 'selected' : '' ?>><?= $t ?></option><?php endforeach; ?></select></label>
      <label>등급 조정 사유<input name="tier_note" placeholder="자동 등급과 다를 때 필수"></label>
    </div>
    <?php $revs = rows("SELECT id,name,dept,role FROM ai_users WHERE role IN ('reviewer','chair') AND active=1 AND id<>?", [$a['applicant_id']]); ?>
    <div class="row2">
      <label>주검토위원<select name="primary_id"><option value="">선택</option><?php foreach ($revs as $u): ?><option value="<?= $u['id'] ?>"><?= h($u['name'] . ' · ' . $u['dept']) ?></option><?php endforeach; ?></select></label>
      <label>보안검토위원 (의료정보팀)<select name="security_id"><option value="">선택</option><?php foreach ($revs as $u): ?><option value="<?= $u['id'] ?>"><?= h($u['name'] . ' · ' . $u['dept']) ?></option><?php endforeach; ?></select></label>
    </div>
    <p class="small muted">면제 확인은 위원장에게, 정규심의는 전체 위원에게 자동 배정됩니다. 신청자 본인은 배정에서 빠집니다.</p>
    <button class="btn primary">심의 배정</button>
  </form>
  <details><summary>재검토 요청 (서류 보완)</summary>
    <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="admin_request"><input type="hidden" name="id" value="<?= $id ?>">
      <textarea name="items" rows="3" placeholder="부족한 서류, 고칠 항목"></textarea><button class="btn">재검토 요청 보내기</button></form>
  </details>
  <?php endif; ?>
</section>
<?php endif; ?>

<?php /* ── 신청자: 재검토/보완 제출 + 변경대조표 ── */ if ($req): $diff = diff_rows(json_decode($req['snapshot'], true), $a); ?>
<section class="card action" id="changes">
  <h2>변경대조표 <small class="muted">요청 시점 대비 자동 생성</small></h2>
  <?php if ($owner): ?><p class="small">신청서를 <a href="<?= url('edit', ['id' => $id]) ?>">수정</a>하면 바뀐 항목이 아래에 나타납니다. 항목마다 변경 사유를 적고 제출하세요.</p><?php endif; ?>
  <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="resubmit"><input type="hidden" name="id" value="<?= $id ?>">
  <?php if ($diff): ?>
  <table class="diff"><thead><tr><th>항목</th><th>변경 전</th><th>변경 후</th><th>변경 사유</th></tr></thead><tbody>
  <?php foreach ($diff as $d): ?><tr><th><?= h($d['label']) ?></th><td class="before"><?= nl($d['before']) ?></td><td class="after"><?= nl($d['after']) ?></td>
    <td><?php if ($owner): ?><textarea name="reason[<?= h($d['field']) ?>]" rows="2" required></textarea><?php endif; ?></td></tr><?php endforeach; ?>
  </tbody></table>
  <?php else: ?><p class="empty">아직 바뀐 항목이 없습니다.</p><?php if ($owner): ?><label>바뀐 항목 없이 제출하는 사유 (예: 첨부 서류 보완)<input name="no_change_reason"></label><?php endif; endif; ?>
  <?php if ($owner): ?><div class="actions"><a class="btn" href="<?= url('edit', ['id' => $id]) ?>">신청서 수정</a><button class="btn primary" data-confirm="변경대조표와 함께 제출할까요?"><?= $req['kind'] === 'rereview' ? '재검토 제출' : '보완 제출' ?></button></div><?php endif; ?>
  </form>
</section>
<?php endif; ?>

<?php /* ── 보완 제출 확인 (간사) ── */ if ($staff && $a['status'] === 'supp_submitted'): ?>
<section class="card action"><h2>보완 제출 확인</h2>
  <p class="small">원 판정: <b><?= h(DECISIONS[$a['decision']] ?? '-') ?></b>. 아래 변경 이력을 확인하세요.</p>
  <form method="post" class="actions"><?= csrf_field() ?><input type="hidden" name="a" value="supp_confirm"><input type="hidden" name="id" value="<?= $id ?>">
    <?php if ($a['decision'] === 'conditional'): ?><button class="btn primary" name="go" value="approve" data-confirm="보완 이행을 확인하고 승인할까요?">보완 이행 확인 → 승인</button><?php endif; ?>
    <button class="btn" name="go" value="review">재심 회부</button></form>
</section>
<?php endif; ?>

<?php /* ── 심의의견 (검토위원) ── */ if ($myRv && $a['status'] === 'in_review'): $cl = json_decode($myRv['checklist'] ?? '{}', true) ?: []; ?>
<section class="card action" id="review"><h2>심의의견서 <small class="muted"><?= ['primary' => '주검토', 'security' => '보안검토', 'member' => '위원'][$myRv['slot']] ?></small></h2>
  <?php if ($myRv['submitted_at']): ?><p class="callout green small">제출 완료 (<?= h($myRv['submitted_at']) ?>). 판정 전까지 다시 고칠 수 있습니다.</p><?php endif; ?>
  <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="review_save"><input type="hidden" name="id" value="<?= $id ?>">
  <table class="checklist"><thead><tr><th>별표 1 심의 기준</th><th>적합</th><th>부적합</th><th>해당없음</th></tr></thead><tbody>
  <?php foreach (CHECKLIST as $k => $t): ?><tr><td><?= h($t) ?></td><?php foreach (['Y', 'N', 'NA'] as $o): ?><td class="c"><input type="radio" name="cl[<?= $k ?>]" value="<?= $o ?>" <?= ($cl[$k] ?? '') === $o ? 'checked' : '' ?> aria-label="<?= h($t . ' ' . $o) ?>"></td><?php endforeach; ?></tr><?php endforeach; ?>
  </tbody></table>
  <label>의견<textarea name="opinion" rows="4"><?= h($myRv['opinion']) ?></textarea></label>
  <div class="row2"><label>권고 판정<select name="recommendation"><option value="">선택</option><?php foreach (DECISIONS as $k => $t): ?><option value="<?= $k ?>" <?= $myRv['recommendation'] === $k ? 'selected' : '' ?>><?= $t ?></option><?php endforeach; ?></select></label>
  <?php if ($a['review_type'] === 'expedited'): ?><label class="opt"><input type="checkbox" name="wants_full" value="1" <?= $myRv['wants_full'] ? 'checked' : '' ?>> 정규심의로 넘기기 (제16조 ②)</label><?php endif; ?></div>
  <div class="actions"><button class="btn">임시 저장</button><button class="btn primary" name="final" value="1">제출</button></div>
  </form>
</section>
<?php endif; ?>

<?php /* ── 판정 (간사·위원장) ── */ if ($staff && $a['status'] === 'in_review'): ?>
<section class="card action" id="decide"><h2>판정</h2>
  <?php $sub = array_filter($reviewers, fn($r) => $r['submitted_at']); ?>
  <p class="small">검토의견 <?= count($sub) ?>/<?= count($reviewers) ?> 제출 ·
  <?php foreach ($sub as $r): ?><?= h($r['name']) ?>: <b><?= h(DECISIONS[$r['recommendation']] ?? '-') ?></b><?= $r['wants_full'] ? ' (정규 요청)' : '' ?> · <?php endforeach; ?></p>
  <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="decide"><input type="hidden" name="id" value="<?= $id ?>">
    <div class="chips decision"><?php foreach (DECISIONS as $k => $t): ?><label class="chip"><input type="radio" name="decision" value="<?= $k ?>" required> <?= $t ?></label><?php endforeach; ?></div>
    <div class="row2"><label>회의일 (정규심의)<input type="date" name="meeting_date"></label>
    <label>시범운영 기간(개월, 최대 3)<input type="number" name="pilot_months" min="1" max="3" value="3"></label></div>
    <label>시범운영 범위 (사용자·건수 제한)<input name="pilot_scope"></label>
    <label>판정 사유<textarea name="reason" rows="2"></textarea></label>
    <label>승인 조건 / 보완 사항<textarea name="conditions" rows="3" placeholder="조건부 승인·보완 후 재심이면 신청자에게 보완 요청으로 전달됩니다"></textarea></label>
    <button class="btn primary" data-confirm="판정을 저장하면 신청자에게 바로 통보됩니다.">판정 저장 및 통보</button>
  </form>
</section>
<?php endif; ?>

<?php /* ── 사후관리 ── */ if ($postPhase): ?>
<section class="card" id="post"><h2>사후관리</h2>
  <div class="approval">
    <div><div class="small muted">승인번호</div><div class="mono big"><?= h($a['approval_no']) ?></div></div>
    <div><div class="small muted">유효기간</div><div><?= h($a['approved_at']) ?> ~ <b><?= h($a['valid_until']) ?></b></div></div>
    <div><div class="small muted">정기보고</div><div><?= (int)$a['report_months'] ?>개월마다 · 다음 <b class="<?= $overdue ? 'red-t' : '' ?>"><?= h($a['next_report_due']) ?></b></div></div>
    <div><a class="btn small" href="<?= url('print', ['id' => $id]) ?>" target="_blank">승인서 보기</a></div>
  </div>
  <?php if ($a['conditions']): ?><p class="small"><b>승인 조건</b> <?= nl($a['conditions']) ?></p><?php endif; ?>
  <?php if ($a['pilot_scope']): ?><p class="small"><b>시범운영 범위</b> <?= h($a['pilot_scope']) ?></p><?php endif; ?>

  <?php if ($owner || $staff): ?>
  <div class="post-actions">
  <?php if (in_array($a['status'], ['approved', 'pilot', 'suspended'], true)): ?>
    <details open><summary>정기보고 (서식 4)</summary>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="report"><input type="hidden" name="kind" value="periodic"><input type="hidden" name="id" value="<?= $id ?>">
        <div class="row3"><label>기간 시작<input type="date" name="period_from"></label><label>기간 끝<input type="date" name="period_to" value="<?= today() ?>"></label><label>사용 건수<input type="number" name="usage_count" min="0"></label></div>
        <label>사람 확인 단계에서 수정·거절된 비율<input name="override_rate" placeholder="예: 12% (수정 46 / 380건)"></label>
        <label>오류 사례<textarea name="error_cases" rows="2"></textarea></label>
        <label>경미한 변경 내역 (프롬프트·화면 등)<textarea name="minor_changes" rows="2"></textarea></label>
        <label>사용자 의견 / 기타<textarea name="body" rows="2"></textarea></label>
        <button class="btn primary">정기보고 제출</button></form></details>
    <details><summary>사고보고 (서식 5) · 제출하면 즉시 운영 정지</summary>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="report"><input type="hidden" name="kind" value="incident"><input type="hidden" name="id" value="<?= $id ?>">
        <div class="row2"><label>유형<select name="incident_type"><?php foreach (INCIDENT_TYPES as $k => $t): ?><option value="<?= $k ?>"><?= $t ?></option><?php endforeach; ?></select></label>
        <label>발생 일시<input type="datetime-local" name="occurred_at"></label></div>
        <label>경위<textarea name="body" rows="3" required></textarea></label>
        <label>조치 내용<textarea name="action_taken" rows="2"></textarea></label>
        <button class="btn danger" data-confirm="사고보고를 제출하면 에이전트가 운영 정지 상태가 됩니다.">사고보고 제출</button></form></details>
    <details><summary>킬스위치 시험 기록</summary>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="report"><input type="hidden" name="kind" value="killswitch"><input type="hidden" name="id" value="<?= $id ?>">
        <div class="row2"><label>시험 일시<input type="datetime-local" name="occurred_at"></label><label>정지까지 걸린 시간<input name="override_rate" placeholder="예: 6분"></label></div>
        <label>결과<textarea name="body" rows="2"></textarea></label><button class="btn">기록</button></form></details>
    <?php if ($live): ?>
    <details><summary class="red-t">지금 운영 정지 (킬스위치)</summary>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="killswitch"><input type="hidden" name="id" value="<?= $id ?>">
        <label>사유<input name="reason" required></label><button class="btn danger" data-confirm="운영 정지 상태로 바꿉니다. 실제 계정·권한 회수도 함께 하세요.">운영 정지</button></form></details>
    <?php endif; ?>
    <details><summary>종료보고 (서식 6)</summary>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="report"><input type="hidden" name="kind" value="termination"><input type="hidden" name="id" value="<?= $id ?>">
        <label>종료 사유와 결과 요약<textarea name="body" rows="2" required></textarea></label>
        <label>계정·권한 회수, 데이터 파기 내역<textarea name="action_taken" rows="2" required></textarea></label>
        <button class="btn" data-confirm="종료보고를 제출하면 승인이 종료됩니다.">종료보고 제출</button></form></details>
  <?php endif; ?>
  <?php if ($owner && in_array($a['status'], ['approved', 'pilot', 'suspended', 'expired'], true)): ?>
    <form method="post" class="actions inline"><?= csrf_field() ?><input type="hidden" name="a" value="clone"><input type="hidden" name="id" value="<?= $id ?>">
      <button class="btn" name="kind" value="change">변경심의 신청</button><button class="btn" name="kind" value="renewal">갱신 신청</button></form>
  <?php endif; ?>
  </div>
  <?php endif; ?>

  <?php if (in_array(role(), ['chair', 'admin'], true) && in_array($a['status'], ['approved', 'pilot', 'suspended'], true)): ?>
  <form method="post" class="chair-ctl"><?= csrf_field() ?><input type="hidden" name="id" value="<?= $id ?>"><input type="hidden" name="a" value="set_status">
    <label>위원장 조치 사유<input name="reason"></label>
    <?php if ($a['status'] === 'pilot'): ?><button class="btn primary" name="to" value="promote" data-confirm="시범운영 결과를 확인하고 본승인으로 전환합니다.">본승인 전환</button><?php endif; ?>
    <?php if ($a['status'] === 'suspended'): ?><button class="btn" name="to" value="resume">운영 재개</button><?php else: ?><button class="btn" name="to" value="suspend">승인 정지</button><?php endif; ?>
    <button class="btn danger" name="to" value="revoke" data-confirm="승인을 취소합니다. 되돌릴 수 없습니다.">승인 취소</button></form>
  <?php endif; ?>

  <h3>보고 이력</h3>
  <?php if (!$reports): ?><p class="empty">보고가 없습니다.</p><?php endif; ?>
  <?php foreach ($reports as $r): ?>
  <div class="report <?= $r['kind'] ?>">
    <div><b><?= REPORT_KINDS[$r['kind']] ?></b> <span class="muted small"><?= h($r['created_at']) ?> · <?= h(user_name($r['created_by'])) ?></span>
      <?= $r['status'] === 'submitted' ? badge('확인 대기', 'amber') : ($r['status'] === 'acknowledged' ? badge('확인', 'green') : badge('조치 요구', 'red')) ?></div>
    <div class="small">
      <?= $r['period_from'] || $r['period_to'] ? '기간 ' . h($r['period_from']) . ' ~ ' . h($r['period_to']) . ' · ' : '' ?>
      <?= $r['usage_count'] !== null ? '사용 ' . (int)$r['usage_count'] . '건 · ' : '' ?><?= $r['override_rate'] ? h($r['override_rate']) . ' · ' : '' ?>
      <?= $r['incident_type'] ? h(INCIDENT_TYPES[$r['incident_type']]) . ' · ' : '' ?><?= $r['occurred_at'] ? h($r['occurred_at']) : '' ?></div>
    <?php foreach (['error_cases' => '오류 사례', 'minor_changes' => '경미한 변경', 'body' => '내용', 'action_taken' => '조치'] as $k => $l) if ($r[$k]) echo '<div class="small"><span class="muted">' . $l . '</span> ' . nl($r[$k]) . '</div>'; ?>
    <?php if ($r['reviewer_note']): ?><div class="small"><span class="muted">위원회 의견</span> <?= nl($r['reviewer_note']) ?></div><?php endif; ?>
    <?php if ($staff && $r['status'] === 'submitted'): ?>
    <form method="post" class="ack"><?= csrf_field() ?><input type="hidden" name="a" value="report_ack"><input type="hidden" name="report_id" value="<?= $r['id'] ?>">
      <input name="note" placeholder="위원회 의견"><button class="btn small" name="status" value="acknowledged">확인</button><button class="btn small" name="status" value="action_required">조치 요구</button></form>
    <?php endif; ?>
  </div>
  <?php endforeach; ?>
</section>
<?php endif; ?>

<section class="card" id="card"><h2>에이전트 명세서 <small class="muted">Agent Card</small>
  <?php if ($owner && in_array($a['status'], ['draft', 'rereview', 'supplement'], true)): ?><a class="btn small right" href="<?= url('edit', ['id' => $id]) ?>">수정</a><?php endif; ?></h2>
  <?php
  echo kv('목적', nl($a['purpose'])), kv('AI 없는 대안', nl($a['alternatives'])), kv('사용자 범위', nl($a['users_scope']));
  echo kv('사용 모델', h($a['model_name'] . ($a['vendor'] ? ' · ' . $a['vendor'] : ''))), kv('배포 형태', h(field_display('deploy_type', $a['deploy_type'])));
  echo kv('서버 위치', h($a['server_location'])), kv('입력정보 학습·저장', $a['train_on_input'] ? '<b class="red-t">예</b>' : '아니오'), kv('보관 기간', h($a['retention']));
  echo kv('데이터 등급', h(DATA_GRADES[(int)$a['data_grade']])), kv('접근 데이터', nl($a['data_items'])), kv('자율성 등급', h(AUTO_GRADES[(int)$a['autonomy_grade']]));
  echo kv('권한', h(field_display('perms', $a['perms']))), kv('연동 도구', nl($a['tools']));
  echo kv('사람 확인 지점', nl($a['human_checkpoint'])), kv('기록', nl($a['log_plan'])), kv('킬스위치', nl($a['killswitch_plan']));
  echo kv('운영책임자 / 대리자', h($a['owner_name'] . ' / ' . $a['deputy_name'])), kv('환자 고지', nl($a['patient_notice']));
  echo kv('사전 검증', h(($a['test_cases'] !== null ? $a['test_cases'] . '건 · ' : '') . $a['test_error_rate']) . ($a['test_summary'] ? '<br>' . nl($a['test_summary']) : ''));
  echo kv('연계 심의', h(trim(($a['irb_no'] ? 'IRB ' . $a['irb_no'] : '') . ' ' . ($a['drb_no'] ? 'DRB ' . $a['drb_no'] : ''))));
  ?>
</section>

<?php if ($parent && $a['kind'] !== 'new'): $pd = diff_rows($parent, $a); ?>
<section class="card"><h2>원 승인 대비 변경 내용 <small class="muted"><?= h($parent['approval_no']) ?></small></h2>
  <?php if ($pd): ?><table class="diff"><thead><tr><th>항목</th><th>원 승인</th><th>이번 신청</th></tr></thead><tbody>
  <?php foreach ($pd as $d): ?><tr><th><?= h($d['label']) ?></th><td class="before"><?= nl($d['before']) ?></td><td class="after"><?= nl($d['after']) ?></td></tr><?php endforeach; ?></tbody></table>
  <?php else: ?><p class="empty">원 승인과 같은 내용입니다.</p><?php endif; ?>
</section>
<?php endif; ?>

<?php $hist = rows('SELECT c.*, r.kind rk, r.items FROM ai_changes c LEFT JOIN ai_requests r ON r.id=c.request_id WHERE c.app_id=? ORDER BY c.id', [$id]);
if ($hist): $grouped = []; foreach ($hist as $c) $grouped[$c['request_id']][] = $c; ?>
<section class="card"><h2>제출된 변경대조표</h2>
  <?php foreach ($grouped as $rid => $list): ?>
  <h3><?= $list[0]['rk'] === 'rereview' ? '재검토' : '보완' ?> 제출 <span class="muted small"><?= h($list[0]['created_at']) ?></span></h3>
  <table class="diff"><thead><tr><th>항목</th><th>변경 전</th><th>변경 후</th><th>사유</th></tr></thead><tbody>
  <?php foreach ($list as $c): ?><tr><th><?= h(TRACKED[$c['field']] ?? '변경 없음') ?></th><td class="before"><?= nl($c['before_val']) ?></td><td class="after"><?= nl($c['after_val']) ?></td><td><?= nl($c['reason']) ?></td></tr><?php endforeach; ?>
  </tbody></table>
  <?php endforeach; ?>
</section>
<?php endif; ?>

<?php if (is_member() && $reviewers): ?>
<section class="card"><h2>검토의견 <small class="muted">위원만 볼 수 있음</small></h2>
  <?php foreach ($reviewers as $r): $cl = json_decode($r['checklist'] ?? '{}', true) ?: []; $n = count(array_filter($cl, fn($x) => $x === 'N')); ?>
  <div class="review-row"><b><?= h($r['name']) ?></b> <span class="muted small"><?= ['primary' => '주검토', 'security' => '보안검토', 'member' => '위원'][$r['slot']] ?></span>
    <?= $r['submitted_at'] ? badge(DECISIONS[$r['recommendation']] ?? '-', 'blue') . ($n ? ' ' . badge("부적합 $n", 'red') : '') : badge('미제출', 'gray') ?>
    <?php if ($r['opinion'] && ($r['submitted_at'] || (int)$r['user_id'] === (int)me()['id'])): ?><div class="small"><?= nl($r['opinion']) ?></div><?php endif; ?></div>
  <?php endforeach; ?>
</section>
<?php endif; ?>
</div>

<aside>
  <section class="card"><h3>위험등급 산정</h3>
    <div class="tier-big <?= TIERS[$a['risk_tier_auto'] ?: 'L'][1] ?>"><?= h($a['risk_tier_auto'] ?: '-') ?></div>
    <ul class="small reasons"><?php foreach ($risk['reasons'] as $r): ?><li><?= h($r) ?></li><?php endforeach; ?></ul>
    <?php if ($a['risk_tier'] && $a['risk_tier'] !== $a['risk_tier_auto']): ?><p class="small">위원회 조정 → <b><?= h($a['risk_tier']) ?></b><br><span class="muted"><?= h($a['tier_note']) ?></span></p><?php endif; ?>
  </section>

  <section class="card" id="files"><h3>첨부</h3>
    <?php foreach ($files as $f): ?><div class="file"><a href="<?= url('file', ['id' => $f['id']]) ?>"><?= h($f['orig_name']) ?></a>
      <div class="small muted"><?= h(FILE_KINDS[$f['kind']] ?? $f['kind']) ?> · <?= round($f['size'] / 1024) ?>KB · <span class="mono" title="SHA-256"><?= h(substr($f['sha256'], 0, 12)) ?></span></div></div><?php endforeach; ?>
    <?php if (!$files): ?><p class="empty small">첨부 없음</p><?php endif; ?>
    <?php if (($owner || $staff) && !in_array($a['status'], ['closed', 'revoked', 'replaced', 'rejected', 'returned'], true)): ?>
    <form method="post" enctype="multipart/form-data" class="upload"><?= csrf_field() ?><input type="hidden" name="a" value="upload"><input type="hidden" name="id" value="<?= $id ?>">
      <select name="kind"><?php foreach (FILE_KINDS as $k => $t): ?><option value="<?= $k ?>"><?= $t ?></option><?php endforeach; ?></select>
      <input type="file" name="file" required><button class="btn small">첨부</button></form>
    <?php endif; ?>
  </section>

  <?php if ($decisions): ?><section class="card"><h3>판정·통보</h3>
    <?php foreach ($decisions as $d): ?><div class="decision-row"><b><?= h(DECISIONS[$d['decision']] ?? $d['decision']) ?></b> <span class="muted small"><?= h(substr($d['created_at'], 0, 10)) ?></span>
      <?php if ($d['reason']): ?><div class="small"><?= nl($d['reason']) ?></div><?php endif; ?><?php if ($d['conditions']): ?><div class="small muted"><?= nl($d['conditions']) ?></div><?php endif; ?></div><?php endforeach; ?>
    <?php if ($owner && in_array($a['status'], ['rejected', 'returned'], true)): ?>
    <details><summary>이의신청 (통보 후 30일 이내)</summary><form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="report"><input type="hidden" name="kind" value="appeal"><input type="hidden" name="id" value="<?= $id ?>">
      <textarea name="body" rows="3" required placeholder="사유와 근거"></textarea><button class="btn small">제출</button></form></details>
    <?php endif; ?>
  </section><?php endif; ?>

  <section class="card"><h3>처리 이력</h3><ol class="timeline">
    <?php foreach (rows('SELECT * FROM ai_audit WHERE app_id=? ORDER BY id DESC LIMIT 40', [$id]) as $l): ?>
    <li><span class="small muted"><?= h(substr($l['created_at'], 5, 11)) ?></span> <?= h(user_name($l['user_id']) ?: '시스템') ?> · <?= h(action_label($l['action'])) ?><?= $l['detail'] ? '<div class="small muted">' . h(mb_strimwidth($l['detail'], 0, 120, '…')) . '</div>' : '' ?></li>
    <?php endforeach; ?></ol></section>
</aside>
</div>
<?php page_foot();

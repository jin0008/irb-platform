<?php
page_head('대시보드');
$me = me();
$mine = rows('SELECT * FROM ai_apps WHERE applicant_id=? ORDER BY updated_at DESC', [$me['id']]);
$todo = array_filter($mine, fn($a) => in_array($a['status'], ['draft', 'rereview', 'supplement'], true));
$dueSoon = array_filter($mine, fn($a) => in_array($a['status'], LIVE_STATUSES, true) && $a['next_report_due'] && $a['next_report_due'] <= date('Y-m-d', strtotime('+30 days')));
?>
<div class="pagehead"><h1>안녕하세요, <?= h($me['name']) ?>님</h1>
<p class="muted">원내에서 AI 에이전트를 쓰기 전 심의를 받고, 승인 후에는 정기보고로 관리합니다. <a href="<?= url('rule') ?>">운영 규정 보기</a></p></div>

<?php if (is_member()):
    $c = fn($sql, $p = []) => (int)val($sql, $p);
    $tiles = [
        ['접수·행정검토 대기', $c("SELECT COUNT(*) FROM ai_apps WHERE status='submitted'"), url('queue', ['t' => 'submitted']), 'blue'],
        ['심의중', $c("SELECT COUNT(*) FROM ai_apps WHERE status='in_review'"), url('queue', ['t' => 'in_review']), 'blue'],
        ['보완 대기·제출', $c("SELECT COUNT(*) FROM ai_apps WHERE status IN ('rereview','supplement','supp_submitted')"), url('queue', ['t' => 'supp']), 'amber'],
        ['정기보고 지연', $c("SELECT COUNT(*) FROM ai_apps WHERE status IN ('approved','pilot') AND next_report_due < ?", [today()]), url('post'), 'red'],
        ['확인 대기 보고', $c("SELECT COUNT(*) FROM ai_reports WHERE status='submitted'"), url('post'), 'amber'],
        ['운영 중 에이전트', $c("SELECT COUNT(*) FROM ai_apps WHERE status IN ('approved','pilot')"), url('registry'), 'green'],
    ];
    $mineReview = rows("SELECT a.* FROM ai_reviewers r JOIN ai_apps a ON a.id=r.app_id WHERE r.user_id=? AND r.submitted_at IS NULL AND a.status='in_review' ORDER BY a.updated_at", [$me['id']]);
?>
<div class="tiles"><?php foreach ($tiles as [$t, $n, $u, $col]): ?><a class="tile <?= $n ? $col : '' ?>" href="<?= $u ?>"><div class="n"><?= $n ?></div><div class="t"><?= h($t) ?></div></a><?php endforeach; ?></div>
<?php if (!$me['coi_signed_at'] || $me['coi_signed_at'] < date('Y-01-01')): ?>
<form method="post" class="callout amber"><?= csrf_field() ?><input type="hidden" name="a" value="coi_sign">올해 이해상충 서약(서식 7)을 아직 내지 않았습니다. 신청자·공동개발자·공급 업체와 이해관계가 있으면 해당 건의 검토와 의결에서 빠집니다. <button class="btn small">서약 제출</button></form>
<?php endif; ?>
<section class="card"><h2>내 검토 차례 <span class="count"><?= count($mineReview) ?></span></h2><?php app_table($mineReview); ?></section>
<?php endif; ?>

<?php if ($todo): ?><section class="card"><h2>내가 처리할 신청</h2><?php app_table(array_values($todo), false); ?></section><?php endif; ?>
<?php if ($dueSoon): ?><section class="card"><h2>30일 안에 정기보고 기한</h2>
  <?php foreach ($dueSoon as $a): ?><div class="due"><a href="<?= url('view', ['id' => $a['id']]) ?>#post"><?= h($a['title']) ?></a> <span class="<?= $a['next_report_due'] < today() ? 'red-t' : 'muted' ?>"><?= h($a['next_report_due']) ?></span></div><?php endforeach; ?>
</section><?php endif; ?>

<section class="card"><h2>내 신청 <a class="btn small right primary" href="<?= url('new') ?>">새 신청</a></h2><?php app_table($mine, false); ?></section>

<section class="card guide"><h2>무엇을 심의받나요?</h2>
<div class="row3">
  <div><b>신고만 (저위험)</b><p class="small">환자정보 없이 초안·요약만 하는 에이전트. 5영업일 안에 면제 확인.</p></div>
  <div><b>신속심의 (중위험)</b><p class="small">가명정보를 쓰거나, 식별 환자정보를 건별로 다루되 사람이 승인한 뒤 반영. 10영업일.</p></div>
  <div><b>정규심의 (고위험)</b><p class="small">오더·처방에 관여하거나 환자에게 직접 응답, 대량 처리, 외부 기관 송수신. 월 1회 회의.</p></div>
</div>
<p class="small red-t">환자정보를 해외 서버나 개인 계정 ChatGPT 같은 일반 구독형 서비스에 넣는 것은 심의 대상이 아니라 금지입니다.</p>
</section>
<?php page_foot();

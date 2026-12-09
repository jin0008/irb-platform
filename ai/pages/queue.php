<?php
require_role(['secretary', 'chair', 'admin', 'reviewer']);
$tabs = ['submitted' => ['접수·행정검토', ['submitted']], 'in_review' => ['심의중', ['in_review']],
    'supp' => ['재검토·보완', ['rereview', 'supplement', 'supp_submitted']], 'done' => ['판정 완료', ['approved', 'pilot', 'rejected', 'returned']],
    'all' => ['전체', array_keys(STATUS)]];
$t = array_key_exists($_GET['t'] ?? '', $tabs) ? $_GET['t'] : 'submitted';
$st = $tabs[$t][1];
$in = implode(',', array_fill(0, count($st), '?'));
$list = rows("SELECT * FROM ai_apps WHERE status IN ($in) AND status<>'draft' ORDER BY COALESCE(submitted_at, updated_at)", $st);
page_head('심의 업무');
?>
<div class="pagehead"><h1>심의 업무</h1>
<p class="muted">위원회: <?= h(setting('committee_name')) ?> (<?= setting('committee_mode') === 'B' ? 'B안 · 상위 위원회 산하 소위원회' : 'A안 · 독립 위원회' ?>)</p></div>
<nav class="tabs"><?php foreach ($tabs as $k => [$label, $s]): $in2 = implode(',', array_fill(0, count($s), '?')); $n = (int)val("SELECT COUNT(*) FROM ai_apps WHERE status IN ($in2) AND status<>'draft'", $s); ?>
<a class="<?= $k === $t ? 'on' : '' ?>" href="<?= url('queue', ['t' => $k]) ?>"><?= $label ?> <span class="count"><?= $n ?></span></a><?php endforeach; ?></nav>
<section class="card">
<?php if ($t === 'submitted' && $list): ?><p class="small muted">행정검토 기한: 접수 후 3영업일 (제15조)</p><?php endif; ?>
<?php if ($t === 'submitted' || $t === 'in_review'): ?>
<table class="list"><thead><tr><th>접수번호</th><th>과제명</th><th>신청자</th><th>등급</th><th>유형</th><th>접수일</th><th>경과</th><th>검토</th></tr></thead><tbody>
<?php foreach ($list as $a): $days = $a['submitted_at'] ? (int)((time() - strtotime($a['submitted_at'])) / 86400) : 0;
  $rv = rows('SELECT submitted_at FROM ai_reviewers WHERE app_id=?', [$a['id']]); $done = count(array_filter($rv, fn($r) => $r['submitted_at'])); ?>
<tr><td class="mono"><?= h($a['app_no']) ?></td><td><a href="<?= url('view', ['id' => $a['id']]) ?>"><?= h($a['title']) ?></a></td>
<td><?= h(user_name($a['applicant_id'])) ?><br><small class="muted"><?= h($a['dept']) ?></small></td>
<td><?= tier_badge($a['risk_tier'] ?: $a['risk_tier_auto']) ?></td><td><?= h(REVIEW_TYPES[$a['review_type']] ?? '-') ?></td>
<td class="muted"><?= h(substr((string)$a['submitted_at'], 0, 10)) ?></td><td><?= $days ?>일</td><td><?= $rv ? "$done/" . count($rv) : '-' ?></td></tr>
<?php endforeach; ?></tbody></table><?php if (!$list) echo '<p class="empty">해당 건이 없습니다.</p>'; ?>
<?php else: app_table($list); endif; ?>
</section>
<?php page_foot();

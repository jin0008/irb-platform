<?php
require_role(['secretary', 'chair', 'admin', 'reviewer']);
page_head('사후관리');
$live = rows("SELECT * FROM ai_apps WHERE status IN ('approved','pilot','suspended') ORDER BY next_report_due");
$pending = rows("SELECT r.*, a.title FROM ai_reports r JOIN ai_apps a ON a.id=r.app_id WHERE r.status='submitted' ORDER BY CASE r.kind WHEN 'incident' THEN 0 ELSE 1 END, r.id");
$expiring = rows("SELECT * FROM ai_apps WHERE status IN ('approved','pilot') AND valid_until <= ? ORDER BY valid_until", [date('Y-m-d', strtotime('+60 days'))]);
$audit = rows("SELECT a.* FROM ai_apps a WHERE status IN ('approved','pilot') ORDER BY CASE risk_tier WHEN 'H' THEN 0 WHEN 'M' THEN 1 ELSE 2 END, approved_at");
?>
<div class="pagehead"><h1>사후관리</h1><p class="muted">정기보고 기한, 보고 확인, 유효기간 만료를 한 화면에서 봅니다.</p></div>

<section class="card"><h2>확인할 보고 <span class="count"><?= count($pending) ?></span></h2>
<?php if (!$pending): ?><p class="empty">없습니다.</p><?php endif; ?>
<table class="list"><tbody><?php foreach ($pending as $r): ?>
<tr class="<?= $r['kind'] === 'incident' ? 'hot' : '' ?>"><td><?= $r['kind'] === 'incident' ? badge('사고', 'red') : badge(REPORT_KINDS[$r['kind']], 'blue') ?></td>
<td><a href="<?= url('view', ['id' => $r['app_id']]) ?>#post"><?= h($r['title']) ?></a></td><td class="muted"><?= h($r['created_at']) ?></td></tr>
<?php endforeach; ?></tbody></table></section>

<section class="card"><h2>운영 중인 에이전트와 정기보고</h2>
<table class="list"><thead><tr><th>승인번호</th><th>과제명</th><th>등급</th><th>상태</th><th>보고 주기</th><th>다음 기한</th><th>지연</th><th>유효기간</th></tr></thead><tbody>
<?php foreach ($live as $a): $od = $a['next_report_due'] && $a['next_report_due'] < today() ? (int)((strtotime(today()) - strtotime($a['next_report_due'])) / 86400) : 0; ?>
<tr class="<?= $od > 60 ? 'hot' : '' ?>"><td class="mono"><?= h($a['approval_no']) ?></td><td><a href="<?= url('view', ['id' => $a['id']]) ?>#post"><?= h($a['title']) ?></a></td>
<td><?= tier_badge($a['risk_tier']) ?></td><td><?= status_badge($a['status']) ?></td><td><?= (int)$a['report_months'] ?>개월</td>
<td><?= h($a['next_report_due']) ?></td><td><?= $od ? '<b class="' . ($od > 60 ? 'red-t' : 'amber-t') . '">' . $od . '일</b>' : '-' ?></td><td><?= h($a['valid_until']) ?></td></tr>
<?php endforeach; ?></tbody></table><?php if (!$live) echo '<p class="empty">운영 중인 에이전트가 없습니다.</p>'; ?></section>

<section class="card"><h2>60일 안에 유효기간 만료</h2>
<?php foreach ($expiring as $a): ?><div class="due"><a href="<?= url('view', ['id' => $a['id']]) ?>"><?= h($a['title']) ?></a> <span class="muted"><?= h($a['valid_until']) ?></span></div><?php endforeach; ?>
<?php if (!$expiring) echo '<p class="empty">없습니다.</p>'; ?></section>

<section class="card"><h2>점검 대상 (제27조)</h2>
<p class="small muted">고위험은 연 1회 이상, 나머지는 무작위로 골라 기록 표본·권한 설정·킬스위치를 점검합니다.</p>
<?php $pick = array_filter($audit, fn($a) => $a['risk_tier'] === 'H'); $rest = array_values(array_filter($audit, fn($a) => $a['risk_tier'] !== 'H'));
if ($rest) { mt_srand((int)date('Y') * 100 + (int)date('n')); $pick[] = $rest[mt_rand(0, count($rest) - 1)]; } ?>
<?php foreach ($pick as $a): ?><div class="due"><a href="<?= url('view', ['id' => $a['id']]) ?>"><?= h($a['title']) ?></a> <?= tier_badge($a['risk_tier']) ?> <?= $a['risk_tier'] !== 'H' ? '<span class="small muted">이달의 무작위 선정</span>' : '' ?></div><?php endforeach; ?>
<?php if (!$pick) echo '<p class="empty">없습니다.</p>'; ?></section>
<?php page_foot();

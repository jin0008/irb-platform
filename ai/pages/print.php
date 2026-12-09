<?php
$a = app_or_404((int)($_GET['id'] ?? 0));
if (!$a['approval_no']) exit('승인되지 않은 건입니다.');
$d = row("SELECT * FROM ai_decisions WHERE app_id=? AND decision IN ('approved','pilot') ORDER BY id DESC", [$a['id']]);
$fp = hash('sha256', implode('|', [$a['approval_no'], $a['title'], $a['approved_at'], $a['valid_until'], $a['data_grade'], $a['autonomy_grade'], $a['perms']]));
?><!doctype html><html lang="ko"><head><meta charset="utf-8"><title>승인서 <?= h($a['approval_no']) ?></title><link rel="stylesheet" href="assets/app.css"></head>
<body class="print"><div class="cert">
<div class="cert-org"><?= h(AI_ORG_NAME) ?> <?= h(setting('committee_name')) ?></div>
<h1>AI 에이전트 운영 승인서</h1>
<table>
<tr><th>승인번호</th><td class="mono"><?= h($a['approval_no']) ?></td></tr>
<tr><th>에이전트</th><td><?= h($a['title']) ?></td></tr>
<tr><th>신청 부서 / 신청자</th><td><?= h($a['dept']) ?> / <?= h(user_name($a['applicant_id'])) ?></td></tr>
<tr><th>운영책임자 / 대리자</th><td><?= h($a['owner_name']) ?> / <?= h($a['deputy_name']) ?></td></tr>
<tr><th>판정</th><td><?= h(DECISIONS[$a['decision']] ?? '승인') ?> · 위험등급 <?= h($a['risk_tier']) ?> (<?= h(TIERS[$a['risk_tier']][0] ?? '') ?>)</td></tr>
<tr><th>승인된 데이터</th><td><?= h(DATA_GRADES[(int)$a['data_grade']]) ?><br><small><?= nl($a['data_items']) ?></small></td></tr>
<tr><th>승인된 권한</th><td><?= h(AUTO_GRADES[(int)$a['autonomy_grade']]) ?><br><small><?= h(field_display('perms', $a['perms'])) ?></small></td></tr>
<tr><th>모델 / 처리 위치</th><td><?= h($a['model_name']) ?> · <?= h($a['server_location']) ?></td></tr>
<tr><th>유효기간</th><td><?= h($a['approved_at']) ?> ~ <?= h($a['valid_until']) ?></td></tr>
<tr><th>정기보고</th><td><?= (int)$a['report_months'] ?>개월마다 (첫 기한 <?= h($a['next_report_due']) ?>)</td></tr>
<?php if ($a['conditions']): ?><tr><th>승인 조건</th><td><?= nl($a['conditions']) ?></td></tr><?php endif; ?>
<?php if ($a['pilot_scope']): ?><tr><th>시범운영 범위</th><td><?= h($a['pilot_scope']) ?></td></tr><?php endif; ?>
</table>
<p class="cert-note">승인 범위를 넘는 데이터·권한·사용자 확대, 모델 교체는 사전 변경심의 대상입니다. 사고 발생 시 즉시 운영을 멈추고 24시간 안에 보고합니다. 에이전트 화면에 승인번호를 표시하세요.</p>
<div class="cert-sign"><?= h(substr((string)($d['created_at'] ?? $a['approved_at']), 0, 10)) ?><br><b><?= h(setting('committee_name')) ?> 위원장</b></div>
<div class="cert-fp">문서 지문 SHA-256 <span class="mono"><?= h($fp) ?></span></div>
</div><p class="noprint" style="text-align:center"><button data-print class="btn">인쇄 / PDF 저장</button></p><script src="assets/app.js"></script></body></html>

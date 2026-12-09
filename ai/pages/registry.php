<?php
page_head('승인 등록부');
$list = rows("SELECT * FROM ai_apps WHERE approval_no IS NOT NULL AND status IN ('approved','pilot','suspended','expired','revoked','closed') ORDER BY approved_at DESC");
?>
<div class="pagehead"><h1>AI 에이전트 승인 등록부</h1>
<p class="muted">원내에서 쓸 수 있는 에이전트 목록입니다 (규정 제30조). 화면에 승인번호가 없는 AI 도구로 환자정보를 다루지 마세요.</p></div>
<section class="card">
<table class="list"><thead><tr><th>승인번호</th><th>에이전트</th><th>부서</th><th>등급</th><th>데이터 / 자율성</th><th>운영책임자</th><th>유효기간</th><th>상태</th></tr></thead><tbody>
<?php foreach ($list as $a): ?>
<tr><td class="mono"><?= h($a['approval_no']) ?></td>
<td><?= can_view_app($a) ? '<a href="' . url('view', ['id' => $a['id']]) . '">' . h($a['title']) . '</a>' : h($a['title']) ?><br><small class="muted"><?= h($a['model_name']) ?></small></td>
<td><?= h($a['dept']) ?></td><td><?= tier_badge($a['risk_tier']) ?></td><td>D<?= (int)$a['data_grade'] ?> / A<?= (int)$a['autonomy_grade'] ?></td>
<td><?= h($a['owner_name']) ?></td><td><?= h($a['valid_until']) ?></td><td><?= status_badge($a['status']) ?></td></tr>
<?php endforeach; ?></tbody></table>
<?php if (!$list) echo '<p class="empty">아직 승인된 에이전트가 없습니다.</p>'; ?>
</section>
<?php page_foot();

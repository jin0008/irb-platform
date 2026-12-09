<?php
require_role(['admin']);
page_head('설정');
$users = rows('SELECT * FROM ai_users ORDER BY id');
$roles = ['applicant' => '신청자', 'secretary' => '간사', 'reviewer' => '위원', 'chair' => '위원장', 'admin' => '관리자'];
?>
<div class="pagehead"><h1>설정</h1></div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="a" value="settings">
<h2>심의기구 (규정 제2장)</h2>
<div class="row2">
  <fieldset><legend>구성 방식</legend>
    <label class="opt"><input type="radio" name="committee_mode" value="A" <?= setting('committee_mode') !== 'B' ? 'checked' : '' ?>> A안 · AI거버넌스위원회 신설 (병원장 직속)</label>
    <label class="opt"><input type="radio" name="committee_mode" value="B" <?= setting('committee_mode') === 'B' ? 'checked' : '' ?>> B안 · DRB/개인정보보호위원회 산하 AI소위원회</label></fieldset>
  <label>위원회 이름<input name="committee_name" value="<?= h(setting('committee_name')) ?>"></label>
</div>
<h2>모델 목록 <span class="small muted">(신청서의 ‘공급 업체 › 모델 · 버전’ 선택지)</span></h2>
<label>한 줄에 <code>업체 | 모델1, 모델2</code> — 새 모델이 나오면 여기에 추가하세요. 비우면 기본 목록을 씁니다.
<textarea name="model_catalog" rows="8" class="mono"><?= h(trim((string)setting('model_catalog', '')) ?: MODEL_CATALOG_DEFAULT) ?></textarea></label>
<h2>사용자와 역할</h2>
<table class="list"><thead><tr><th>이름</th><th>부서</th><th>이메일</th><th>역할</th><th>이해상충 서약</th></tr></thead><tbody>
<?php foreach ($users as $u): ?><tr><td><?= h($u['name']) ?></td><td><?= h($u['dept']) ?></td><td><?= h($u['email']) ?></td>
<td><select name="role[<?= $u['id'] ?>]"><?php foreach ($roles as $k => $t): ?><option value="<?= $k ?>" <?= $u['role'] === $k ? 'selected' : '' ?>><?= $t ?></option><?php endforeach; ?></select></td>
<td class="muted"><?= h(substr((string)$u['coi_signed_at'], 0, 10)) ?></td></tr><?php endforeach; ?>
<tr><td><input name="new_name" placeholder="새 사용자 이름"></td><td><input name="new_dept" placeholder="부서"></td><td><input name="new_email" placeholder="이메일"></td>
<td><select name="new_role"><?php foreach ($roles as $k => $t): ?><option value="<?= $k ?>"><?= $t ?></option><?php endforeach; ?></select></td><td></td></tr>
</tbody></table>
<p class="small muted">포털과 연동하면 처음 접속한 사용자는 신청자로 자동 등록되고, 여기서 역할을 바꿉니다.</p>
<button class="btn primary">저장</button>
</form>
<section class="card"><h2>최근 시스템 기록</h2><ol class="timeline">
<?php foreach (rows('SELECT * FROM ai_audit ORDER BY id DESC LIMIT 30') as $l): ?><li><span class="small muted"><?= h($l['created_at']) ?></span> <?= h(user_name($l['user_id']) ?: '시스템') ?> · <?= h(action_label($l['action'])) ?> <?= $l['app_id'] ? '<a href="' . url('view', ['id' => $l['app_id']]) . '">#' . (int)$l['app_id'] . '</a>' : '' ?> <span class="small muted"><?= h(mb_strimwidth((string)$l['detail'], 0, 80, '…')) ?></span></li><?php endforeach; ?>
</ol></section>
<?php page_foot();

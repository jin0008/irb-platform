<?php
function page_head(string $title): void {
    $me = me();
    $unread = $me ? (int)val('SELECT COUNT(*) FROM ai_notices WHERE user_id=? AND read_at IS NULL', [$me['id']]) : 0;
    $cur = $_GET['p'] ?? 'home';
    $nav = ['home' => '대시보드', 'new' => '새 신청', 'registry' => '승인 등록부', 'rule' => '운영 규정'];
    if (is_member()) $nav = ['home' => '대시보드', 'queue' => '심의 업무', 'post' => '사후관리'] + $nav;
    if (role() === 'admin') $nav['settings'] = '설정';
    ?>
<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= h($title) ?> · AI 에이전트 심의</title>
<link rel="stylesheet" href="assets/app.css">
</head><body>
<header class="top">
  <a class="portal" href="<?= h(AI_PORTAL_URL) ?>" title="연구지원 포털">← 포털</a>
  <div class="brand"><a href="<?= url('home') ?>"><span class="logo">AI</span> 에이전트 심의 <small><?= h(setting('committee_name', 'AI거버넌스위원회')) ?></small></a></div>
  <nav><?php foreach ($nav as $k => $v): ?><a class="<?= $cur === $k ? 'on' : '' ?>" href="<?= url($k) ?>"><?= h($v) ?></a><?php endforeach; ?></nav>
  <div class="who">
    <a class="bell" href="<?= url('notices') ?>" title="알림">알림<?= $unread ? '<b>' . $unread . '</b>' : '' ?></a>
    <?php if (AI_DEMO_MODE && empty($_SESSION[AI_PORTAL_SESSION_KEY])): ?>
      <form method="post" action="<?= url('home') ?>" class="demo"><?= csrf_field() ?><input type="hidden" name="a" value="demo_login">
        <select name="uid" aria-label="데모 사용자 전환">
          <?php foreach (rows('SELECT id,name,role FROM ai_users WHERE active=1 ORDER BY id') as $u): ?>
            <option value="<?= $u['id'] ?>" <?= $u['id'] == $me['id'] ? 'selected' : '' ?>><?= h($u['name']) ?></option>
          <?php endforeach; ?>
        </select></form>
    <?php else: ?><span><?= h($me['name'] ?? '') ?></span> <a class="out" href="?logout=1" title="AI 심의에서 나가기">나가기</a><?php endif; ?>
  </div>
</header>
<main>
<?php if ($f = flash()): ?><div class="flash <?= h($f[1]) ?>"><?= h($f[0]) ?></div><?php endif;
}

function page_foot(): void { ?>
</main>
<footer class="foot"><?= h(AI_ORG_NAME) ?> AI 에이전트 심의 시스템 · 만든이 <?= h(AI_MAKER) ?></footer>
<script src="assets/app.js"></script>
</body></html>
<?php }

function kv(string $label, string $html): string {
    return '<div class="kv"><div class="k">' . h($label) . '</div><div class="v">' . ($html === '' ? '<span class="muted">-</span>' : $html) . '</div></div>';
}
function app_table(array $list, bool $showApplicant = true): void {
    if (!$list) { echo '<p class="empty">해당 건이 없습니다.</p>'; return; } ?>
<table class="list"><thead><tr><th>번호</th><th>과제명</th><th>구분</th><?= $showApplicant ? '<th>신청자</th>' : '' ?><th>등급</th><th>상태</th><th>최근 변경</th></tr></thead><tbody>
<?php foreach ($list as $a): ?>
<tr><td class="mono"><?= h($a['approval_no'] ?: ($a['app_no'] ?: '임시')) ?></td>
<td><a href="<?= url('view', ['id' => $a['id']]) ?>"><?= h($a['title']) ?></a></td>
<td><?= ['new' => '신규', 'change' => '변경', 'renewal' => '갱신'][$a['kind']] ?? '' ?></td>
<?= $showApplicant ? '<td>' . h(user_name($a['applicant_id'])) . '<br><small class="muted">' . h($a['dept']) . '</small></td>' : '' ?>
<td><?= tier_badge($a['risk_tier']) ?></td><td><?= status_badge($a['status']) ?></td><td class="muted"><?= h(substr($a['updated_at'], 0, 10)) ?></td></tr>
<?php endforeach; ?></tbody></table>
<?php }

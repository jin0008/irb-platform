<?php
page_head('알림');
$list = rows('SELECT * FROM ai_notices WHERE user_id=? ORDER BY id DESC LIMIT 100', [me()['id']]);
?>
<div class="pagehead"><h1>알림</h1></div>
<section class="card">
<form method="post"><?= csrf_field() ?><input type="hidden" name="a" value="notices_read"><button class="btn small right">모두 읽음</button></form>
<?php foreach ($list as $n): ?>
<div class="notice <?= $n['read_at'] ? '' : 'unread' ?>">
  <div><?= $n['app_id'] ? '<a href="' . url('view', ['id' => $n['app_id']]) . '">' . h($n['title']) . '</a>' : h($n['title']) ?> <span class="muted small"><?= h($n['created_at']) ?></span></div>
  <?php if ($n['body']): ?><div class="small muted"><?= nl($n['body']) ?></div><?php endif; ?>
</div>
<?php endforeach; ?>
<?php if (!$list) echo '<p class="empty">알림이 없습니다.</p>'; ?>
</section>
<?php page_foot();

<?php
/* DRB(데이터심의위원회) 홈페이지 — IRB(../irb/)와 같은 프로그램 · 같은 계정 · 같은 DB를 씁니다. 이 파일은 고칠 필요 없습니다. */
$f = __DIR__ . '/../irb/index.html';
if (!is_file($f)) { http_response_code(500); exit('irb/index.html을 찾을 수 없습니다. drb 폴더는 irb 폴더와 같은 위치에 두세요.'); }
require __DIR__ . '/../irb/boot.php';
$h = orgBrand(file_get_contents($f));
$h = preg_replace('#([\"\'`(])(lib|forms|assets)/#', '$1../irb/$2/', $h);
$h = preg_replace('#([\"\'`])(api\.php|manual\.md)#', '$1../irb/$2', $h);
$h = preg_replace('#<head>#i', '<head><script>window.PORTAL="drb"</script>', $h, 1);
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-cache, must-revalidate'); header('X-Frame-Options: SAMEORIGIN');
echo $h;

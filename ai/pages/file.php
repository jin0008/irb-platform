<?php
$f = row('SELECT * FROM ai_files WHERE id=?', [(int)($_GET['id'] ?? 0)]);
if (!$f) { http_response_code(404); exit('파일이 없습니다.'); }
app_or_404((int)$f['app_id']);
$path = AI_UPLOAD_DIR . '/' . basename($f['stored_name']);
if (!is_file($path)) { http_response_code(404); exit('파일이 없습니다.'); }
$ok = hash_equals($f['sha256'], hash_file('sha256', $path));
audit((int)$f['app_id'], 'download', $f['orig_name'] . ($ok ? '' : ' [해시 불일치]'));
if (!$ok) { http_response_code(409); exit('파일 무결성 확인 실패: 저장 후 파일이 바뀌었습니다. 관리자에게 알리세요.'); }
header('Content-Type: application/octet-stream');
header('Content-Length: ' . filesize($path));
header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($f['orig_name']));
readfile($path);

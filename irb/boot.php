<?php
/* =====================================================================
 *  공통 시작 파일 — 설정 읽기 순서
 *   1) config.php (있으면)   2) 환경변수 (클라우드 · Docker)   3) 기본값
 *  비밀번호 · API 키는 config.php 대신 환경변수(또는 GCP Secret Manager)에 두는 것을 권장합니다.
 * ===================================================================== */
if (is_file(__DIR__ . '/config.php')) {
  try { require __DIR__ . '/config.php'; } catch (Throwable $e) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); echo json_encode(['error' => 'config.php 문법 오류 (' . $e->getLine() . '번째 줄)'], JSON_UNESCAPED_UNICODE); exit; }
}
/* 환경변수 → 상수 (config.php에 이미 있으면 config.php가 우선) */
foreach (['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS', 'DB_SOCKET', 'MOCK_MODE', 'MAX_UPLOAD_MB', 'UPLOAD_DIR', 'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'AI_MODEL', 'LLM_PROVIDER', 'LLM_BASE_URL', 'LLM_MODEL', 'LLM_API_KEY', 'LLM_INTERNAL', 'LLM_TIMEOUT', 'LLM_REASONING', 'LLM_MAX_CHARS',
  'MAIL_FROM', 'SMS_PROVIDER', 'SMS_KEY', 'SMS_SECRET', 'SMS_USER', 'SMS_SENDER', 'SITE_URL', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_TLS', 'SESSION_IDLE_MIN', 'NICEPAY_CLIENT_ID', 'NICEPAY_SECRET_KEY', 'NICEPAY_SANDBOX', 'NICEPAY_API_BASE', 'SOCIAL_ADMIN', 'OTS_CALENDARS',
  'IRB_MODULES', 'DATA_KEY', 'TRUST_PROXY_HOPS', 'DB_PORT', 'KAKAO_CLIENT_ID', 'KAKAO_CLIENT_SECRET', 'NAVER_CLIENT_ID', 'NAVER_CLIENT_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'CRON_KEY', 'MFA_ADMIN', 'MFA_FORCE', 'ALERT_WEBHOOK', 'ALERT_EMAIL',
  'ORG_NAME', 'ORG_SHORT', 'ORG_EN', 'ORG_ADDR', 'ORG_TEL', 'ORG_COMMITTEE'] as $k) {
  if (defined($k)) continue; $v = getenv($k); if ($v === false) $v = getenv('IRB_' . $k); if ($v === false) continue; if ($v === 'none' || $v === 'unset') $v = ''; /* Secret Manager 빈 값 자리표시 */
  $l = strtolower($v); define($k, $l === 'true' ? true : ($l === 'false' ? false : (is_numeric($v) && $k !== 'DB_PASS' && strpos($k, 'KEY') === false ? $v + 0 : $v)));
}
/* 병원 정보 — 병원마다 따로 설치할 때 config.php 또는 환경변수에서 바꿉니다 */
if (!defined('ORG_NAME')) define('ORG_NAME', '중앙대학교광명병원');
if (!defined('ORG_SHORT')) define('ORG_SHORT', ORG_NAME === '중앙대학교광명병원' ? '중앙대광명' : ORG_NAME);
if (!defined('ORG_EN')) define('ORG_EN', ORG_NAME === '중앙대학교광명병원' ? 'Chung-Ang University Gwangmyeong Hospital' : 'IRB');
if (!defined('ORG_ADDR')) define('ORG_ADDR', ORG_NAME === '중앙대학교광명병원' ? '경기도 광명시 덕안로 110 중앙대학교광명병원' : '');
if (!defined('ORG_COMMITTEE')) define('ORG_COMMITTEE', '기관생명윤리위원회');
/* 화면 · 문서에 박혀 있던 병원 이름을 설정값으로 바꿉니다 (기본 병원이면 그대로) */
function orgBrand($s) {
  if (ORG_NAME === '중앙대학교광명병원' && ORG_EN === 'Chung-Ang University Gwangmyeong Hospital') return $s;
  return strtr($s, ['경기도 광명시 덕안로 110 중앙대학교광명병원' => ORG_ADDR !== '' ? ORG_ADDR : ORG_NAME, 'Chung-Ang University Gwangmyeong Hospital' => ORG_EN,
    '중앙대학교광명병원' => ORG_NAME, '중앙대광명병원' => ORG_NAME, '중앙대광명' => ORG_SHORT]);
}
function orgInfo() { return ['name' => ORG_NAME, 'short' => ORG_SHORT, 'en' => ORG_EN, 'committee' => ORG_COMMITTEE]; }

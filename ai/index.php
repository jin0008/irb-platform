<?php
// AI 에이전트 심의 모듈 — 포털의 /ai/ 경로에 두고 사용합니다.
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
    session_start();
}
require __DIR__ . '/config.php';
require __DIR__ . '/lib/db.php';
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/risk.php';
require __DIR__ . '/lib/layout.php';
require __DIR__ . '/lib/actions.php';

header('X-Frame-Options: SAMEORIGIN');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:");

if (isset($_GET['demo']) && AI_DEMO_MODE) $_SESSION['ai_demo'] = 1;
if (isset($_GET['logout'])) { unset($_SESSION[AI_PORTAL_SESSION_KEY], $_SESSION['ai_demo'], $_SESSION['ai_demo_uid']); header('Location: ' . AI_PORTAL_URL); exit; }
if (!me()) { header('Location: go.html'); exit; }   // 포털 계정으로 연결 (go.html이 포털 로그인 토큰으로 세션을 엶)
housekeeping();
if ($_SERVER['REQUEST_METHOD'] === 'POST') handle_post();

$p = $_GET['p'] ?? 'home';
$pages = ['home', 'new', 'edit', 'view', 'queue', 'post', 'registry', 'notices', 'rule', 'settings', 'file', 'print'];
if (!in_array($p, $pages, true)) $p = 'home';
if ($p === 'new') $p = 'edit';
require __DIR__ . "/pages/$p.php";

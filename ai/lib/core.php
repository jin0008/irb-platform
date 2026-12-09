<?php
// ── 기본 유틸 ─────────────────────────────────────────────────
function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function now(): string { return date('Y-m-d H:i:s'); }
function today(): string { return date('Y-m-d'); }
function nl($s): string { return nl2br(h($s)); }
function url(string $p, array $q = []): string { return '?' . http_build_query(['p' => $p] + $q); }
function redirect(string $to) { header('Location: ' . $to); exit; }
function flash(?string $msg = null, string $type = 'ok') {
    if ($msg !== null) { $_SESSION['ai_flash'] = [$msg, $type]; return null; }
    $f = $_SESSION['ai_flash'] ?? null; unset($_SESSION['ai_flash']); return $f;
}
function csrf_token(): string {
    if (empty($_SESSION['ai_csrf'])) $_SESSION['ai_csrf'] = bin2hex(random_bytes(16));
    return $_SESSION['ai_csrf'];
}
function csrf_field(): string { return '<input type="hidden" name="_csrf" value="' . csrf_token() . '">'; }
function csrf_check(): void {
    if (!hash_equals(csrf_token(), $_POST['_csrf'] ?? '')) { http_response_code(400); exit('잘못된 요청입니다 (CSRF).'); }
}
function add_months(string $date, int $m): string { return date('Y-m-d', strtotime(substr($date, 0, 10) . " +$m months")); }

// ── 사용자 / 권한 ─────────────────────────────────────────────
function me(): ?array {
    static $me = false;
    if ($me !== false) return $me;
    $me = null;
    // 1) 포털 세션 연동
    if (!empty($_SESSION[AI_PORTAL_SESSION_KEY]) && (int)($_SESSION[AI_PORTAL_SESSION_KEY]['exp'] ?? 0) < time()) unset($_SESSION[AI_PORTAL_SESSION_KEY]);   // 포털 세션 만료
    if (!empty($_SESSION[AI_PORTAL_SESSION_KEY])) {
        $p = $_SESSION[AI_PORTAL_SESSION_KEY];
        $pid = (string)($p['id'] ?? $p['user_id'] ?? '');
        $u = row('SELECT * FROM ai_users WHERE portal_id=?', [$pid]);
        if (!$u) {
            // 처음 온 포털 사용자: IRB 사무국(관리자)은 관리자, 나머지는 신청자로 시작 — 간사 · 위원 · 위원장은 설정 화면에서 지정
            $id = insert('ai_users', ['login' => 'portal_' . $pid, 'name' => $p['name'] ?? '사용자', 'dept' => $p['dept'] ?? '',
                'email' => $p['email'] ?? '', 'role' => in_array('admin', (array)($p['roles'] ?? [$p['role'] ?? '']), true) ? 'admin' : 'applicant', 'portal_id' => $pid]);
            $u = row('SELECT * FROM ai_users WHERE id=?', [$id]);
        } elseif ($u['name'] !== ($p['name'] ?? $u['name']) || $u['dept'] !== ($p['dept'] ?? $u['dept']) || $u['email'] !== ($p['email'] ?? $u['email'])) {
            q('UPDATE ai_users SET name=?, dept=?, email=? WHERE id=?', [$p['name'] ?? $u['name'], $p['dept'] ?? $u['dept'], $p['email'] ?? $u['email'], $u['id']]);   // 포털 정보로 갱신
            $u = row('SELECT * FROM ai_users WHERE id=?', [$u['id']]);
        }
        return $me = $u;
    }
    // 2) 데모 모드 (포털 모의 운영일 때, 데모로 둘러보기를 고른 경우만)
    if (AI_DEMO_MODE && !empty($_SESSION['ai_demo'])) {
        $id = (int)($_SESSION['ai_demo_uid'] ?? 0);
        $me = $id ? row('SELECT * FROM ai_users WHERE id=?', [$id]) : row("SELECT * FROM ai_users WHERE login='app1'");
    }
    return $me;
}
function role(): string { return me()['role'] ?? 'guest'; }
function is_staff(): bool { return in_array(role(), ['secretary', 'chair', 'admin'], true); }
function is_member(): bool { return in_array(role(), ['secretary', 'chair', 'admin', 'reviewer'], true); }
function require_role(array $roles): void {
    if (!in_array(role(), $roles, true)) { http_response_code(403); exit('권한이 없습니다.'); }
}
function can_view_app(array $a): bool {
    if (is_member()) return true;
    return (int)$a['applicant_id'] === (int)me()['id'];
}
function is_owner(array $a): bool { return (int)$a['applicant_id'] === (int)me()['id']; }

// ── 기록 / 알림 ───────────────────────────────────────────────
function audit(?int $app_id, string $action, string $detail = ''): void {
    insert('ai_audit', ['app_id' => $app_id, 'user_id' => me()['id'] ?? null, 'action' => $action, 'detail' => $detail,
        'ip' => $_SERVER['REMOTE_ADDR'] ?? 'cli', 'created_at' => now()]);
}
function notify(int $user_id, ?int $app_id, string $title, string $body = ''): void {
    insert('ai_notices', ['user_id' => $user_id, 'app_id' => $app_id, 'title' => $title, 'body' => $body, 'created_at' => now()]);
    // 메일 연동 지점: 병원 메일(Outlook/Exchange) SMTP 설정 후 아래 함수를 구현하세요.
    // 포털 메시지함에도 같이 넣음 (같은 DB의 irb_msgs) — 포털 상단 알림 · 메일 설정을 그대로 씀
    try {
        $to = row('SELECT portal_id FROM ai_users WHERE id=?', [$user_id]); $from = (int)(me()['portal_id'] ?? 0);
        if (AI_DB_DRIVER === 'mysql' && $to && $to['portal_id'] !== null && $to['portal_id'] !== '' && (int)$to['portal_id'] !== $from)
            q('INSERT INTO irb_msgs (batch,from_id,to_id,subject,body,study_id) VALUES (?,?,?,?,?,?)', [bin2hex(random_bytes(6)), $from ?: (int)$to['portal_id'], (int)$to['portal_id'], '[AI 심의] ' . $title, $body . ($app_id ? "\n\n▶ AI 심의 › 신청 #$app_id" : ''), '']);
    } catch (Throwable $e) {}
    if (function_exists('ai_send_mail')) {
        $u = row('SELECT email FROM ai_users WHERE id=?', [$user_id]);
        if ($u && $u['email']) ai_send_mail($u['email'], '[AI심의] ' . $title, $body);
    }
}
function notify_role(array $roles, ?int $app_id, string $title, string $body = ''): void {
    $in = implode(',', array_fill(0, count($roles), '?'));
    foreach (rows("SELECT id FROM ai_users WHERE active=1 AND role IN ($in)", $roles) as $u) notify((int)$u['id'], $app_id, $title, $body);
}

// ── 코드값 ────────────────────────────────────────────────────
const STATUS = [
    'draft' => ['작성중', 'gray'], 'submitted' => ['접수', 'blue'], 'rereview' => ['재검토 요청', 'amber'],
    'in_review' => ['심의중', 'blue'], 'supplement' => ['보완 요청', 'amber'], 'supp_submitted' => ['보완 제출', 'blue'],
    'approved' => ['승인', 'green'], 'pilot' => ['시범운영', 'green'], 'rejected' => ['불승인', 'red'], 'returned' => ['반려', 'red'],
    'suspended' => ['운영 정지', 'red'], 'revoked' => ['승인 취소', 'red'], 'expired' => ['기간 만료', 'gray'],
    'closed' => ['종료', 'gray'], 'replaced' => ['변경 승인으로 대체', 'gray'],
];
const LIVE_STATUSES = ['approved', 'pilot'];
const DECISIONS = ['approved' => '승인', 'pilot' => '시범운영 승인', 'conditional' => '조건부 승인', 'revise' => '보완 후 재심', 'rejected' => '불승인'];
const REVIEW_TYPES = ['exempt' => '면제 확인', 'expedited' => '신속심의', 'full' => '정규심의'];
const TIERS = ['L' => ['저위험', 'green'], 'M' => ['중위험', 'amber'], 'H' => ['고위험', 'red'], 'X' => ['금지 사용', 'red']];
/* 공급 업체 › 모델 · 버전 목록 (설정 화면에서 관리자가 고칠 수 있음, 한 줄에 '업체 | 모델1, 모델2') */
const MODEL_CATALOG_DEFAULT = "Anthropic (Claude) | Claude Opus 5.5, Claude Sonnet 5.5, Claude Haiku 5.5, Claude Fable 5.2
OpenAI (GPT) | GPT-6.2 Astra, GPT-6.2 Sol, GPT-6.1 Terra, GPT-5.6 Luna
Google (Gemini) | Gemini 3.1 Pro, Gemini 3.8 Flash, Gemini 3.6 Flash, Gemini 3.5 Flash-Lite
Microsoft | Microsoft 365 Copilot, Azure OpenAI (모델명은 직접 입력)
네이버 (HyperCLOVA X) | HyperCLOVA X (버전은 직접 입력)
LG AI연구원 (EXAONE) | EXAONE (버전은 직접 입력)
업스테이지 (Solar) | Solar (버전은 직접 입력)
오픈소스 · 원내 설치 | Llama, Gemma, Qwen, Mistral (버전은 직접 입력)";
function model_catalog(): array { $txt = trim((string)setting('model_catalog', '')) ?: MODEL_CATALOG_DEFAULT; $out = [];
    foreach (preg_split('/\r\n|\n|\r/', $txt) as $line) { if (!str_contains($line, '|')) continue; [$v, $m] = array_map('trim', explode('|', $line, 2)); if ($v === '') continue;
        $out[] = ['vendor' => $v, 'models' => array_values(array_filter(array_map('trim', explode(',', $m)), 'strlen'))]; }
    return $out; }
/* 항목 옆 ? 버튼 — 누르면 설명이 펼쳐짐 (스크립트 없이 동작) */
function help(string $text): string { return '<details class="hlp"><summary aria-label="설명 보기" title="설명 보기">?</summary><div class="hlpb">' . $text . '</div></details>'; }
const DEPLOY_HELP = ['onprem' => '병원 서버에서 직접 돌립니다. 데이터가 병원 밖으로 나가지 않습니다.',
    'domestic_cloud' => '업체 서버로 보내 처리하지만 서버가 국내에 있습니다 (예: 국내 리전 클라우드, 국내 업체 API).',
    'overseas' => '데이터가 해외 서버로 나갑니다. 환자정보를 넣으면 금지 사용입니다.',
    'personal_sub' => '개인 계정으로 가입한 ChatGPT · Gemini 같은 일반 구독 서비스. 환자정보를 넣으면 금지 사용입니다.'];
const DEPLOY = ['onprem' => '원내 구축(온프레미스)', 'domestic_cloud' => '국내 클라우드·외부 업체 API(국내 서버)',
    'overseas' => '해외 서버 기반 서비스', 'personal_sub' => '개인 계정 일반 구독형 서비스'];
const DATA_GRADES = [0 => 'D0 환자정보 없음', 1 => 'D1 가명정보·통계정보', 2 => 'D2 식별 가능한 환자정보(건별)', 3 => 'D3 식별 환자정보 대량·전수 처리 또는 원외 기관과 송수신'];
const AUTO_GRADES = [0 => 'A0 초안·조언만 (사람이 옮겨 씀)', 1 => 'A1 원내 시스템에 쓰되 사람 승인 후 반영', 2 => 'A2 사람 확인 없이 원내 기록·발송 (되돌릴 수 있음)', 3 => 'A3 오더·처방 등 진료행위 또는 환자에게 직접 응답'];
const PERMS = ['read' => '읽기(조회)', 'draft' => '초안 작성', 'write' => '원내 기록·수정', 'send' => '외부 발송(문자·메일·타기관)', 'execute' => '실행(오더·결제·코드 실행)'];
const FLAGS = [
    'auto_order' => '사람 확인 없이 진단 확정 또는 처방·오더를 실행한다',
    'shared_account' => '타인·공용 계정의 자격증명으로 운영한다',
    'no_log' => '활동 기록을 끄거나 지울 수 있다',
    'scraping' => '승인되지 않은 방법(화면 긁기, 우회 접속)으로 원내 시스템에 접근한다',
];
const REPORT_KINDS = ['periodic' => '정기보고', 'incident' => '사고보고', 'killswitch' => '킬스위치 시험', 'termination' => '종료보고', 'appeal' => '이의신청'];
const INCIDENT_TYPES = ['leak' => '환자정보 범위 밖 전송·노출', 'harm' => '진료 영향(또는 위험)', 'perm' => '미승인 권한 사용·외부 지시 실행', 'other' => '기타'];
const FILE_KINDS = ['flow' => '데이터 흐름도', 'contract' => '공급 계약서·약관', 'validation' => '사전 검증 보고서', 'training' => '교육 이수 확인', 'irb' => 'IRB/DRB 승인서', 'report' => '보고 첨부', 'etc' => '기타'];

// 별표 1 심의 체크리스트
const CHECKLIST = [
    'c1' => '목적이 구체적이고, AI 없이 할 수 있는 대안과 비교되었다',
    'c2' => '접근 데이터가 목적에 필요한 최소 범위이며, 가명처리 가능성을 검토했다',
    'c3' => '모델 서버가 국내에 있고 입력정보가 저장·학습되지 않음을 계약·기술로 확인했다',
    'c4' => '권한이 최소화되어 있고 전용 서비스 계정으로 운영한다',
    'c5' => '환자·외부에 영향을 주는 산출물 앞에 사람 확인 지점이 있다',
    'c6' => '오류 시 환자 영향과 되돌리기 방법이 제시되었다',
    'c7' => '입력·도구 호출·출력·승인자 기록과 3년 보관 계획이 있다',
    'c8' => '킬스위치와 운영책임자·대리자가 지정되어 있다',
    'c9' => '외부 문서·웹 내용의 지시를 따르지 않도록 시험(프롬프트 주입)했다',
    'c10' => '사전 검증 표본과 오류율이 등급에 맞게 충분하다',
    'c11' => '환자에게 영향이 있으면 AI 활용 사실을 알리는 방법이 있다',
    'c12' => 'IRB·DRB 등 다른 심의가 필요한 경우 연계되어 있다',
];

// 변경대조표 추적 필드
const TRACKED = [
    'title' => '과제명', 'purpose' => '목적', 'alternatives' => 'AI 없는 대안', 'model_name' => '사용 모델', 'vendor' => '공급 업체',
    'deploy_type' => '배포 형태', 'server_location' => '서버 위치', 'train_on_input' => '입력정보 학습 여부', 'retention' => '보관 기간',
    'data_grade' => '데이터 등급', 'autonomy_grade' => '자율성 등급', 'data_items' => '접근 데이터 항목', 'perms' => '권한',
    'tools' => '연동 도구·시스템', 'human_checkpoint' => '사람 확인 지점', 'log_plan' => '기록 방법', 'killswitch_plan' => '킬스위치',
    'owner_name' => '운영책임자', 'deputy_name' => '대리자', 'users_scope' => '사용자 범위', 'patient_notice' => '환자 고지',
    'mod_vulnerable' => '취약 환자 대상', 'mod_external_api' => '외부 모델 API', 'mod_multi_agent' => '다른 에이전트·코드 실행',
    'test_cases' => '시험 건수', 'test_error_rate' => '오류율', 'test_summary' => '검증 요약', 'irb_no' => 'IRB 번호', 'drb_no' => 'DRB 번호',
];

const ACTIONS = ['create' => '작성 시작', 'edit' => '신청서 수정', 'submit' => '제출·접수', 'upload' => '첨부', 'download' => '첨부 열람',
    'rereview' => '재검토 요청', 'supplement' => '보완 요청', 'resubmit' => '재제출', 'return' => '반려', 'assign' => '심의 배정',
    'review_draft' => '검토 임시저장', 'review_submit' => '검토의견 제출', 'escalate' => '정규심의 전환', 'decide' => '판정·통보',
    'supp_confirm' => '보완 확인', 'rereview_start' => '재심 회부', 'report_periodic' => '정기보고', 'report_incident' => '사고보고',
    'report_killswitch' => '킬스위치 시험', 'report_termination' => '종료보고', 'report_appeal' => '이의신청', 'report_ack' => '보고 확인',
    'killswitch' => '운영 정지', 'resume' => '운영 재개', 'suspend' => '승인 정지', 'revoke' => '승인 취소', 'promote' => '본승인 전환',
    'replaced' => '변경 승인으로 대체', 'expire' => '유효기간 만료', 'coi_sign' => '이해상충 서약', 'settings' => '설정 변경'];
function action_label(string $a): string { return ACTIONS[$a] ?? $a; }
function badge(string $text, string $color): string { return '<span class="badge ' . h($color) . '">' . h($text) . '</span>'; }
function status_badge(string $s): string { [$t, $c] = STATUS[$s] ?? [$s, 'gray']; return badge($t, $c); }
function tier_badge(?string $t): string { if (!$t) return '-'; [$n, $c] = TIERS[$t]; return badge($t . ' ' . $n, $c); }
function user_name($id): string { return $id ? (string)val('SELECT name FROM ai_users WHERE id=?', [$id]) : '-'; }

function field_display(string $f, $v): string {
    if ($v === null || $v === '') return '';
    switch ($f) {
        case 'deploy_type': return DEPLOY[$v] ?? $v;
        case 'data_grade': return DATA_GRADES[(int)$v] ?? $v;
        case 'autonomy_grade': return AUTO_GRADES[(int)$v] ?? $v;
        case 'perms': return implode(', ', array_map(fn($p) => PERMS[$p] ?? $p, json_decode($v, true) ?: []));
        case 'train_on_input': case 'mod_vulnerable': case 'mod_external_api': case 'mod_multi_agent': return $v ? '예' : '아니오';
    }
    return (string)$v;
}

function snapshot(array $a): array { $s = []; foreach (TRACKED as $f => $_) $s[$f] = $a[$f] ?? null; return $s; }
function diff_rows(array $before, array $after): array {
    $out = [];
    foreach (TRACKED as $f => $label) {
        $b = field_display($f, $before[$f] ?? null); $c = field_display($f, $after[$f] ?? null);
        if (trim($b) !== trim($c)) $out[] = ['field' => $f, 'label' => $label, 'before' => $b, 'after' => $c];
    }
    return $out;
}

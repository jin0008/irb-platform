<?php
// 규정 제3장: 위험등급 자동 산정. assets/app.js 의 aiRisk()와 같은 규칙입니다. 한쪽을 바꾸면 다른 쪽도 바꾸세요.
const RISK_MATRIX = [
    // A0   A1   A2   A3
    0 => ['L', 'L', 'M', 'H'],   // D0
    1 => ['L', 'M', 'M', 'H'],   // D1
    2 => ['M', 'M', 'H', 'H'],   // D2
    3 => ['H', 'H', 'H', 'H'],   // D3
];

function ai_risk(array $a): array {
    $d = max(0, min(3, (int)($a['data_grade'] ?? 0)));
    $au = max(0, min(3, (int)($a['autonomy_grade'] ?? 0)));
    $reasons = [];
    $prohibited = [];

    // 제13조 금지 사용
    if ($d >= 1 && in_array($a['deploy_type'] ?? '', ['overseas', 'personal_sub'], true))
        $prohibited[] = '환자정보를 해외 서버 또는 개인 계정 일반 구독형 서비스에 입력';
    if ($d >= 1 && !empty($a['train_on_input']))
        $prohibited[] = '입력정보를 저장·학습하는 서비스에 환자정보 입력';
    $flags = is_array($a['flags'] ?? null) ? $a['flags'] : (json_decode($a['flags'] ?? '[]', true) ?: []);
    foreach ($flags as $f) if (isset(FLAGS[$f])) $prohibited[] = FLAGS[$f];

    $tier = RISK_MATRIX[$d][$au];
    $reasons[] = "기본 등급 D{$d}×A{$au} → {$tier}";

    // 제12조 ② 한 단계 상향
    $up = 0;
    if (!empty($a['mod_vulnerable'])) { $up++; $reasons[] = '취약 환자 직접 대상 +1'; }
    $ext = !empty($a['mod_external_api']) || ($a['deploy_type'] ?? '') === 'domestic_cloud';
    if ($ext) { $up++; $reasons[] = '외부 업체 모델 API 호출 +1'; }
    if (!empty($a['mod_multi_agent'])) { $up++; $reasons[] = '다른 에이전트 호출·코드 실행 +1'; }
    $order = ['L', 'M', 'H'];
    $tier = $order[min(2, array_search($tier, $order, true) + $up)];

    if ($prohibited) $tier = 'X';
    $review = ['L' => 'exempt', 'M' => 'expedited', 'H' => 'full', 'X' => null][$tier];
    return ['tier' => $tier, 'review' => $review, 'reasons' => $reasons, 'prohibited' => $prohibited];
}

function tier_terms(string $tier): array {
    // 제22조: [유효기간(개월), 정기보고 주기(개월)]
    return ['L' => [24, 12], 'M' => [12, 6], 'H' => [12, 3]][$tier] ?? [12, 6];
}

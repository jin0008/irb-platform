<?php
/* 로컬 모델이 깨뜨린 JSON에서도 서류 검토 지적을 살려 내는지 점검 — docker run --rm -v "$PWD":/w -w /w php:7.4-cli php tests/ai_json_check.php */
$src = file_get_contents(__DIR__ . '/../irb/api.php');
preg_match('/^function aiFindings\(.*?^\}/ms', $src, $m) or exit("aiFindings 를 찾지 못함\n");
eval($m[0]);
$cases = [ // 응답 => 살려야 할 지적 수 (null = 해석 불가 → 화면에 '문제 없음' 대신 오류)
  // qwen3:8b 실제 응답: 네 번째 항목 앞에 따옴표가 끼어 전체 JSON이 깨짐
  'stray-quote' => ["```json\n{\"findings\": [\n {\"level\": \"상충\", \"item\": \"보상\", \"problem\": \"5만원 vs 3만원\"},\n {\n      \"\n      \"level\": \"상충\", \"item\": \"위험\", \"problem\": \"채혈 위험 누락\"},\n {\"level\": \"누락\", \"item\": \"개인정보\", \"problem\": \"보관기간\",}\n]}\n```", 3],
  'brace-in-text' => ["{\"findings\": [ {\"level\": \"누락\", \"item\": \"자리표시\", \"problem\": \"설명문에 {대상자 수} 자리표시가 남음\"},\n {\n \"\n \"level\": \"상충\", \"item\": \"보상\", \"problem\": \"5만 vs 3만\"} ]}", 2],
  'valid' => ['{"findings":[{"level":"상충","item":"대상자 수","problem":"120 vs 80"}]}', 1],
  'empty' => ['{"findings":[]}', 0],
  'garbage' => ['죄송합니다. 검토할 수 없습니다.', null],
  'think-only' => ['<think>계획서를 보면 대상자 수가', null],
];
$bad = 0;
foreach ($cases as $k => [$in, $n]) { $r = aiFindings($in); $got = $r === null ? null : count($r); if ($got !== $n) { $bad++; echo "실패: $k — 기대 " . var_export($n, true) . ", 결과 " . var_export($got, true) . "\n"; } }
echo $bad ? "$bad 건 실패\n" : count($cases) . "건 통과\n"; exit($bad ? 1 : 0);

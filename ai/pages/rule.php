<?php
page_head('운영 규정');
?>
<div class="pagehead"><h1>AI 에이전트 활용 심의 및 관리 규정</h1>
<p class="muted">전문은 <a href="<?= h(AI_REGULATION_URL) ?>" target="_blank" rel="noopener">규정 문서</a>에서 봅니다. 아래는 신청자가 알아야 할 핵심입니다.</p></div>
<section class="card">
<h2>위험등급 = 데이터 × 자율성 중 높은 쪽</h2>
<table class="matrix"><thead><tr><th></th><?php foreach (AUTO_GRADES as $k => $t): ?><th><?= h(explode(' ', $t)[0]) ?><br><small><?= h(mb_substr($t, 3, 14)) ?></small></th><?php endforeach; ?></tr></thead><tbody>
<?php for ($d = 3; $d >= 0; $d--): ?><tr><th><?= h(mb_strimwidth(DATA_GRADES[$d], 0, 26, '…')) ?></th>
<?php for ($x = 0; $x < 4; $x++): $t = RISK_MATRIX[$d][$x]; ?><td class="m-<?= $t ?>"><?= $t ?> <?= REVIEW_TYPES[['L' => 'exempt', 'M' => 'expedited', 'H' => 'full'][$t]] ?></td><?php endfor; ?></tr><?php endfor; ?>
</tbody></table>
<p class="small">취약 환자 직접 대상, 외부 업체 모델 API 호출, 다른 에이전트 호출·코드 실행은 각각 한 단계 올립니다.</p>
</section>
<section class="card"><h2>금지 사용 (제13조)</h2><ul>
<li>환자정보를 해외 서버 기반 서비스나 개인 계정 일반 구독형 생성형 AI에 입력</li>
<li>입력을 저장·학습하는 서비스에 환자정보 입력</li>
<?php foreach (FLAGS as $t): ?><li><?= h($t) ?></li><?php endforeach; ?></ul></section>
<section class="card"><h2>승인 후 지킬 것</h2>
<table class="list"><thead><tr><th>등급</th><th>유효기간</th><th>정기보고</th><th>추가 기준</th></tr></thead><tbody>
<tr><td><?= tier_badge('L') ?></td><td>2년</td><td>연 1회</td><td>공통 기준</td></tr>
<tr><td><?= tier_badge('M') ?></td><td>1년</td><td>6개월</td><td>오류 표본 점검 월 1회, 사용자 교육 기록</td></tr>
<tr><td><?= tier_badge('H') ?></td><td>1년</td><td>3개월</td><td>사람 확인 지점, 시범운영 선행, 분기별 재검증, 환자 고지</td></tr>
</tbody></table>
<p class="small">사고(정보 노출, 진료 영향, 미승인 권한 사용)는 즉시 멈추고 24시간 안에 사고보고. 모델·데이터·권한·사용자 범위·사람 확인 지점을 바꾸려면 미리 변경심의.</p>
</section>
<?php page_foot();

<?php
$id = (int)($_GET['id'] ?? 0);
$a = $id ? app_or_404($id) : null;
if ($a && (!is_owner($a) || !in_array($a['status'], ['draft', 'rereview', 'supplement'], true))) redirect(url('view', ['id' => $id]));
$v = fn($k, $d = '') => h($a[$k] ?? $d);
$perms = $a ? (json_decode($a['perms'] ?? '[]', true) ?: []) : [];
$flags = $a ? (json_decode($a['flags'] ?? '[]', true) ?: []) : [];
$req = $a ? open_request((int)$a['id']) : null;
$kindLabel = ['new' => '신규', 'change' => '변경심의', 'renewal' => '갱신'][$a['kind'] ?? 'new'];
page_head($a ? '신청서 수정' : '새 신청');
?>
<div class="pagehead">
  <h1><?= $a ? h($a['title']) : 'AI 에이전트 심의 신청' ?> <small><?= $kindLabel ?></small></h1>
  <p class="muted">에이전트 명세서(Agent Card)를 채우면 오른쪽에서 위험등급과 심의 유형이 바로 계산됩니다. 임시 저장 후 이어서 쓸 수 있습니다.</p>
</div>
<?php if ($req): ?><div class="callout amber"><b><?= $req['kind'] === 'rereview' ? '재검토 요청' : '보완 요청' ?></b><div><?= nl($req['items']) ?></div><small>수정 후 신청 상세 화면의 변경대조표에서 항목별 사유를 적고 제출하세요.</small></div><?php endif; ?>

<form method="post" action="<?= url('edit', $a ? ['id' => $a['id']] : []) ?>" class="grid-form" id="appForm">
<?= csrf_field() ?><input type="hidden" name="a" value="save_app"><?php if ($a): ?><input type="hidden" name="id" value="<?= $a['id'] ?>"><?php endif; ?>
<div class="form-main">

<section class="card"><h2><span class="num">1</span>기본 정보</h2>
  <label>과제명 <em>*</em><input name="title" required maxlength="200" value="<?= $v('title') ?>" placeholder="예: 안과 외래 기록 초안 작성 에이전트"></label>
  <label>신청 부서<input name="dept" value="<?= $v('dept', me()['dept']) ?>"></label>
  <label>목적 <em>*</em> <?= help('누가 · 어떤 업무에서 · 무엇을 줄이려는지 한두 문장으로 적습니다.') ?><textarea name="purpose" rows="3" placeholder="누가, 어떤 업무에서, 무엇을 줄이려는지"><?= $v('purpose') ?></textarea></label>
  <label>AI 없이 할 수 있는 대안과 비교 <?= help('AI 없이 같은 목적을 이룰 방법(서식 개선, 인력 보강 등)과 비교해 AI가 꼭 필요한 이유를 적습니다.') ?><textarea name="alternatives" rows="2"><?= $v('alternatives') ?></textarea></label>
  <div class="row2"><label>사용자 범위<textarea name="users_scope" rows="2" placeholder="부서, 직종, 인원"><?= $v('users_scope') ?></textarea></label>
  <label>연계 심의 번호 <?= help('연구에 쓰면 IRB 번호, 가명정보를 쓰면 DRB 번호를 적습니다. 해당 없으면 비워 둡니다.') ?><input name="irb_no" value="<?= $v('irb_no') ?>" placeholder="IRB 번호(연구인 경우)"><input name="drb_no" value="<?= $v('drb_no') ?>" placeholder="DRB 번호(가명정보 활용 시)"></label></div>
</section>

<section class="card"><h2><span class="num">2</span>모델과 처리 위치</h2>
  <div class="row2 mdl" data-catalog="<?= h(json_encode(model_catalog(), JSON_UNESCAPED_UNICODE)) ?>">
   <div class="fl"><span class="lb">공급 업체 <?= help('모델을 만든 회사 또는 병원이 계약한 회사입니다. 클라우드(Azure · AWS 등)를 거쳐 쓰면 그 회사도 함께 적어 주세요. 목록에 없으면 <b>기타</b>를 고르고 직접 적습니다.') ?></span>
    <select class="mdl-v" aria-label="공급 업체"><option value="">업체를 고르세요</option></select>
    <input name="vendor" class="mdl-vt" value="<?= $v('vendor') ?>" placeholder="업체명 직접 입력 (자체 개발이면 ‘자체’)"></div>
   <div class="fl"><span class="lb">사용 모델 · 버전 <em>*</em> <?= help('실제로 쓰는 모델과 버전입니다. 버전이 바뀌면 성능과 위험이 달라져 <b>변경심의</b> 대상이 될 수 있으니 정확히 고르세요. 목록에 없으면 <b>직접 입력</b>을 고릅니다.') ?></span>
    <select class="mdl-m" aria-label="모델 · 버전"><option value="">먼저 업체를 고르세요</option></select>
    <input name="model_name" class="mdl-mt" value="<?= $v('model_name') ?>" placeholder="모델명과 버전 직접 입력 (예: Claude Opus 5.5)"></div>
  </div>
  <fieldset><legend>배포 형태 <em>*</em> <?= help('데이터가 <b>어디서 처리되는지</b>로 고릅니다. 환자정보를 다루면 해외 서버 · 개인 구독형 서비스는 금지 사용입니다 (규정 제13조).') ?></legend>
  <div class="dep"><?php foreach (DEPLOY as $k => $t): ?><label class="dep-o dep-<?= $k ?>"><input type="radio" name="deploy_type" value="<?= $k ?>" <?= ($a['deploy_type'] ?? '') === $k ? 'checked' : '' ?>><b><?= h($t) ?></b><small><?= h(DEPLOY_HELP[$k]) ?></small></label><?php endforeach; ?></div>
  </fieldset>
  <div class="row2"><div class="fl"><span class="lb">서버 위치 <span class="muted">(환자정보를 다루면 필수)</span> <?= help('데이터가 실제로 처리 · 저장되는 곳입니다. 업체 계약서나 보안 확인서에서 확인하세요. 목록에서 고르거나 직접 적습니다.') ?></span>
    <input name="server_location" list="dl-server" value="<?= $v('server_location') ?>" placeholder="눌러서 고르거나 직접 입력"></div>
   <div class="fl"><span class="lb">입력 · 로그 보관 기간 <?= help('업체 쪽에 입력 · 출력이 얼마나 남는지(0일 = 저장 안 함)와, 병원이 사용 기록을 얼마나 보관하는지 적습니다.') ?></span>
    <input name="retention" list="dl-ret" value="<?= $v('retention') ?>" placeholder="눌러서 고르거나 직접 입력"></div></div>
  <datalist id="dl-server"><option value="원내 IDC (병원 서버실)"><option value="AWS 서울 리전"><option value="Microsoft Azure 한국 중부"><option value="Google Cloud 서울 리전"><option value="네이버 클라우드 (국내)"><option value="KT Cloud (국내)"><option value="NHN Cloud (국내)"><option value="해외 — 미국"><option value="해외 — 기타 국가"><option value="모름 (업체 확인 중)"></datalist>
  <datalist id="dl-ret"><option value="업체 0일 (저장 안 함) · 원내 기록 3년"><option value="업체 30일 · 원내 기록 3년"><option value="업체 90일 · 원내 기록 3년"><option value="업체 보관 기간 모름 (확인 중)"></datalist>
  <label class="opt"><input type="checkbox" name="train_on_input" value="1" <?= !empty($a['train_on_input']) ? 'checked' : '' ?>> 입력한 내용이 모델 학습 · 개선에 쓰이거나 업체 쪽에 저장된다 <?= help('업체 약관에 ‘서비스 개선에 사용’, ‘대화 기록 저장’이 있으면 체크합니다. 기업용 계약에서 학습 제외(zero data retention)를 받았다면 체크하지 않습니다. 체크한 상태로 환자정보를 넣으면 금지 사용입니다.') ?></label>
</section>

<section class="card"><h2><span class="num">3</span>데이터와 권한</h2>
  <fieldset><legend>데이터 등급 (가장 높은 것) <?= help('에이전트가 다루는 데이터 중 <b>가장 민감한 것</b>을 고릅니다. D0 환자정보 없음 → D1 가명 · 통계 → D2 건별 식별 환자정보 → D3 대량 · 전수 처리 또는 타기관 송수신. 등급이 높을수록 위험등급이 올라갑니다.') ?></legend>
  <?php foreach (DATA_GRADES as $k => $t): ?><label class="opt"><input type="radio" name="data_grade" value="<?= $k ?>" <?= (int)($a['data_grade'] ?? 0) === $k ? 'checked' : '' ?>> <?= h($t) ?></label><?php endforeach; ?>
  </fieldset>
  <label>접근하는 데이터 항목 <?= help('실제로 읽거나 쓰는 항목을 구체적으로 적습니다. 주민번호 · 연락처처럼 필요 없는 항목은 빼고, 뺀 사실도 적어 주세요.') ?><textarea name="data_items" rows="2" placeholder="예: 외래 기록, 시력·안압 검사값, 처방 목록 (주민번호·연락처 제외)"><?= $v('data_items') ?></textarea></label>
  <fieldset><legend>자율성 등급 (사람 확인 없이 어디까지 하는가) <?= help('AI 결과가 <b>사람 확인 없이</b> 어디까지 반영되는지입니다. A0 초안만 → A1 사람 승인 후 반영 → A2 자동 기록 · 발송(되돌릴 수 있음) → A3 오더 · 처방 등 진료 행위.') ?></legend>
  <?php foreach (AUTO_GRADES as $k => $t): ?><label class="opt"><input type="radio" name="autonomy_grade" value="<?= $k ?>" <?= (int)($a['autonomy_grade'] ?? 0) === $k ? 'checked' : '' ?>> <?= h($t) ?></label><?php endforeach; ?>
  </fieldset>
  <fieldset><legend>권한 <?= help('에이전트 계정에 실제로 주는 권한을 모두 고릅니다. 필요한 최소 권한만 주는 것이 원칙입니다.') ?></legend><div class="chips">
  <?php foreach (PERMS as $k => $t): ?><label class="chip"><input type="checkbox" name="perms[]" value="<?= $k ?>" <?= in_array($k, $perms, true) ? 'checked' : '' ?>> <?= h($t) ?></label><?php endforeach; ?>
  </div></fieldset>
  <label>연동 도구·시스템 <?= help('EMR API, 메신저, 메일, 외부 사이트 등 에이전트가 호출하는 도구를 적습니다. 조회 전용인지, 쓰기도 하는지 구분해 주세요.') ?><textarea name="tools" rows="2" placeholder="예: EMR 조회 전용 API, 원내 메신저 발송"><?= $v('tools') ?></textarea></label>
  <fieldset><legend>해당 사항 (해당하면 위험등급이 한 단계 올라갑니다) <?= help('하나라도 해당하면 기본 위험등급에서 한 단계씩 올라갑니다. 오른쪽 위험등급 표시가 바로 바뀝니다.') ?></legend>
    <label class="opt"><input type="checkbox" name="mod_vulnerable" value="1" <?= !empty($a['mod_vulnerable']) ? 'checked' : '' ?>> 미성년자, 시각장애인 등 취약 환자를 직접 대상으로 한다</label>
    <label class="opt"><input type="checkbox" name="mod_external_api" value="1" <?= !empty($a['mod_external_api']) ? 'checked' : '' ?>> 외부 업체 모델을 API로 호출한다</label>
    <label class="opt"><input type="checkbox" name="mod_multi_agent" value="1" <?= !empty($a['mod_multi_agent']) ? 'checked' : '' ?>> 다른 에이전트를 호출하거나 스스로 코드를 실행한다</label>
  </fieldset>
</section>

<section class="card"><h2><span class="num">4</span>안전장치</h2>
  <label>사람 확인 지점 <em>*</em> <?= help('AI 결과가 반영되기 전에 <b>누가 · 어느 단계에서 · 무엇을</b> 확인하는지 적습니다. 예: 담당 전공의가 EMR 저장 전에 초안 전문을 읽고 승인.') ?><textarea name="human_checkpoint" rows="2" placeholder="누가, 어느 단계에서, 무엇을 확인한 뒤 반영되는가"><?= $v('human_checkpoint') ?></textarea></label>
  <label>기록 방법 <em>*</em> <?= help('입력 · 도구 호출 · 출력 · 승인자를 어디에 얼마 동안 남기는지 적습니다. 사고가 났을 때 되짚을 수 있어야 합니다.') ?><textarea name="log_plan" rows="2" placeholder="입력·도구 호출·출력·승인자 기록, 저장 위치, 보관 기간"><?= $v('log_plan') ?></textarea></label>
  <label>킬스위치 <em>*</em> <?= help('문제가 생겼을 때 <b>15분 안에</b> 멈추는 방법입니다. 누가(운영책임자 · 대리자), 무엇을 눌러(계정 정지 · API 키 회수) 멈추는지 적습니다.') ?><textarea name="killswitch_plan" rows="2" placeholder="누가, 어떻게 15분 안에 멈추고 권한을 회수하는가"><?= $v('killswitch_plan') ?></textarea></label>
  <div class="row2"><label>운영책임자 <em>*</em><input name="owner_name" value="<?= $v('owner_name', me()['name']) ?>"></label>
  <label>대리자 <em>*</em><input name="deputy_name" value="<?= $v('deputy_name') ?>"></label></div>
  <label>환자 고지 방법 <?= help('환자에게 직접 영향이 있으면 AI 활용 사실을 어떻게 알리는지 적습니다. 예: 안내문 게시, 문자 하단 ‘AI 작성 · 의료진 확인’ 문구.') ?><textarea name="patient_notice" rows="2" placeholder="환자에게 영향이 있으면 AI 활용 사실을 어떻게 알리는가"><?= $v('patient_notice') ?></textarea></label>
</section>

<section class="card"><h2><span class="num">5</span>사전 검증</h2>
  <div class="row2"><label>시험 건수<input type="number" min="0" name="test_cases" value="<?= $v('test_cases') ?>"></label>
  <label>오류율 / 주요 지표<input name="test_error_rate" value="<?= $v('test_error_rate') ?>" placeholder="예: 중대 오류 0/200, 경미 오류 6%"></label></div>
  <label>검증 요약 (프롬프트 주입 등 악의적 입력 시험 포함) <?= help('실제와 비슷한 사례로 시험한 결과를 요약합니다. 일부러 이상한 지시를 넣었을 때(프롬프트 주입) 어떻게 반응했는지도 적어 주세요.') ?><textarea name="test_summary" rows="3"><?= $v('test_summary') ?></textarea></label>
  <p class="muted small">데이터 흐름도, 공급 계약서·약관, 사전 검증 보고서, 교육 이수 확인은 저장 후 상세 화면에서 첨부합니다.</p>
</section>

<section class="card danger"><h2><span class="num">6</span>금지 사용 자가점검</h2>
  <p class="small">하나라도 해당하면 규정 제13조에 따라 승인할 수 없습니다.</p>
  <?php foreach (FLAGS as $k => $t): ?><label class="opt"><input type="checkbox" name="flags[]" value="<?= $k ?>" <?= in_array($k, $flags, true) ? 'checked' : '' ?>> <?= h($t) ?></label><?php endforeach; ?>
</section>
</div>

<aside class="form-side">
  <div class="card sticky" id="riskPanel" aria-live="polite">
    <div class="small muted">자동 산정 위험등급</div>
    <div class="tier-big" id="riskTier">-</div>
    <div id="riskReview" class="small"></div>
    <div class="mini-matrix" id="miniMatrix"></div>
    <ul id="riskReasons" class="small reasons"></ul>
    <div id="riskBlock" class="callout red small" hidden></div>
    <div class="actions">
      <button class="btn" type="submit">임시 저장</button>
      <?php if (!$a || $a['status'] === 'draft'): ?><button class="btn primary" type="submit" name="submit" value="1" data-confirm="제출하면 간사가 행정검토를 시작합니다. 제출할까요?">제출</button><?php endif; ?>
    </div>
  </div>
</aside>
</form>
<?php page_foot();

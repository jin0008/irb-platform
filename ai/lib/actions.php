<?php
// POST 처리. 모든 상태 변경은 이곳을 거치며 ai_audit에 남습니다.

function app_or_404(int $id): array {
    $a = row('SELECT * FROM ai_apps WHERE id=?', [$id]);
    if (!$a || !can_view_app($a)) { http_response_code(404); exit('신청을 찾을 수 없습니다.'); }
    return $a;
}
function open_request(int $app_id): ?array {
    return row('SELECT * FROM ai_requests WHERE app_id=? AND resolved_at IS NULL ORDER BY id DESC', [$app_id]);
}
function next_no(string $prefix, string $col): string {
    $y = date('Y');
    $max = 0;
    foreach (rows("SELECT $col v FROM ai_apps WHERE $col LIKE ?", ["$prefix-$y-%"]) as $r)
        if (preg_match('/^' . preg_quote("$prefix-$y-", '/') . '(\d+)/', $r['v'], $m)) $max = max($max, (int)$m[1]);
    return sprintf('%s-%s-%03d', $prefix, $y, $max + 1);
}
function app_fields_from_post(): array {
    $p = $_POST;
    $perms = array_values(array_intersect(array_keys(PERMS), (array)($p['perms'] ?? [])));
    $flags = array_values(array_intersect(array_keys(FLAGS), (array)($p['flags'] ?? [])));
    $t = fn($k, $n = 5000) => mb_substr(trim((string)($p[$k] ?? '')), 0, $n);
    return [
        'title' => $t('title', 200), 'dept' => $t('dept', 80), 'purpose' => $t('purpose'), 'alternatives' => $t('alternatives'),
        'model_name' => $t('model_name', 120), 'vendor' => $t('vendor', 120),
        'deploy_type' => array_key_exists($p['deploy_type'] ?? '', DEPLOY) ? $p['deploy_type'] : null,
        'server_location' => $t('server_location', 200), 'train_on_input' => empty($p['train_on_input']) ? 0 : 1,
        'retention' => $t('retention', 120), 'data_grade' => max(0, min(3, (int)($p['data_grade'] ?? 0))),
        'autonomy_grade' => max(0, min(3, (int)($p['autonomy_grade'] ?? 0))), 'data_items' => $t('data_items'),
        'perms' => json_encode($perms), 'tools' => $t('tools'), 'human_checkpoint' => $t('human_checkpoint'),
        'log_plan' => $t('log_plan'), 'killswitch_plan' => $t('killswitch_plan'), 'owner_name' => $t('owner_name', 60),
        'deputy_name' => $t('deputy_name', 60), 'users_scope' => $t('users_scope'), 'patient_notice' => $t('patient_notice'),
        'mod_vulnerable' => empty($p['mod_vulnerable']) ? 0 : 1, 'mod_external_api' => empty($p['mod_external_api']) ? 0 : 1,
        'mod_multi_agent' => empty($p['mod_multi_agent']) ? 0 : 1, 'flags' => json_encode($flags),
        'irb_no' => $t('irb_no', 60), 'drb_no' => $t('drb_no', 60),
        'test_cases' => ($p['test_cases'] ?? '') === '' ? null : (int)$p['test_cases'],
        'test_error_rate' => $t('test_error_rate', 30), 'test_summary' => $t('test_summary'),
    ];
}
function submit_missing(array $a): array {
    $need = ['title' => '과제명', 'purpose' => '목적', 'model_name' => '사용 모델', 'deploy_type' => '배포 형태',
        'human_checkpoint' => '사람 확인 지점', 'log_plan' => '기록 방법', 'killswitch_plan' => '킬스위치', 'owner_name' => '운영책임자', 'deputy_name' => '대리자'];
    $miss = [];
    foreach ($need as $k => $v) if (trim((string)($a[$k] ?? '')) === '') $miss[] = $v;
    if ((int)$a['data_grade'] >= 1 && trim((string)$a['server_location']) === '') $miss[] = '서버 위치';
    return $miss;
}
function decision_terms(array $a, string $tier, string $decision, int $pilotMonths): array {
    [$valid, $rep] = tier_terms($tier);
    if ($decision === 'pilot') { $valid = max(1, min(3, $pilotMonths)); $rep = $valid; }
    $no = $a['approval_no'];
    if (!$no) {
        if ($a['parent_id']) {
            $pno = val('SELECT approval_no FROM ai_apps WHERE id=?', [$a['parent_id']]);
            $base = preg_replace('/-v\d+$/', '', (string)$pno);
            $ver = (int)val('SELECT COUNT(*) FROM ai_apps WHERE approval_no LIKE ?', [$base . '%']) + 1;
            $no = $base . '-v' . $ver;
        } else $no = next_no('CAUGM-AI', 'approval_no');
    }
    return ['approval_no' => $no, 'approved_at' => today(), 'valid_until' => add_months(today(), $valid),
        'report_months' => $rep, 'next_report_due' => add_months(today(), $rep)];
}
function finalize_approval(array $a, string $status, array $terms): void {
    update('ai_apps', $terms + ['status' => $status, 'updated_at' => now()], (int)$a['id']);
    if ($a['parent_id'] && $a['kind'] !== 'new') {
        update('ai_apps', ['status' => 'replaced', 'updated_at' => now()], (int)$a['parent_id']);
        audit((int)$a['parent_id'], 'replaced', '변경/갱신 승인 ' . $terms['approval_no'] . '로 대체');
    }
}

function handle_post(): void {
    csrf_check();
    $a = $_POST['a'] ?? '';
    $id = (int)($_POST['id'] ?? 0);
    $uid = (int)me()['id'];

    switch ($a) {
    case 'demo_login':
        if (!AI_DEMO_MODE) break;
        $_SESSION['ai_demo_uid'] = (int)$_POST['uid'];
        redirect(url('home'));

    case 'save_app': {
        $f = app_fields_from_post();
        if ($f['title'] === '') { flash('과제명을 입력하세요.', 'err'); redirect($_SERVER['HTTP_REFERER'] ?? url('new')); }
        $risk = ai_risk($f);
        $f['risk_tier_auto'] = $risk['tier'];
        if ($id) {
            $app = app_or_404($id);
            if (!is_owner($app) || !in_array($app['status'], ['draft', 'rereview', 'supplement'], true)) { flash('지금은 수정할 수 없습니다.', 'err'); redirect(url('view', ['id' => $id])); }
            update('ai_apps', $f + ['updated_at' => now()], $id);
            audit($id, 'edit', '신청서 수정');
        } else {
            $id = insert('ai_apps', $f + ['applicant_id' => $uid, 'status' => 'draft', 'kind' => 'new', 'created_at' => now(), 'updated_at' => now()]);
            audit($id, 'create', '신청서 작성 시작');
        }
        $app = row('SELECT * FROM ai_apps WHERE id=?', [$id]);
        if (!empty($_POST['submit']) && $app['status'] === 'draft') {
            if ($miss = submit_missing($app)) { flash('제출 전 채워야 할 항목: ' . implode(', ', $miss), 'err'); redirect(url('edit', ['id' => $id])); }
            $no = $app['app_no'] ?: next_no('AIA', 'app_no');
            update('ai_apps', ['status' => 'submitted', 'app_no' => $no, 'submitted_at' => now(), 'updated_at' => now()], $id);
            audit($id, 'submit', "접수 $no (자동 등급 {$risk['tier']})");
            notify_role(['secretary'], $id, "새 신청 접수: {$app['title']}", "접수번호 $no, 자동 산정 등급 {$risk['tier']}");
            flash("제출되었습니다. 접수번호 $no");
        } else flash('저장되었습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'upload': {
        $app = app_or_404($id);
        if (!is_owner($app) && !is_staff()) break;
        $file = $_FILES['file'] ?? null;
        if (!$file || $file['error'] !== UPLOAD_ERR_OK) { flash('파일을 선택하세요.', 'err'); redirect(url('view', ['id' => $id])); }
        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, AI_UPLOAD_EXT, true) || $file['size'] > AI_UPLOAD_MAX) { flash('허용되지 않는 파일 형식이거나 크기가 큽니다.', 'err'); redirect(url('view', ['id' => $id])); }
        $stored = bin2hex(random_bytes(16)) . '.' . $ext;
        if (!is_dir(AI_UPLOAD_DIR)) mkdir(AI_UPLOAD_DIR, 0750, true);
        move_uploaded_file($file['tmp_name'], AI_UPLOAD_DIR . '/' . $stored);
        $hash = hash_file('sha256', AI_UPLOAD_DIR . '/' . $stored);
        $kind = array_key_exists($_POST['kind'] ?? '', FILE_KINDS) ? $_POST['kind'] : 'etc';
        insert('ai_files', ['app_id' => $id, 'kind' => $kind, 'orig_name' => mb_substr(basename($file['name']), 0, 255), 'stored_name' => $stored,
            'sha256' => $hash, 'size' => (int)$file['size'], 'uploaded_by' => $uid, 'created_at' => now()]);
        audit($id, 'upload', FILE_KINDS[$kind] . ': ' . $file['name'] . ' sha256=' . substr($hash, 0, 16));
        flash('첨부되었습니다.');
        redirect(url('view', ['id' => $id]) . '#files');
    }

    case 'resubmit': {
        $app = app_or_404($id);
        $req = open_request($id);
        if (!is_owner($app) || !$req || !in_array($app['status'], ['rereview', 'supplement'], true)) break;
        $diff = diff_rows(json_decode($req['snapshot'], true), $app);
        $reasons = (array)($_POST['reason'] ?? []);
        foreach ($diff as $d) if (trim((string)($reasons[$d['field']] ?? '')) === '') { flash('변경대조표의 모든 항목에 변경 사유를 적어 주세요.', 'err'); redirect(url('view', ['id' => $id]) . '#changes'); }
        if (!$diff && trim((string)($_POST['no_change_reason'] ?? '')) === '') { flash('바뀐 항목이 없습니다. 첨부 보완 등 사유를 적어 주세요.', 'err'); redirect(url('view', ['id' => $id]) . '#changes'); }
        foreach ($diff as $d) insert('ai_changes', ['app_id' => $id, 'request_id' => $req['id'], 'field' => $d['field'], 'before_val' => $d['before'],
            'after_val' => $d['after'], 'reason' => mb_substr(trim($reasons[$d['field']]), 0, 2000), 'created_at' => now()]);
        if (!$diff) insert('ai_changes', ['app_id' => $id, 'request_id' => $req['id'], 'field' => '_none', 'before_val' => '', 'after_val' => '',
            'reason' => mb_substr(trim($_POST['no_change_reason']), 0, 2000), 'created_at' => now()]);
        q('UPDATE ai_requests SET resolved_at=? WHERE id=?', [now(), $req['id']]);
        $risk = ai_risk($app);
        $to = $app['status'] === 'rereview' ? 'submitted' : 'supp_submitted';
        update('ai_apps', ['status' => $to, 'risk_tier_auto' => $risk['tier'], 'updated_at' => now()], $id);
        audit($id, 'resubmit', ($req['kind'] === 'rereview' ? '재검토' : '보완') . ' 제출, 변경 ' . count($diff) . '건');
        notify_role(['secretary'], $id, ($req['kind'] === 'rereview' ? '재검토' : '보완') . " 제출: {$app['title']}", '변경대조표 ' . count($diff) . '건');
        flash('제출되었습니다. 변경대조표가 함께 저장되었습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'admin_request': case 'supp_request': {
        require_role(['secretary', 'chair', 'admin']);
        $app = app_or_404($id);
        $items = trim((string)($_POST['items'] ?? ''));
        if ($items === '') { flash('요청 내용을 적어 주세요.', 'err'); redirect(url('view', ['id' => $id])); }
        $kind = $a === 'admin_request' ? 'rereview' : 'supplement';
        if ($kind === 'rereview' && $app['status'] !== 'submitted') break;
        insert('ai_requests', ['app_id' => $id, 'kind' => $kind, 'items' => $items, 'snapshot' => json_encode(snapshot($app), JSON_UNESCAPED_UNICODE), 'created_by' => $uid, 'created_at' => now()]);
        update('ai_apps', ['status' => $kind, 'updated_at' => now()], $id);
        audit($id, $kind, $items);
        notify((int)$app['applicant_id'], $id, ($kind === 'rereview' ? '재검토 요청' : '보완 요청') . ": {$app['title']}", $items);
        flash('신청자에게 요청을 보냈습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'admin_return': {
        require_role(['secretary', 'chair', 'admin']);
        $app = app_or_404($id);
        $reason = trim((string)($_POST['reason'] ?? '')) ?: '규정 제13조 금지 사용에 해당';
        update('ai_apps', ['status' => 'returned', 'decision' => 'rejected', 'updated_at' => now()], $id);
        insert('ai_decisions', ['app_id' => $id, 'decision' => 'rejected', 'reason' => '[반려] ' . $reason, 'decided_by' => $uid, 'created_at' => now()]);
        audit($id, 'return', $reason);
        notify((int)$app['applicant_id'], $id, "반려: {$app['title']}", $reason);
        flash('반려 처리했습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'assign': {
        require_role(['secretary', 'chair', 'admin']);
        $app = app_or_404($id);
        if ($app['status'] !== 'submitted') break;
        $tier = in_array($_POST['tier'] ?? '', ['L', 'M', 'H'], true) ? $_POST['tier'] : $app['risk_tier_auto'];
        $type = array_key_exists($_POST['review_type'] ?? '', REVIEW_TYPES) ? $_POST['review_type'] : ['L' => 'exempt', 'M' => 'expedited', 'H' => 'full'][$tier];
        $note = trim((string)($_POST['tier_note'] ?? ''));
        if ($tier !== $app['risk_tier_auto'] && $note === '') { flash('자동 산정 등급과 다르게 정하면 사유를 적어야 합니다.', 'err'); redirect(url('view', ['id' => $id])); }
        q('DELETE FROM ai_reviewers WHERE app_id=? AND submitted_at IS NULL', [$id]);
        $assigned = [];
        if ($type === 'exempt') {
            foreach (rows("SELECT id FROM ai_users WHERE role='chair' AND active=1") as $u) $assigned[(int)$u['id']] = 'primary';
        } else {
            $p = (int)($_POST['primary_id'] ?? 0); $s = (int)($_POST['security_id'] ?? 0);
            if (!$p || !$s || $p === $s) { flash('주검토위원과 보안검토위원을 서로 다르게 지정하세요.', 'err'); redirect(url('view', ['id' => $id])); }
            $assigned[$p] = 'primary'; $assigned[$s] = 'security';
            if ($type === 'full') foreach (rows("SELECT id FROM ai_users WHERE role IN ('reviewer','chair') AND active=1") as $u) $assigned[(int)$u['id']] ??= 'member';
        }
        foreach ($assigned as $rid => $slot) {
            if ($rid === (int)$app['applicant_id']) continue; // 제9조 이해상충
            insert('ai_reviewers', ['app_id' => $id, 'user_id' => $rid, 'slot' => $slot]);
            notify($rid, $id, '심의 배정: ' . $app['title'], REVIEW_TYPES[$type] . ' · ' . ['primary' => '주검토', 'security' => '보안검토', 'member' => '위원'][$slot]);
        }
        update('ai_apps', ['status' => 'in_review', 'risk_tier' => $tier, 'tier_note' => $note, 'review_type' => $type, 'updated_at' => now()], $id);
        audit($id, 'assign', REVIEW_TYPES[$type] . " / 등급 $tier" . ($note ? " ($note)" : ''));
        notify((int)$app['applicant_id'], $id, "심의 시작: {$app['title']}", REVIEW_TYPES[$type] . "로 심의합니다. 위험등급 $tier");
        flash('심의를 배정했습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'review_save': {
        $app = app_or_404($id);
        $rv = row('SELECT * FROM ai_reviewers WHERE app_id=? AND user_id=? ORDER BY id DESC', [$id, $uid]);
        if (!$rv || $app['status'] !== 'in_review') break;
        $cl = [];
        foreach (CHECKLIST as $k => $_) { $v = $_POST['cl'][$k] ?? ''; $cl[$k] = in_array($v, ['Y', 'N', 'NA'], true) ? $v : ''; }
        $rec = array_key_exists($_POST['recommendation'] ?? '', DECISIONS) ? $_POST['recommendation'] : null;
        $final = !empty($_POST['final']);
        if ($final && (!$rec || in_array('', $cl, true))) { flash('제출하려면 체크리스트 전 항목과 권고 판정을 채워야 합니다.', 'err'); redirect(url('view', ['id' => $id]) . '#review'); }
        $wantsFull = empty($_POST['wants_full']) ? 0 : 1;
        update('ai_reviewers', ['checklist' => json_encode($cl), 'opinion' => trim((string)($_POST['opinion'] ?? '')), 'recommendation' => $rec,
            'wants_full' => $wantsFull, 'submitted_at' => $final ? now() : null], (int)$rv['id']);
        if ($final && $wantsFull && $app['review_type'] === 'expedited') {
            update('ai_apps', ['review_type' => 'full', 'updated_at' => now()], $id);
            audit($id, 'escalate', '검토위원 요청으로 정규심의 전환 (제16조 ②)');
            notify_role(['secretary', 'chair'], $id, "정규심의 전환: {$app['title']}", '신속심의 검토위원이 정규심의를 요청했습니다.');
        }
        audit($id, $final ? 'review_submit' : 'review_draft', $rec ? DECISIONS[$rec] : '');
        if ($final) {
            $left = (int)val("SELECT COUNT(*) FROM ai_reviewers WHERE app_id=? AND slot IN ('primary','security') AND submitted_at IS NULL", [$id]);
            if (!$left) notify_role(['secretary', 'chair'], $id, "검토 완료: {$app['title']}", '판정을 입력할 수 있습니다.');
        }
        flash($final ? '심의의견을 제출했습니다.' : '임시 저장했습니다.');
        redirect(url('view', ['id' => $id]) . '#review');
    }

    case 'decide': {
        require_role(['secretary', 'chair', 'admin']);
        $app = app_or_404($id);
        if ($app['status'] !== 'in_review') break;
        $dec = $_POST['decision'] ?? '';
        if (!array_key_exists($dec, DECISIONS)) break;
        $reason = trim((string)($_POST['reason'] ?? ''));
        $cond = trim((string)($_POST['conditions'] ?? ''));
        if (in_array($dec, ['conditional', 'revise', 'rejected'], true) && $reason === '' && $cond === '') { flash('사유 또는 보완 사항을 적어 주세요.', 'err'); redirect(url('view', ['id' => $id]) . '#decide'); }
        insert('ai_decisions', ['app_id' => $id, 'decision' => $dec, 'reason' => $reason, 'conditions' => $cond, 'meeting_date' => ($_POST['meeting_date'] ?? '') ?: null, 'decided_by' => $uid, 'created_at' => now()]);
        $tier = $app['risk_tier'] ?: $app['risk_tier_auto'];
        $msg = DECISIONS[$dec] . ($reason ? "\n사유: $reason" : '') . ($cond ? "\n조건·보완: $cond" : '');
        if ($dec === 'approved' || $dec === 'pilot') {
            $terms = decision_terms($app, $tier, $dec, (int)($_POST['pilot_months'] ?? 3));
            update('ai_apps', ['decision' => $dec, 'conditions' => $cond, 'pilot_scope' => $dec === 'pilot' ? trim((string)($_POST['pilot_scope'] ?? '')) : null], $id);
            finalize_approval($app, $dec === 'pilot' ? 'pilot' : 'approved', $terms);
            $msg .= "\n승인번호 {$terms['approval_no']}, 유효기간 ~{$terms['valid_until']}, 정기보고 {$terms['report_months']}개월마다 (첫 기한 {$terms['next_report_due']})";
        } elseif ($dec === 'conditional' || $dec === 'revise') {
            insert('ai_requests', ['app_id' => $id, 'kind' => 'supplement', 'items' => $cond ?: $reason, 'snapshot' => json_encode(snapshot($app), JSON_UNESCAPED_UNICODE), 'created_by' => $uid, 'created_at' => now()]);
            update('ai_apps', ['status' => 'supplement', 'decision' => $dec, 'conditions' => $cond, 'updated_at' => now()], $id);
        } else {
            update('ai_apps', ['status' => 'rejected', 'decision' => $dec, 'updated_at' => now()], $id);
        }
        audit($id, 'decide', DECISIONS[$dec]);
        notify((int)$app['applicant_id'], $id, '심의 결과 통보: ' . $app['title'], $msg);
        flash('판정을 저장하고 신청자에게 통보했습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'supp_confirm': {
        require_role(['secretary', 'chair', 'admin']);
        $app = app_or_404($id);
        if ($app['status'] !== 'supp_submitted') break;
        if ($app['decision'] === 'conditional' && ($_POST['go'] ?? '') === 'approve') {
            $terms = decision_terms($app, $app['risk_tier'] ?: $app['risk_tier_auto'], 'approved', 0);
            finalize_approval($app, 'approved', $terms + ['decision' => 'approved']);
            insert('ai_decisions', ['app_id' => $id, 'decision' => 'approved', 'reason' => '조건부 승인 보완사항 이행 확인 (간사 확인)', 'decided_by' => $uid, 'created_at' => now()]);
            audit($id, 'supp_confirm', '보완 확인 → 승인 ' . $terms['approval_no']);
            notify((int)$app['applicant_id'], $id, '승인 통보: ' . $app['title'], "보완 이행이 확인되어 승인되었습니다. 승인번호 {$terms['approval_no']}, 유효기간 ~{$terms['valid_until']}");
        } else {
            update('ai_apps', ['status' => 'in_review', 'updated_at' => now()], $id);
            q('UPDATE ai_reviewers SET submitted_at=NULL WHERE app_id=?', [$id]);
            audit($id, 'rereview_start', '보완 제출 건 재심 회부');
            foreach (rows('SELECT user_id FROM ai_reviewers WHERE app_id=?', [$id]) as $r) notify((int)$r['user_id'], $id, '재심 회부: ' . $app['title'], '보완 제출본을 다시 검토해 주세요.');
        }
        flash('처리했습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'report': {
        $app = app_or_404($id);
        $kind = $_POST['kind'] ?? '';
        if (!array_key_exists($kind, REPORT_KINDS)) break;
        if (!is_owner($app) && !is_staff()) break;
        $t = fn($k) => trim((string)($_POST[$k] ?? ''));
        $data = ['app_id' => $id, 'kind' => $kind, 'period_from' => $t('period_from') ?: null, 'period_to' => $t('period_to') ?: null,
            'usage_count' => $t('usage_count') === '' ? null : (int)$t('usage_count'), 'override_rate' => $t('override_rate'),
            'error_cases' => $t('error_cases'), 'minor_changes' => $t('minor_changes'),
            'incident_type' => array_key_exists($t('incident_type'), INCIDENT_TYPES) ? $t('incident_type') : null,
            'occurred_at' => $t('occurred_at') ?: null, 'body' => $t('body'), 'action_taken' => $t('action_taken'),
            'created_by' => $uid, 'created_at' => now()];
        $rid = insert('ai_reports', $data);
        $title = REPORT_KINDS[$kind] . ': ' . $app['title'];
        if ($kind === 'periodic' && in_array($app['status'], LIVE_STATUSES, true)) {
            update('ai_apps', ['next_report_due' => add_months($app['next_report_due'] ?: today(), (int)$app['report_months']), 'updated_at' => now()], $id);
        } elseif ($kind === 'incident') {
            if (in_array($app['status'], LIVE_STATUSES, true)) update('ai_apps', ['status' => 'suspended', 'updated_at' => now()], $id);
            notify_role(['secretary', 'chair', 'admin'], $id, '[긴급] ' . $title, INCIDENT_TYPES[$data['incident_type']] ?? '');
            $title = '';
        } elseif ($kind === 'termination') {
            update('ai_apps', ['status' => 'closed', 'updated_at' => now()], $id);
        }
        if ($title) notify_role(['secretary'], $id, $title, '');
        audit($id, 'report_' . $kind, "보고 #$rid");
        flash($kind === 'incident' ? '사고보고가 접수되었고 에이전트는 운영 정지 상태가 되었습니다. 위원장 확인 후 재개할 수 있습니다.' : REPORT_KINDS[$kind] . '를 제출했습니다.');
        redirect(url('view', ['id' => $id]) . '#post');
    }

    case 'report_ack': {
        require_role(['secretary', 'chair', 'admin']);
        $r = row('SELECT * FROM ai_reports WHERE id=?', [(int)$_POST['report_id']]);
        if (!$r) break;
        $st = ($_POST['status'] ?? '') === 'action_required' ? 'action_required' : 'acknowledged';
        q('UPDATE ai_reports SET status=?, reviewer_note=? WHERE id=?', [$st, trim((string)($_POST['note'] ?? '')), $r['id']]);
        $app = row('SELECT * FROM ai_apps WHERE id=?', [$r['app_id']]);
        audit((int)$r['app_id'], 'report_ack', REPORT_KINDS[$r['kind']] . " #{$r['id']} → " . ($st === 'acknowledged' ? '확인' : '조치 요구'));
        notify((int)$app['applicant_id'], (int)$app['id'], REPORT_KINDS[$r['kind']] . ' 검토 결과: ' . $app['title'], ($st === 'acknowledged' ? '확인 완료' : '조치 요구') . "\n" . ($_POST['note'] ?? ''));
        flash('보고를 처리했습니다.');
        redirect(url('view', ['id' => $r['app_id']]) . '#post');
    }

    case 'killswitch': {
        $app = app_or_404($id);
        if (!is_owner($app) && !is_staff()) break;
        if (!in_array($app['status'], LIVE_STATUSES, true)) break;
        update('ai_apps', ['status' => 'suspended', 'updated_at' => now()], $id);
        audit($id, 'killswitch', trim((string)($_POST['reason'] ?? '')) ?: '운영 정지');
        notify_role(['secretary', 'chair'], $id, '운영 정지(킬스위치): ' . $app['title'], (string)($_POST['reason'] ?? ''));
        flash('운영 정지 상태로 바꿨습니다. 실제 에이전트의 서비스 계정·연동 권한 회수도 바로 하세요.', 'warn');
        redirect(url('view', ['id' => $id]));
    }

    case 'set_status': {
        require_role(['chair', 'admin']);
        $app = app_or_404($id);
        $to = $_POST['to'] ?? '';
        $reason = trim((string)($_POST['reason'] ?? ''));
        $allowed = ['resume' => ['suspended'], 'suspend' => LIVE_STATUSES, 'revoke' => array_merge(LIVE_STATUSES, ['suspended']), 'promote' => ['pilot']];
        if (!isset($allowed[$to]) || !in_array($app['status'], $allowed[$to], true)) break;
        if ($reason === '') { flash('사유를 적어 주세요.', 'err'); redirect(url('view', ['id' => $id])); }
        if ($to === 'promote') {
            $terms = decision_terms($app, $app['risk_tier'] ?: 'H', 'approved', 0);
            unset($terms['approval_no']);
            update('ai_apps', $terms + ['status' => 'approved', 'decision' => 'approved', 'pilot_scope' => null, 'updated_at' => now()], $id);
            insert('ai_decisions', ['app_id' => $id, 'decision' => 'approved', 'reason' => '시범운영 결과 확인 후 본승인: ' . $reason, 'decided_by' => $uid, 'created_at' => now()]);
            audit($id, 'promote', $reason);
            notify((int)$app['applicant_id'], $id, '본승인 전환: ' . $app['title'], "유효기간 ~{$terms['valid_until']}, 정기보고 {$terms['report_months']}개월마다");
            flash('본승인으로 전환했습니다.');
            redirect(url('view', ['id' => $id]));
        }
        $new = ['resume' => $app['decision'] === 'pilot' ? 'pilot' : 'approved', 'suspend' => 'suspended', 'revoke' => 'revoked'][$to];
        update('ai_apps', ['status' => $new, 'updated_at' => now()], $id);
        audit($id, $to, $reason);
        notify((int)$app['applicant_id'], $id, ['resume' => '운영 재개', 'suspend' => '승인 정지', 'revoke' => '승인 취소'][$to] . ': ' . $app['title'], $reason);
        flash('상태를 변경했습니다.');
        redirect(url('view', ['id' => $id]));
    }

    case 'clone': {
        $app = app_or_404($id);
        $kind = ($_POST['kind'] ?? '') === 'renewal' ? 'renewal' : 'change';
        if (!is_owner($app) || !in_array($app['status'], array_merge(LIVE_STATUSES, ['suspended', 'expired']), true)) break;
        $copy = array_intersect_key($app, TRACKED + ['dept' => 1, 'flags' => 1, 'risk_tier_auto' => 1]);
        $nid = insert('ai_apps', $copy + ['kind' => $kind, 'parent_id' => $id, 'applicant_id' => $uid, 'status' => 'draft', 'created_at' => now(), 'updated_at' => now()]);
        audit($nid, 'create', ($kind === 'change' ? '변경심의' : '갱신') . ' 신청 작성 (원 승인 #' . $id . ')');
        flash(($kind === 'change' ? '변경심의' : '갱신') . ' 신청서를 만들었습니다. 바뀌는 부분만 고치고 제출하세요.');
        redirect(url('edit', ['id' => $nid]));
    }

    case 'notices_read':
        q('UPDATE ai_notices SET read_at=? WHERE user_id=? AND read_at IS NULL', [now(), $uid]);
        redirect(url('notices'));

    case 'coi_sign':
        q('UPDATE ai_users SET coi_signed_at=? WHERE id=?', [now(), $uid]);
        audit(null, 'coi_sign', '이해상충 서약');
        flash('이해상충 서약을 제출했습니다.');
        redirect(url('home'));

    case 'settings': {
        require_role(['admin']);
        set_setting('committee_mode', ($_POST['committee_mode'] ?? 'A') === 'B' ? 'B' : 'A');
        set_setting('committee_name', trim((string)($_POST['committee_name'] ?? '')) ?: 'AI거버넌스위원회');
        if (isset($_POST['model_catalog'])) { $mc = trim(str_replace("\r", '', (string)$_POST['model_catalog'])); set_setting('model_catalog', $mc === trim(MODEL_CATALOG_DEFAULT) ? '' : mb_substr($mc, 0, 8000)); }
        foreach ((array)($_POST['role'] ?? []) as $u => $r)
            if (in_array($r, ['applicant', 'secretary', 'reviewer', 'chair', 'admin'], true)) q('UPDATE ai_users SET role=? WHERE id=?', [$r, (int)$u]);
        if (trim((string)($_POST['new_name'] ?? '')) !== '')
            insert('ai_users', ['login' => 'u' . bin2hex(random_bytes(3)), 'name' => trim($_POST['new_name']), 'dept' => trim((string)$_POST['new_dept']),
                'email' => trim((string)$_POST['new_email']), 'role' => $_POST['new_role'] ?? 'applicant']);
        audit(null, 'settings', '설정 변경');
        flash('설정을 저장했습니다.');
        redirect(url('settings'));
    }
    }
    flash('처리할 수 없는 요청입니다.', 'err');
    redirect($_SERVER['HTTP_REFERER'] ?? url('home'));
}

// 페이지 열 때마다 유효기간 만료 처리 (cron 없이도 동작)
function housekeeping(): void {
    foreach (rows("SELECT id,title,applicant_id FROM ai_apps WHERE status IN ('approved','pilot') AND valid_until < ?", [today()]) as $a) {
        update('ai_apps', ['status' => 'expired', 'updated_at' => now()], (int)$a['id']);
        insert('ai_audit', ['app_id' => $a['id'], 'user_id' => null, 'action' => 'expire', 'detail' => '유효기간 만료', 'ip' => 'system', 'created_at' => now()]);
        notify((int)$a['applicant_id'], (int)$a['id'], '유효기간 만료: ' . $a['title'], '운영을 이어가려면 갱신 신청이 필요합니다.');
    }
}

<?php
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    if (AI_DB_DRIVER === 'sqlite') {
        $fresh = !file_exists(AI_SQLITE_PATH);
        $pdo = new PDO('sqlite:' . AI_SQLITE_PATH);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        if ($fresh) ai_install($pdo);
    } else {
        $dsn = AI_DB_SOCKET ? 'mysql:unix_socket=' . AI_DB_SOCKET : 'mysql:host=' . AI_DB_HOST;
        $pdo = new PDO($dsn . ';dbname=' . AI_DB_NAME . ';charset=utf8mb4', AI_DB_USER, AI_DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $has = $pdo->query("SHOW TABLES LIKE 'ai_apps'")->fetch();
        if (!$has) ai_install($pdo);
    }
    return $pdo;
}

function ai_schema_sql(string $driver): string {
    $sql = file_get_contents(__DIR__ . '/../sql/schema.sql');
    if ($driver === 'sqlite') {
        return str_replace(['{{PK}}', '{{ENGINE}}'], ['INTEGER PRIMARY KEY AUTOINCREMENT', ''], $sql);
    }
    return str_replace(['{{PK}}', '{{ENGINE}}'], ['INT AUTO_INCREMENT PRIMARY KEY', ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'], $sql);
}

function ai_install(PDO $pdo): void {
    $sql = ai_schema_sql(AI_DB_DRIVER);
    $sql = preg_replace('/^--.*$/m', '', $sql);
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) $pdo->exec($stmt);
    $users = [
        ['admin', '시스템관리자', '의료정보팀', 'admin@example.org', 'admin'],
        ['sec', '간사(데모)', 'AI거버넌스위원회', 'sec@example.org', 'secretary'],
        ['chair', '위원장(데모)', '안과', 'chair@example.org', 'chair'],
        ['rev1', '주검토위원(데모)', '내과', 'rev1@example.org', 'reviewer'],
        ['rev2', '보안검토위원(데모)', '의료정보팀', 'rev2@example.org', 'reviewer'],
        ['app1', '신청자(데모)', '안과', 'app1@example.org', 'applicant'],
    ];
    // 데모 사용자는 모의 운영일 때만 만듦 (운영에서는 포털 계정이 처음 들어올 때 자동 등록)
    if (AI_DEMO_MODE) { $st = $pdo->prepare('INSERT INTO ai_users(login,name,dept,email,role) VALUES (?,?,?,?,?)'); foreach ($users as $u) $st->execute($u); }
    $set = $pdo->prepare('INSERT INTO ai_settings(k,v) VALUES (?,?)');
    $set->execute(['committee_mode', 'A']);
    $set->execute(['committee_name', 'AI거버넌스위원회']);
}

function q(string $sql, array $p = []): PDOStatement {
    $st = db()->prepare($sql);
    $st->execute($p);
    return $st;
}
function row(string $sql, array $p = []): ?array { $r = q($sql, $p)->fetch(); return $r ?: null; }
function rows(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function val(string $sql, array $p = []) { $r = q($sql, $p)->fetchColumn(); return $r === false ? null : $r; }

function insert(string $table, array $data): int {
    $cols = array_keys($data);
    $sql = "INSERT INTO $table (" . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')';
    q($sql, array_values($data));
    return (int)db()->lastInsertId();
}
function update(string $table, array $data, int $id): void {
    $set = implode(',', array_map(fn($c) => "$c=?", array_keys($data)));
    q("UPDATE $table SET $set WHERE id=?", [...array_values($data), $id]);
}
function setting(string $k, $default = null) { return val('SELECT v FROM ai_settings WHERE k=?', [$k]) ?? $default; }
function set_setting(string $k, string $v): void {
    if (val('SELECT COUNT(*) FROM ai_settings WHERE k=?', [$k])) q('UPDATE ai_settings SET v=? WHERE k=?', [$v, $k]);
    else q('INSERT INTO ai_settings(k,v) VALUES (?,?)', [$k, $v]);
}

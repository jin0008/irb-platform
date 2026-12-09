-- =====================================================================
--  중앙대학교광명병원 IRB 전자심의시스템 - 데이터베이스 스키마
--  MySQL 5.7+ / MariaDB 10.2+  (닷홈 phpMyAdmin > 가져오기 로 실행)
--  문자셋: utf8mb4
-- =====================================================================
SET NAMES utf8mb4;

-- 사용자 / 권한 ------------------------------------------------------------
--  role : admin(관리자) / reviewer(심사자) / researcher(연구자) / pending(가입 승인 대기)
--  sub  : 연구자 직종 - 연구책임자 / 연구간호사 / 공동연구자
CREATE TABLE IF NOT EXISTS irb_users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  login_id      VARCHAR(64)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name          VARCHAR(50)  NOT NULL,
  dept          VARCHAR(100) NOT NULL DEFAULT '',
  position      VARCHAR(50)  NOT NULL DEFAULT '',
  emp_no        VARCHAR(30)  NOT NULL DEFAULT '',
  email         VARCHAR(120) NOT NULL DEFAULT '',
  phone         VARCHAR(40)  NOT NULL DEFAULT '',
  role          VARCHAR(20)  NOT NULL DEFAULT 'pending',   -- admin / reviewer / researcher / sponsor(의뢰자·CRA) / pending / rejected
  sub           VARCHAR(20)  NOT NULL DEFAULT '',
  req_role      VARCHAR(20)  NOT NULL DEFAULT '',
  req_sub       VARCHAR(20)  NOT NULL DEFAULT '',
  req_note      VARCHAR(255) NOT NULL DEFAULT '',
  expertise     VARCHAR(255) NOT NULL DEFAULT '',   -- 심사자 전문분야 (쉼표 구분)
  category      VARCHAR(30)  NOT NULL DEFAULT '',   -- 의학·과학계 / 비과학계 / 비소속(외부)
  committee     VARCHAR(30)  NOT NULL DEFAULT '',   -- 제1위원회 등
  active        TINYINT(1)   NOT NULL DEFAULT 1,    -- 0: 로그인 불가 / 배정 제외
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login    DATETIME     NULL,
  agreed_at     DATETIME     NULL,                  -- 개인정보 수집·이용 / 연구윤리 서약 동의 시각
  reject_reason VARCHAR(255) NOT NULL DEFAULT '',
  profile       LONGTEXT     NULL,                  -- 학력·경력·면허·연구경험·이해상충 공개 (JSON)
  roles         TEXT         NULL,                  -- 다중 역할 JSON
  last_ip       VARCHAR(45)  NOT NULL DEFAULT '',
  prev_login    DATETIME     NULL,
  prev_ip       VARCHAR(45)  NOT NULL DEFAULT '',
  registered_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_login (login_id),
  KEY idx_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 교육 이수 내역 (이수증 파일은 irb_files) ------------------------------------------
CREATE TABLE IF NOT EXISTS irb_trainings (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       INT UNSIGNED NOT NULL,
  category      VARCHAR(30)  NOT NULL,            -- GCP 기본 / GCP 보수 / 연구윤리 / IRB 위원 교육 / 개인정보보호 / 기타
  title         VARCHAR(200) NOT NULL,
  org           VARCHAR(100) NOT NULL DEFAULT '',
  completed_on  DATE         NOT NULL,
  expires_on    DATE         NULL,                -- NULL = 유효기간 없음
  hours         DECIMAL(5,1) NULL,
  file_id       VARCHAR(40)  NOT NULL DEFAULT '', -- irb_files.id (이수증)
  note          VARCHAR(255) NOT NULL DEFAULT '',
  verified_by   INT UNSIGNED NULL,                -- 사무국 확인
  verified_at   DATETIME     NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user (user_id),
  KEY idx_exp (expires_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 연구과제 (과제 1건 = JSON 문서 1개) -------------------------------------------
CREATE TABLE IF NOT EXISTS irb_studies (
  id          VARCHAR(40)  NOT NULL,
  data        LONGTEXT     NOT NULL,                 -- 과제 전체 (JSON)
  title       VARCHAR(500) NOT NULL DEFAULT '',
  status      VARCHAR(20)  NOT NULL DEFAULT '임시저장',
  irb_no      VARCHAR(40)  NOT NULL DEFAULT '',
  pi_id       INT UNSIGNED NULL,
  created_by  INT UNSIGNED NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_status (status),
  KEY idx_pi (pi_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 과제 열람 권한 색인 (저장 시 서버가 자동 재생성) -------------------------------
--  kind : pi / team / reviewer / creator
CREATE TABLE IF NOT EXISTS irb_study_access (
  study_id  VARCHAR(40)  NOT NULL,
  user_id   INT UNSIGNED NOT NULL,
  kind      VARCHAR(12)  NOT NULL,
  PRIMARY KEY (study_id, user_id, kind),
  KEY idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 첨부파일 (실제 파일은 uploads/ 폴더, 웹 직접접근 차단) ------------------------------
CREATE TABLE IF NOT EXISTS irb_files (
  id           VARCHAR(40)  NOT NULL,
  study_id     VARCHAR(40)  NOT NULL DEFAULT '',
  name         VARCHAR(255) NOT NULL,
  file_key     VARCHAR(80)  NOT NULL,
  mime         VARCHAR(100) NOT NULL,
  size         INT UNSIGNED NOT NULL DEFAULT 0,
  uploaded_by  INT UNSIGNED NOT NULL,
  is_public    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_study (study_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- HelpDesk · 모니터링실 예약 --------------------------------------------------------
CREATE TABLE IF NOT EXISTS irb_helpdesk (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  category     VARCHAR(20)  NOT NULL DEFAULT '기타',
  title        VARCHAR(200) NOT NULL,
  body         TEXT         NOT NULL,
  is_private   TINYINT(1)   NOT NULL DEFAULT 1,
  answer       TEXT         NULL,
  answered_by  INT UNSIGNED NULL,
  answered_at  DATETIME     NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS irb_monitoring (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  study_id    VARCHAR(40)  NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  room        VARCHAR(50)  NOT NULL,
  use_date    DATE         NOT NULL,
  start_time  CHAR(5)      NOT NULL,
  end_time    CHAR(5)      NOT NULL,
  visitors    VARCHAR(255) NOT NULL DEFAULT '',
  purpose     VARCHAR(255) NOT NULL DEFAULT '',
  status      VARCHAR(10)  NOT NULL DEFAULT '신청',   -- 신청 / 승인 / 반려 / 취소
  admin_note  VARCHAR(255) NOT NULL DEFAULT '',
  decided_by  INT UNSIGNED NULL,
  decided_at  DATETIME     NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_date (use_date, room)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 회의일정 · 공지 (k = 'board') -------------------------------------------------
CREATE TABLE IF NOT EXISTS irb_board (
  k           VARCHAR(40) NOT NULL,
  v           LONGTEXT    NOT NULL,
  updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (k)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 감사 로그 (로그인, 저장, 상태변경, 권한변경, 파일 열람) ------------------------------
CREATE TABLE IF NOT EXISTS irb_audit (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NULL,
  user_name   VARCHAR(50)  NOT NULL DEFAULT '',
  action      VARCHAR(40)  NOT NULL,
  target      VARCHAR(60)  NOT NULL DEFAULT '',
  detail      TEXT         NULL,
  ip          VARCHAR(45)  NOT NULL DEFAULT '',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_target (target),
  KEY idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

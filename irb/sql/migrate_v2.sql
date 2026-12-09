-- =====================================================================
--  v2 업데이트 (가입 절차 · 내 이력 관리)
--  이미 schema.sql 을 실행한 DB에서 1회만 실행하세요.
--  (새로 설치하는 경우에는 schema.sql 에 포함되어 있으므로 실행하지 않습니다)
-- =====================================================================
SET NAMES utf8mb4;
ALTER TABLE irb_users
  ADD COLUMN position      VARCHAR(50)  NOT NULL DEFAULT '' AFTER dept,
  ADD COLUMN emp_no        VARCHAR(30)  NOT NULL DEFAULT '' AFTER position,
  ADD COLUMN agreed_at     DATETIME     NULL,
  ADD COLUMN reject_reason VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN profile       LONGTEXT     NULL;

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

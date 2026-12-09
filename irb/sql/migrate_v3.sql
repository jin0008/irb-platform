-- =====================================================================
--  v3 업데이트 (의뢰자·다중역할·공지 팝업·서식함·HelpDesk·모니터링실)
--  v2 까지 적용된 DB에서 1회만 실행하세요. (새 설치는 schema.sql 에 포함)
-- =====================================================================
SET NAMES utf8mb4;
ALTER TABLE irb_users
  ADD COLUMN roles         TEXT         NULL,                  -- 다중 역할 JSON [{"role":"researcher","sub":"연구책임자"},...]
  ADD COLUMN last_ip       VARCHAR(45)  NOT NULL DEFAULT '',
  ADD COLUMN prev_login    DATETIME     NULL,                  -- 직전 접속 (최종접속시간 표시)
  ADD COLUMN prev_ip       VARCHAR(45)  NOT NULL DEFAULT '',
  ADD COLUMN registered_by INT UNSIGNED NULL;                  -- 연구원 등록자(책임연구자·의뢰사)

ALTER TABLE irb_files ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 0;  -- 공지 첨부·서식함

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

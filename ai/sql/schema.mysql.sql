-- MySQL/MariaDB 설치용 (처음 접속 시 자동 설치되므로 수동 실행은 선택)
SET NAMES utf8mb4;

CREATE TABLE ai_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  login VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(60) NOT NULL,
  dept VARCHAR(80),
  email VARCHAR(120),
  role VARCHAR(20) NOT NULL DEFAULT 'applicant',  -- applicant | secretary | reviewer | chair | admin
  portal_id VARCHAR(60),
  active INTEGER NOT NULL DEFAULT 1,
  coi_signed_at VARCHAR(20)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_apps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_no VARCHAR(30),
  kind VARCHAR(12) NOT NULL DEFAULT 'new',        -- new | change | renewal
  parent_id INTEGER,
  title VARCHAR(200) NOT NULL,
  dept VARCHAR(80),
  applicant_id INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  purpose TEXT,
  alternatives TEXT,
  model_name VARCHAR(120),
  vendor VARCHAR(120),
  deploy_type VARCHAR(20),                         -- onprem | domestic_cloud | overseas | personal_sub
  server_location VARCHAR(200),
  train_on_input INTEGER NOT NULL DEFAULT 0,
  retention VARCHAR(120),
  data_grade INTEGER NOT NULL DEFAULT 0,
  autonomy_grade INTEGER NOT NULL DEFAULT 0,
  data_items TEXT,
  perms TEXT,                                      -- JSON 배열
  tools TEXT,
  human_checkpoint TEXT,
  log_plan TEXT,
  killswitch_plan TEXT,
  owner_name VARCHAR(60),
  deputy_name VARCHAR(60),
  users_scope TEXT,
  patient_notice TEXT,
  mod_vulnerable INTEGER NOT NULL DEFAULT 0,
  mod_external_api INTEGER NOT NULL DEFAULT 0,
  mod_multi_agent INTEGER NOT NULL DEFAULT 0,
  flags TEXT,                                      -- 금지 사용 자가점검 JSON
  irb_no VARCHAR(60),
  drb_no VARCHAR(60),
  test_cases INTEGER,
  test_error_rate VARCHAR(30),
  test_summary TEXT,
  risk_tier VARCHAR(2),
  risk_tier_auto VARCHAR(2),
  tier_note TEXT,
  review_type VARCHAR(12),                         -- exempt | expedited | full
  approval_no VARCHAR(40),
  decision VARCHAR(20),
  approved_at VARCHAR(20),
  valid_until VARCHAR(20),
  report_months INTEGER,
  next_report_due VARCHAR(20),
  conditions TEXT,
  pilot_scope TEXT,
  submitted_at VARCHAR(20),
  created_at VARCHAR(20) NOT NULL,
  updated_at VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_files (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_id INTEGER NOT NULL,
  report_id INTEGER,
  kind VARCHAR(30) NOT NULL,
  orig_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(100) NOT NULL,
  sha256 CHAR(64) NOT NULL,
  size INTEGER NOT NULL,
  uploaded_by INTEGER NOT NULL,
  created_at VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_reviewers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  slot VARCHAR(12) NOT NULL,                       -- primary | security | member
  checklist TEXT,
  opinion TEXT,
  recommendation VARCHAR(20),
  wants_full INTEGER NOT NULL DEFAULT 0,
  submitted_at VARCHAR(20)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_id INTEGER NOT NULL,
  kind VARCHAR(12) NOT NULL,                       -- rereview (재검토: 행정검토 단계) | supplement (보완: 심의 후)
  items TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  created_by INTEGER NOT NULL,
  created_at VARCHAR(20) NOT NULL,
  resolved_at VARCHAR(20)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_changes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_id INTEGER NOT NULL,
  request_id INTEGER,
  field VARCHAR(40) NOT NULL,
  before_val TEXT,
  after_val TEXT,
  reason TEXT,
  created_at VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_decisions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_id INTEGER NOT NULL,
  decision VARCHAR(20) NOT NULL,                   -- approved | pilot | conditional | revise | rejected
  reason TEXT,
  conditions TEXT,
  meeting_date VARCHAR(20),
  decided_by INTEGER NOT NULL,
  created_at VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_id INTEGER NOT NULL,
  kind VARCHAR(20) NOT NULL,                       -- periodic | incident | killswitch | termination | appeal
  period_from VARCHAR(20),
  period_to VARCHAR(20),
  usage_count INTEGER,
  override_rate VARCHAR(20),
  error_cases TEXT,
  minor_changes TEXT,
  incident_type VARCHAR(30),
  occurred_at VARCHAR(20),
  body TEXT,
  action_taken TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'submitted', -- submitted | acknowledged | action_required
  reviewer_note TEXT,
  created_by INTEGER NOT NULL,
  created_at VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_notices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  app_id INTEGER,
  title VARCHAR(200) NOT NULL,
  body TEXT,
  read_at VARCHAR(20),
  created_at VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_audit (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_id INTEGER,
  user_id INTEGER,
  action VARCHAR(40) NOT NULL,
  detail TEXT,
  ip VARCHAR(45),
  created_at VARCHAR(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_settings (
  k VARCHAR(40) PRIMARY KEY,
  v TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX ix_ai_apps_status ON ai_apps(status);
CREATE INDEX ix_ai_apps_applicant ON ai_apps(applicant_id);
CREATE INDEX ix_ai_audit_app ON ai_audit(app_id);
CREATE INDEX ix_ai_notices_user ON ai_notices(user_id);

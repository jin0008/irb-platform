# irb-platform

병원 연구 플랫폼 — IRB 심의 · eCRF · 연구비 · DRB · AI 심의 (PHP 7.4 + MySQL)

## 로컬에서 보기

Docker Desktop을 켠 뒤:

```
docker compose up -d
```

- http://localhost:8080/irb/ — 모의 계정 `admin` / `irb1234!` (연구자 `pi1`)
- 코드 수정 후 새로고침만 하면 반영
- 끄기: `docker compose down` · DB를 모의 데이터로 초기화: `docker compose down -v`

## 배포

지금은 닷홈(visionresearch.co.kr/irb)에서 운영합니다.

1. 수정 → GitHub Desktop에서 커밋 · 푸시
2. FTP로 닷홈 `/html` 아래에 업로드

`config.php`(DB 비밀번호 · API 키)는 저장소에 없습니다. 서버에 있는 파일을 그대로 두세요.

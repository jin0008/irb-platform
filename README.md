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

## AI 연결 (원내 모델 또는 외부 AI)

AI 기능(워드 자동 입력 · 서류 검토 · 매뉴얼 도우미 · 알림 요약)은 아래 중 하나를 설정하면 켜집니다. `config.php` 또는 환경변수에 넣습니다.

| 경우 | 설정 |
|---|---|
| 병원 자체 모델 (Ollama · vLLM 등, 외부 전송 없음) | `LLM_BASE_URL=http://<원내서버>:11434/v1` · `LLM_MODEL=<모델명>` · `LLM_INTERNAL=true` |
| GPT 등 OpenAI 호환 외부 서비스 | `LLM_BASE_URL=https://api.openai.com/v1` · `LLM_MODEL=<모델명>` · `LLM_API_KEY=<키>` |
| Claude | `ANTHROPIC_API_KEY=<키>` |

- 둘 다 설정되어 있으면 `LLM_PROVIDER=openai` 또는 `anthropic`으로 고릅니다(기본은 LLM_BASE_URL 쪽).
- `LLM_INTERNAL=true`이면 화면에 "원내 AI · 외부 전송 없음"으로 표시됩니다. 원내 서버가 느리면 `LLM_TIMEOUT=180`(초)처럼 늘립니다.
- 원내 모델은 한 번에 읽는 길이가 작아서 문서를 2만 자까지만 보냅니다. 컨텍스트가 큰 서버면 `LLM_MAX_CHARS=60000`처럼 늘립니다. 추론형 모델(qwen3 등)은 `LLM_REASONING=none`을 권합니다(응답이 몇 배 빨라짐).

로컬에서 원내 모델 시험: `.env` 파일에 아래를 넣고 `docker compose --profile llm up -d` → `docker compose exec llm ollama pull <모델명>`

```
LLM_BASE_URL=http://llm:11434/v1
LLM_MODEL=<모델명>
LLM_INTERNAL=true
```

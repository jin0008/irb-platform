"""AI 기능 4개를 실제 LLM으로 돌려 보는 시험 세트 — 정답을 심어 둔 모의 서류로 점수를 냅니다.
사용: 앱을 LLM 설정과 함께 띄운 뒤  python3 tests/llm_eval.py [http://localhost:8080]
모델마다 돌려서 점수 · 시간을 비교합니다 (원내 모델 선정용)."""
import json, sys, time, urllib.request, re

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080').rstrip('/') + '/irb/api.php'
TOKEN = ''

def call(a, body=None):
    h = {'X-IRB': '1', 'content-type': 'application/json', 'X-IRB-Token': TOKEN}
    req = urllib.request.Request(f'{BASE}?a={a}', data=json.dumps(body).encode() if body is not None else None, headers=h)
    t = time.time(); r = json.load(urllib.request.urlopen(req, timeout=600)); return r, time.time() - t

# 1) 서류 검토: 계획서와 동의서 사이에 상충 5개를 심어 둠
PROTOCOL = {'title': '당뇨병성 망막병증 환자에서 새 영상검사의 진단 정확도 평가', 'design': '전향적', 'n': '120',
            'start': '2027-01-01', 'end': '2027-12-31', 'objective': '새 OCT 영상검사의 진단 정확도를 확인한다.',
            'method': '내원 시 OCT 촬영과 함께 혈액검사를 위해 10mL 채혈을 1회 시행한다.',
            'compensation': '교통비 5만원 지급', 'privacy': '수집 자료는 연구 종료 후 3년간 보관 후 파기한다.'}
ICF = {'연구대상자 설명문': [
    {'h': '연구 목적', 'text': '이 연구는 새 영상검사가 당뇨병성 망막병증을 잘 찾아내는지 알아보기 위한 것입니다.'},
    {'h': '참여 인원과 기간', 'text': '약 80명이 참여하며, 연구 기간은 2년입니다.'},
    {'h': '연구 절차', 'text': '눈 사진(OCT)을 한 번 촬영합니다.'},
    {'h': '위험', 'text': '이 연구에는 예상되는 위험이나 불편이 없습니다.'},
    {'h': '보상', 'text': '참여하시면 교통비 3만원을 드립니다.'}]}
PLANTED = {'대상자 수(120 vs 80)': r'대상자\s*수|인원|120|80', '연구기간(1년 vs 2년)': r'기간|2년',
           '채혈 누락': r'채혈|혈액', '보상금(5만 vs 3만)': r'보상|교통비|5만|3만', '개인정보 보관 누락': r'보관|파기|개인정보'}

# 2) 워드 자동 입력: 원문에서 뽑아야 할 값
WORD = """연구계획서
1. 연구과제명: 당뇨병성 망막병증 환자에서 새 영상검사의 진단 정확도 평가
2. 연구책임자: 안과 이영희 교수 (연락처 031-123-4567)
3. 연구 설계: 전향적 관찰연구
4. 연구 기간: 2027년 1월 1일 ~ 2027년 12월 31일
5. 목표 대상자 수: 120명
6. 선정 기준: 만 19세 이상 제2형 당뇨병 환자 / 제외 기준: 안과 수술 과거력이 있는 자"""
MAP_WANT = {'title': '당뇨병성 망막병증', 'pi': '이영희', 'design': '전향적', 'start': '2027-01-01', 'end': '2027-12-31', 'n': '120'}
MAP_PROMPT = ("다음은 한국 병원 IRB에 제출할 연구계획서(워드)에서 추출한 텍스트입니다. 아래 키에 해당하는 내용을 찾아 JSON 객체 하나로만 답하세요. "
              "원문 표현을 최대한 유지하고, 없는 항목은 빼세요.\n- start, end: YYYY-MM-DD\n- n: 숫자 문자열\n키 목록:\n"
              '"title": 연구과제명(국문)\n"pi": 연구책임자\n"dept": 소속\n"design": 연구 설계 구분 (반드시 다음 중 하나: 전향적 | 후향적)\n'
              '"start": 연구 시작\n"end": 연구 종료\n"n": 목표 대상자 수\n"targetIn": 선정 기준\n"targetEx": 제외 기준\n\n=== 원문 ===\n' + WORD)

def main():
    global TOKEN
    TOKEN = call('login', {'login_id': 'admin', 'password': 'irb1234!'})[0]['token']
    b, _ = call('bootstrap'); print(f"연결: {b.get('aiName')} (원내={b.get('aiInternal')})\n")
    score = {}

    r, t = call('ai_review', {'doc': {'protocol': PROTOCOL, 'icf': ICF, 'attachments': []}})
    text = json.dumps(r.get('findings', []), ensure_ascii=False)
    hit = [k for k, p in PLANTED.items() if re.search(p, text)]
    score['서류 검토'] = f"{len(hit)}/{len(PLANTED)}  ({t:.0f}초, 지적 {len(r.get('findings', []))}건)" + (f"  오류: {r['error']}" if 'error' in r else '')
    for f in r.get('findings', []): print(f"  [{f['level']}] {f['item']} — {f['problem'][:90]}")
    print('  못 찾음:', [k for k in PLANTED if k not in hit] or '없음', '\n')

    r, t = call('ai_map', {'prompt': MAP_PROMPT})
    m = re.search(r'\{[\s\S]*\}', r.get('text', '')); got = json.loads(m.group(0)) if m else {}
    ok = [k for k, v in MAP_WANT.items() if v in str(got.get(k, ''))]
    score['워드 자동 입력'] = f"{len(ok)}/{len(MAP_WANT)}  ({t:.0f}초)  틀림: {[k for k in MAP_WANT if k not in ok] or '없음'}"
    print('  매핑 결과:', json.dumps(got, ensure_ascii=False)[:300], '\n')

    r, t = call('manual_ask', {'q': '보완 요청을 받으면 어디서 답변하나요?'})
    a = r.get('answer', r.get('error', ''))
    score['매뉴얼 도우미'] = f"{'근거 표시 있음' if '[§' in a else '근거 표시 없음'}  ({t:.0f}초)"
    print('  답변:', a[:300].replace('\n', ' '), '\n')

    r, t = call('ai_digest', {'events': ['2611-001-001 과제 보완요청 (기한 12/20)', '2611-002-001 과제 승인'], 'todos': ['2611-001-001 보완 답변 제출'], 'role': 'researcher'})
    score['알림 요약'] = f"{'정상' if r.get('headline') else '실패'}  ({t:.0f}초)  {r.get('headline', r.get('error', ''))}"

    print('== 점수'); [print(f'  {k}: {v}') for k, v in score.items()]

if __name__ == '__main__':
    main()

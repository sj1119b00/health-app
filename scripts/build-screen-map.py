#!/usr/bin/env python3
"""캡처 스크린샷들을 트리형 단일 HTML(이미지 base64 내장)로 묶는다."""
import base64, os, html, sys

SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots"
OUT = sys.argv[2] if len(sys.argv) > 2 else "docs/app-screen-map.html"

# (파일, 제목, 설명) — flow별로 묶음
FLOWS = [
    ("시작 · 홈", "앱을 켜면 처음 한 번 사용설명서가 뜨고, 닫으면 홈입니다. 홈이 모든 흐름의 출발점이에요.", [
        ("01-guide.png", "첫 실행 · 사용 설명서", "처음 켜면 자동으로 1회 표시. <b>[✕ 닫기]</b> 또는 <b>[닫고 시작하기]</b>로 홈으로. 화면별 아코디언 목차."),
        ("02-home-empty.png", "홈 (기록 없음)", "출발점. 상단 <b>[기록][설정]</b>, 큰 <b>[운동 시작]</b>, <b>[＋ 루틴 만들기]</b>. 기록·루틴이 쌓이면 이번주 카드·내 루틴 목록이 생김."),
    ]),
    ("① ＋ 루틴 만들기", "홈의 [＋ 루틴 만들기] → 운동을 담고 무게·횟수·세트(필요하면 세트별·드롭세트)까지 정해 저장.", [
        ("06-routine-new.png", "루틴 만들기 (빈 화면)", "이름을 적고 <b>[＋ 운동 추가]</b>로 운동을 검색해 담음."),
        ("07-routine-card.png", "운동 카드 펼침", "담으면 카드가 펼쳐져 <b>무게·횟수·세트·휴식</b>을 −/+ 스테퍼로 설정. <b>[세트별로 다르게]</b>로 세트마다 다르게."),
        ("08-routine-pertset.png", "세트별로 다르게", "세트마다 무게·횟수를 따로. 각 세트 우측 <b>[드롭]</b>으로 그 세트를 드롭세트로."),
        ("09-routine-drop.png", "세트 = 드롭세트", "드롭 단계(무게·횟수)를 입력, <b>[＋ 드롭 추가]</b>. <b>[저장]</b>하면 홈으로(이 드롭은 운동 시작 시 자동으로 채워짐)."),
        ("10-home-routine.png", "저장 후 홈", "‘내 루틴’에 행이 생김. 행을 누르면 <b>[✎ 편집]</b>(이 편집 화면). 운동 시작은 큰 버튼으로 일원화."),
    ]),
    ("② 운동 시작 (자유 운동)", "홈의 큰 [운동 시작] → 루틴을 고르거나 ‘루틴 없이 시작’. 운동 중 화면은 아코디언(활성 1개 펼침)입니다.", [
        ("11-workout-start.png", "운동 시작", "<b>[내 루틴으로 시작]</b> 목록 / <b>[루틴 없이 시작]</b>. 최근 한 운동 칩은 기록이 쌓이면 표시."),
        ("12-workout-accordion.png", "운동 중 · 전체 세트", "상단 <b>⏱ 실시간</b>. 활성 카드에 <b>완료·현재·예정 세트가 모두</b> 보임. −/+ 스테퍼(숫자 직접 입력도). 아래 예정 세트 미리보기로 ‘몇 세트·무엇’을 한눈에."),
        ("13-workout-memo.png", "운동별 메모", "<b>[＋ 메모]</b>로 그 운동 메모(자동저장). 맨 아래 ‘오늘 전체 메모’는 세션 전체용으로 별도."),
        ("14-workout-drop.png", "드롭세트로 전환", "세트 박스 <b>[⋯ → 드롭세트로 만들기]</b>. 한 세트에서 무게 내리며 이어가기. 즉석 전환은 직접 입력(자동채움 없음)."),
        ("15-workout-rest.png", "휴식 타이머 + 완료 세트", "<b>[눌러서 완료 ✓]</b> → 큰 원형 휴식 타이머(<b>[+30초]/[건너뛰기]</b>). 완료 세트는 초록 ✓로 그 자리에서 무게·횟수 수정."),
        ("16-finish.png", "완료 화면", "<b>[운동 종료]</b> → <b>⏱ N분 · N세트 · N kg</b> 요약. <b>[홈으로]/[기록에서 보기]</b>."),
        ("24-workout-routine.png", "루틴으로 시작하면", "헤더에 <b>‘세트별 목표’</b>, 루틴에 드롭세트로 정한 세트는 자동으로 드롭 입력칸이 채워짐(목표·드롭 모두 반영)."),
    ]),
    ("③ 기록", "홈의 [기록] → 달력에서 운동한 날을 보고, 날짜를 누르면 그날 상세(시간·세트·메모·드롭).", [
        ("03-history-empty.png", "기록 (없음)", "달력. 운동한 날에 루틴 태그가 붙음."),
        ("17-history-cal.png", "기록 (있음) + 상세", "달력에 태그, 날짜 선택 시 아래 상세: <b>N세트·총 NkN·⏱ N분</b> + 운동별 세트칩 + 📝 메모 + 드롭 체인."),
        ("19-history-edit.png", "기록 수정", "상세 <b>[✎]</b> → 세트별 무게·횟수, 운동별 메모, 전체 메모 편집. <b>[🗑]</b>는 확인 후 삭제."),
    ]),
    ("④ 진행 중 운동(이어하기)", "운동을 끝내지 않고 나가도 진행 상태가 남습니다(아이폰 PWA 대비).", [
        ("22-home-active.png", "홈 · 진행 중 카드", "진행 중이면 홈 위에 <b>‘진행 중인 운동’</b> 카드(<b>[이어하기]</b>)가 뜸."),
        ("23-home-resume-modal.png", "2지선다 모달", "그 상태에서 <b>[운동 시작]</b>을 누르면: <b>[이어하기]</b> / <b>[진행 중 운동 삭제 후 새로 시작]</b>."),
    ]),
    ("⑤ 설정 · 기타", "홈의 [설정] 및 부가 화면들.", [
        ("04-settings.png", "설정", "개인설정 / 데이터 / 앱 섹션. 1RM·신체정보·기본 휴식·내보내기 등."),
        ("20-one-rm.png", "운동별 1RM", "5대 운동의 1RM 관리(무게 제안 근거)."),
        ("21-body.png", "신체정보", "키·몸무게 등(선택). 자동 무게 추천에 사용."),
        ("05-recommended.png", "추천 루틴", "유명 루틴을 그대로 가져와 무게만 맞추기."),
        ("25-guide-toc.png", "사용 설명서", "화면별 아코디언 목차(설정/안내에서 다시 보기)."),
    ]),
]

def data_uri(path):
    with open(path, "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode()

cards = []
for fi, (ftitle, fdesc, steps) in enumerate(FLOWS):
    items = []
    for si, (fn, title, cap) in enumerate(steps):
        p = os.path.join(SHOTS, fn)
        if not os.path.exists(p):
            continue
        arrow = '<div class="arrow">▶</div>' if si > 0 else ''
        items.append(f'''{arrow}<figure class="shot">
  <div class="phone"><img loading="lazy" src="{data_uri(p)}" alt="{html.escape(title)}"></div>
  <figcaption><div class="cap-t">{html.escape(title)}</div><div class="cap-d">{cap}</div></figcaption>
</figure>''')
    cards.append(f'''<section class="flow">
  <h2>{html.escape(ftitle)}</h2>
  <p class="flow-desc">{html.escape(fdesc)}</p>
  <div class="strip">{''.join(items)}</div>
</section>''')

doc = f'''<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GritSet 화면 지도 (전체 상황 캡처)</title>
<style>
:root{{--ink:#0f172a;--muted:#64748b;--slate-400:#94a3b8;--border:#e6eaf0;--bg:#f4f6f9;--accent:#2563eb;--accent-tint:#eff6ff}}
*{{box-sizing:border-box}}
body{{margin:0;background:#e9eef4;color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,system-ui,sans-serif;line-height:1.5;letter-spacing:-.01em}}
header.top{{padding:36px 40px 10px;max-width:1400px;margin:0 auto}}
header.top h1{{font-size:26px;font-weight:900;margin:0 0 6px}}
header.top p{{color:var(--muted);font-size:14px;margin:0;max-width:760px}}
.legend{{display:flex;gap:14px;flex-wrap:wrap;margin-top:14px;font-size:12.5px;color:var(--muted)}}
.legend b{{color:var(--accent)}}
main{{max-width:1400px;margin:0 auto;padding:10px 40px 60px}}
.flow{{background:#fff;border:1px solid var(--border);border-radius:20px;padding:22px 22px 26px;margin:22px 0;box-shadow:0 10px 26px -20px rgba(20,30,60,.4)}}
.flow h2{{font-size:19px;font-weight:800;margin:0 0 4px}}
.flow-desc{{color:var(--muted);font-size:13.5px;margin:0 0 18px}}
.strip{{display:flex;gap:10px;align-items:flex-start;overflow-x:auto;padding-bottom:8px}}
.shot{{margin:0;flex:0 0 248px;width:248px}}
.phone{{background:var(--bg);border:1px solid #cbd5e1;border-radius:22px;overflow:hidden;box-shadow:0 16px 34px -22px rgba(15,23,42,.5)}}
.phone img{{display:block;width:100%}}
figcaption{{margin-top:9px}}
.cap-t{{font-size:13.5px;font-weight:800}}
.cap-d{{font-size:12px;color:var(--muted);margin-top:3px}}
.cap-d b{{color:var(--ink);font-weight:700}}
.arrow{{flex:0 0 auto;align-self:center;color:var(--slate-400);font-size:16px;padding:0 1px;margin-top:-26px}}
footer{{text-align:center;color:var(--slate-400);font-size:12px;padding:0 0 40px}}
</style></head><body>
<header class="top">
  <h1>GritSet · 화면 지도 (모든 상황 캡처)</h1>
  <p>홈을 출발점으로, 어떤 버튼을 누르면 어떤 화면이 뜨는지 흐름별로 묶었습니다. 각 줄(strip)은 왼쪽 → 오른쪽 순서로 진행됩니다. 화면 캡처는 실제 앱(로컬 빌드)에서 찍은 것입니다.</p>
  <div class="legend">
    <span>흐름: <b>시작·홈</b> → ① 루틴 만들기 · ② 운동 시작 · ③ 기록 · ④ 진행중 이어하기 · ⑤ 설정·기타</span>
    <span>▶ = 다음 단계(버튼 누른 뒤)</span>
  </div>
</header>
<main>
{''.join(cards)}
</main>
<footer>GritSet 화면 지도 · 자동 생성 (scripts/build-screen-map.py)</footer>
</body></html>'''

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    f.write(doc)
print(f"wrote {OUT} ({os.path.getsize(OUT)//1024} KB)")

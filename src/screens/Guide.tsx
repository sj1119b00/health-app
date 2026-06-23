import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { markTourSeen } from '../lib/tour'
import { startDemo } from '../lib/demo'
import { getSettings, saveSettings } from '../repo'
import RecommendBodyLogToggles from '../components/RecommendBodyLogToggles'
import type { Settings } from '../types'

/** 첫 실행 때 한 번 자동으로 뜨고, 이후엔 설정 → 사용법 체험에서 다시 보는 안내. */
export const GUIDE_TOUR_ID = 'app-guide'

// 화면별 사용 설명서(하나의 설명서). 목차에서 원하는 항목만 펼쳐 보거나,
// "처음부터 모두 보기"로 전체를 차례로 읽을 수 있다.
type Item = { icon: string; title: string; body: string }
const GUIDE: { group: string; items: Item[] }[] = [
  {
    group: '시작',
    items: [
      { icon: '👋', title: 'FitMate는', body: '계정도 로그인도 없는 무료 운동 기록 앱이에요. 모든 기록은 이 폰에만 저장돼요. 아래는 화면별 사용 설명서예요 — 보고 싶은 것만 눌러 봐도 되고, 위 “닫기”로 바로 닫아도 돼요.' },
      { icon: '🏠', title: '홈 화면', body: '이번 주 운동 요약, 큰 “운동 시작” 버튼, 빠른 진입(루틴 만들기·추천 루틴), 내 루틴 목록이 모여 있어요. 진행 중인 운동이 있으면 맨 위에서 이어할 수 있어요.' },
    ],
  },
  {
    group: '운동하기',
    items: [
      { icon: '▶️', title: '운동 시작 · 진행', body: '루틴을 골라 시작하거나, 루틴 없이 그때그때 한 운동씩 담아 기록해요. 세트를 ✓로 체크하며 진행하고, 끝내면 자동으로 기록돼요.' },
      { icon: '⏱️', title: '휴식 타이머', body: '세트를 체크하면 휴식 타이머가 자동으로 시작돼요. +30초·건너뛰기가 있고, 끝나면 소리와 알림으로 알려줘요.' },
      { icon: '⏸️', title: '나가도 이어하기', body: '운동 중 앱을 닫거나 다른 화면으로 나가도 진행 상태가 저장돼요. 홈의 “진행 중인 운동” 카드로 이어서 하면 돼요.' },
      { icon: '🏋️', title: '알맞은 무게 제안', body: '기록이 쌓이면 다음 운동에 알맞은 무게를 먼저 제안해줘요. 그대로 갈지 원래 무게로 할지는 늘 사용자가 골라요.' },
    ],
  },
  {
    group: '루틴 관리',
    items: [
      { icon: '＋', title: '루틴 만들기', body: '운동을 검색해 담고 무게·횟수·세트를 정해요. 세트마다 다르게도 가능하고, 순서 변경·삭제도 돼요.' },
      { icon: '⭐', title: '추천 루틴', body: '루틴을 처음 만들 때, 유명 보디빌더의 대표 루틴을 그대로 가져와 무게만 내 수준에 맞추면 끝이에요.' },
      { icon: '📋', title: '루틴 관리 (설정)', body: '만들어 둔 루틴의 이름·운동·무게를 언제든 편집하거나 삭제해요. 설정 → 개인 설정에 있어요.' },
      { icon: '🤖', title: 'AI로 루틴 가져오기 (설정)', body: '쓰던 AI(챗봇)에게 나만의 루틴을 물어보고, 받은 내용을 붙여넣으면 그대로 내 루틴으로 추가돼요. 설정 → 데이터에 있어요.' },
    ],
  },
  {
    group: '기록 보기',
    items: [
      { icon: '📅', title: '기록 · 달력', body: '운동을 마칠 때마다 자동으로 기록돼요. 달력으로 지난 운동을 한눈에 보고, 잘못된 기록은 지울 수도 있어요.' },
    ],
  },
  {
    group: '내 설정 (개인 설정)',
    items: [
      { icon: '🎯', title: '훈련 목표', body: '근비대·근력·근지구력 중에서 골라요. 무게 제안을 이 목표에 맞춰 계산해요.' },
      { icon: '🏋️', title: '운동별 1RM', body: '대표 5대 운동의 1RM을 알면 입력하세요. 더 정확한 무게를 제안해줘요. 몰라도 기록으로 자동 추정해요.' },
      { icon: '👤', title: '신체정보', body: '키·몸무게 등을 넣으면(선택), 처음 해보는 운동의 시작 무게를 대략 잡아줘요.' },
      { icon: '⏱️', title: '기본 휴식 시간', body: '새로 담는 운동의 기본 휴식 초를 정해요.' },
    ],
  },
  {
    group: '데이터 · 관리',
    items: [
      { icon: '💾', title: '데이터 내보내기 · 불러오기', body: '내 정보·기록·루틴, 진행 중인 운동까지 통째로 내보내고, 새 폰에서 불러오면 그대로 옮겨져요. 복사하기/파일 둘 다 돼요. 설정 → 데이터에 있어요.' },
      { icon: '↻', title: '완전 새로고침', body: '업데이트가 바로 안 보이면 눌러서 최신 버전을 받아요. 운동 기록은 그대로 유지돼요.' },
      { icon: '📖', title: '이 안내 다시 보기', body: '이 사용 설명서는 설정 → 사용법 체험에서 언제든 다시 볼 수 있어요.' },
    ],
  },
]

const ALL_KEYS = GUIDE.flatMap((g) => g.items.map((i) => i.title))

export default function Guide() {
  const navigate = useNavigate()
  // 펼쳐진 항목들. 비어 있으면 목차만 보이고, 원하는 항목만 눌러 펼친다.
  const [open, setOpen] = useState<Set<string>>(new Set())
  const allOpen = open.size === ALL_KEYS.length

  // 첫 실행 초기 설정(무게 추천·체성분). 토글 즉시 저장.
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => { void getSettings().then(setSettings) }, [])
  function patchSettings(patch: Partial<Settings>) {
    setSettings((prev) => {
      const next = { ...(prev as Settings), ...patch }
      void saveSettings(next)
      return next
    })
  }

  function toggle(key: string) {
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  function toggleAll() {
    setOpen(allOpen ? new Set() : new Set(ALL_KEYS))
  }

  function finish() {
    markTourSeen(GUIDE_TOUR_ID)
    navigate('/')
  }

  async function tryDemo() {
    markTourSeen(GUIDE_TOUR_ID)
    const id = await startDemo()
    navigate(`/session/${id}`)
  }

  return (
    <div>
      {/* 필요 없으면 언제든 바로 닫을 수 있게 상단에 닫기 */}
      <div className="between" style={{ marginBottom: 6 }}>
        <h1 className="title-lg" style={{ fontSize: 22 }}>사용 설명서</h1>
        <button className="hchip muted-chip" onClick={finish}>✕ 닫기</button>
      </div>
      <p className="small-muted" style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
        보고 싶은 화면만 눌러서 보거나, 아래 버튼으로 처음부터 모두 펼쳐 읽어도 돼요.
      </p>

      {settings && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="title-lg" style={{ fontSize: 15, marginBottom: 8 }}>초기 설정</div>
          <div className="menu-group" style={{ marginBottom: 0 }}>
            <RecommendBodyLogToggles settings={settings} onPatch={patchSettings} />
          </div>
          <p className="small-muted" style={{ margin: '8px 2px 0', lineHeight: 1.6 }}>
            나중에 설정 → 개인 설정에서 언제든 바꿀 수 있어요.
          </p>
        </div>
      )}

      <button className="tint block" onClick={toggleAll} style={{ borderRadius: 11, marginBottom: 18 }}>
        {allOpen ? '모두 접기' : '처음부터 모두 보기'}
      </button>

      {GUIDE.map((sec) => (
        <div key={sec.group}>
          <h2 className="section-title">{sec.group}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 6 }}>
            {sec.items.map((f) => {
              const isOpen = open.has(f.title)
              return (
                <div key={f.title}>
                  <button className="menurow" onClick={() => toggle(f.title)} aria-expanded={isOpen}>
                    <span className="mr-label">{f.icon} {f.title}</span>
                    <span className="mr-chev">{isOpen ? '▴' : '▾'}</span>
                  </button>
                  {isOpen && (
                    <p className="small-muted" style={{ margin: '7px 6px 2px', lineHeight: 1.7 }}>{f.body}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}

      <div className="spacer" />
      <button className="block" onClick={() => void tryDemo()} style={{ borderRadius: 11 }}>
        🧪 1분 데모로 직접 해보기
      </button>
      <p className="small-muted" style={{ margin: '8px 2px 0', lineHeight: 1.6 }}>
        체험용 루틴으로 운동 기록 한 사이클을 직접 따라 해봐요. 끝나면 체험 기록은 깨끗이 정리돼요.
      </p>

      <div className="spacer" />
      <button className="dark block" onClick={finish} style={{ fontSize: 16, fontWeight: 800 }}>닫고 시작하기</button>
    </div>
  )
}

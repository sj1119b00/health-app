import { useEffect, useState, type CSSProperties } from 'react'
import { useNavigate, useParams, Navigate } from 'react-router-dom'
import type { Settings as SettingsT, TrainingGoal } from '../types'
import { DEFAULT_SETTINGS, TRAINING_GOAL_LABELS } from '../types'
import { getSettings, saveSettings, exportAllJson, importAllSafely, undoLastImport } from '../repo'
import { parseBackup, summarizeBackup } from '../logic/backup'
import { hasPreImportSnapshot } from '../lib/importSnapshot'
import { hardRefresh } from '../lib/refresh'
import Stepper from '../components/Stepper'
import RecommendBodyLogToggles from '../components/RecommendBodyLogToggles'
import { endDemo } from '../lib/demo'
import { markBackedUp, getLastBackupAt, backupAgeLabel } from '../lib/backupStatus'

// 목표별 보조 라벨(예: "72% · 10회") — 세그먼트 컨트롤의 작은 설명줄.
const GOAL_DETAIL: Record<TrainingGoal, string> = {
  hypertrophy: '72% · 10회',
  strength: '85% · 5회',
  endurance: '60% · 15회',
}

// 펼쳐지는 데이터 패널의 공통 박스
const panelBox: CSSProperties = {
  background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)',
  borderRadius: 14, padding: 14,
}

const SECTIONS = ['personal', 'data', 'app']

export default function Settings() {
  const navigate = useNavigate()
  const { section } = useParams()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })
  const [lastBackup, setLastBackup] = useState<string | null>(getLastBackupAt())
  const [backupJson, setBackupJson] = useState('')
  const [goalOpen, setGoalOpen] = useState(false)
  const [dataPanel, setDataPanel] = useState<'export' | 'import' | null>(null)
  const [canUndo, setCanUndo] = useState(hasPreImportSnapshot)

  useEffect(() => { void getSettings().then(setS) }, [])

  // 목표 세그먼트는 누르면 바로 저장한다.
  async function selectGoal(g: TrainingGoal) {
    const next = { ...s, goal: g }
    setS(next)
    await saveSettings(next)
  }

  // 토글류는 바뀐 필드만 받아 s에 병합·저장한다(다른 설정 덮어쓰기 방지).
  function patchSettings(patch: Partial<SettingsT>) {
    const next = { ...s, ...patch }
    setS(next)
    void saveSettings(next)
  }

  async function doExport() {
    const json = await exportAllJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `health-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    markBackedUp()
    setLastBackup(getLastBackupAt())
  }

  async function doCopyExport() {
    const json = await exportAllJson()
    try {
      await navigator.clipboard.writeText(json)
      markBackedUp()
      setLastBackup(getLastBackupAt())
      alert('기록을 복사했어요. 새 폰 앱의 "붙여넣기"에 넣으면 그대로 옮겨져요.')
    } catch {
      alert('복사를 못 했어요. 아래 "파일로 내보내기"를 써 주세요.')
    }
  }

  // 불러오기: 먼저 파싱·검증 → "무엇으로 교체되는지" 미리보기 확인 → 직전 상태 스냅샷 후 교체.
  async function runImport(json: string, onDone?: () => void) {
    let data
    try {
      data = parseBackup(json)
    } catch (err) {
      alert('불러올 수 없어요: ' + (err as Error).message)
      return
    }
    const sum = summarizeBackup(data)
    const last = sum.lastSessionDate ? new Date(sum.lastSessionDate).toLocaleDateString() : '없음'
    const msg = [
      '이 백업으로 교체할까요?', '',
      `· 루틴 ${sum.routines}개`,
      `· 기록 ${sum.sessions}개`,
      `· 운동 ${sum.exercises}개`,
      `· 마지막 기록: ${last}`, '',
      '지금 이 폰의 데이터는 교체돼요.',
      '(교체 후 "직전 상태로 되돌리기"로 복구할 수 있어요)',
    ].join('\n')
    if (!confirm(msg)) return
    try {
      await endDemo()
      await importAllSafely(data)
      setCanUndo(true)
      onDone?.()
      alert('불러오기 완료! 잘못됐으면 "직전 상태로 되돌리기"를 누르세요.')
    } catch (err) {
      alert('불러오기 실패: ' + (err as Error).message)
    }
  }

  async function undoImport() {
    if (!confirm('불러오기 직전 상태로 되돌릴까요? 방금 불러온 내용은 사라져요.')) return
    try {
      if (await undoLastImport()) {
        setCanUndo(false)
        alert('직전 상태로 되돌렸어요.')
      } else {
        alert('되돌릴 직전 상태가 없어요.')
      }
    } catch (err) {
      alert('되돌리기 실패: ' + (err as Error).message)
    }
  }

  // 메뉴 진입 행 (아이콘 + 라벨 + 우측 ›). sub가 있으면 보조 설명.
  const menuRow = (icon: string, label: string, sub: string | null, onClick: () => void) => (
    <button className="menurow" onClick={onClick}>
      <span>
        <span className="mr-label">{icon} {label}</span>
        {sub && <span className="mr-sub" style={{ display: 'block' }}>{sub}</span>}
      </span>
      <span className="mr-chev">›</span>
    </button>
  )

  // 세부 화면 상단(뒤로 + 제목)
  const detailHeader = (title: string) => (
    <div className="topbar">
      <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/settings')}>‹</button>
      <h1 className="title-lg" style={{ fontSize: 20 }}>{title}</h1>
    </div>
  )

  // 알 수 없는 섹션은 설정 첫 화면으로
  if (section && !SECTIONS.includes(section)) return <Navigate to="/settings" replace />

  // ── 설정 첫 화면: 세 섹션 메뉴 ──────────────────────────
  if (!section) {
    return (
      <div>
        <h1>설정</h1>
        <div className="menu-group">
          {menuRow('👤', '개인 설정', '루틴 · 목표 · 1RM · 신체정보 · 체성분', () => navigate('/settings/personal'))}
          {menuRow('💾', '데이터', '내보내기 · 불러오기 · 되돌리기', () => navigate('/settings/data'))}
          {menuRow('⚙️', '앱', '완전 새로고침 · 사용법 체험', () => navigate('/settings/app'))}
        </div>
        <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', marginTop: 18 }}>버전 {__BUILD__}</div>
      </div>
    )
  }

  return (
    <div>
      {/* ── 개인 설정 ───────────────────────────────────────── */}
      {section === 'personal' && (
        <>
          {detailHeader('개인 설정')}
          <div className="menu-group">
            {menuRow('📋', '루틴 관리', '내 루틴 이름·운동·무게 편집', () => navigate('/routines'))}
            {menuRow('🤖', 'AI로 루틴 가져오기', 'AI에게 받은 루틴 JSON 추가', () => navigate('/import'))}

            {/* 훈련 목표 (펼침) */}
            <button className="menurow" onClick={() => setGoalOpen((o) => !o)} aria-expanded={goalOpen}>
              <span className="mr-label">🎯 훈련 목표</span>
              <span className="mr-val">{TRAINING_GOAL_LABELS[s.goal].label} {goalOpen ? '▴' : '▾'}</span>
            </button>
            {goalOpen && (
              <div>
                <div className="seg">
                  {(Object.keys(TRAINING_GOAL_LABELS) as TrainingGoal[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`seg-item${s.goal === g ? ' on' : ''}`}
                      aria-pressed={s.goal === g}
                      onClick={() => void selectGoal(g)}
                      style={{ boxShadow: 'none' }}
                    >
                      <span className="t">{TRAINING_GOAL_LABELS[g].label}</span>
                      <span className="s">{GOAL_DETAIL[g]}</span>
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', margin: '8px 2px 0' }}>
                  무게 제안을 이 목표에 맞춰 계산해요.
                </div>
              </div>
            )}

            {menuRow('🏋️', '운동별 1RM', '5대 운동 · 더 정확한 무게 제안', () => navigate('/one-rm'))}
            {menuRow('👤', '신체정보', '선택 · 시작 무게 추정용', () => navigate('/body'))}
            {menuRow('📈', '체성분 기록', '몸무게·골격근량·체지방 추이', () => navigate('/body-log'))}

            <div className="menurow">
              <span className="mr-label">⏱️ 기본 휴식 시간</span>
              <Stepper
                value={s.defaultRestSeconds}
                onChange={(n) => { const next = { ...s, defaultRestSeconds: n }; setS(next); void saveSettings(next) }}
                step={5}
                unit="초"
                ariaLabel="기본 휴식 시간"
              />
            </div>

            <RecommendBodyLogToggles settings={s} onPatch={patchSettings} />
          </div>
        </>
      )}

      {/* ── 데이터 ──────────────────────────────────────────── */}
      {section === 'data' && (
        <>
          {detailHeader('데이터')}
          <p className="small-muted" style={{ margin: '0 2px 12px', lineHeight: 1.6 }}>
            기록은 이 폰에 저장돼요. 폰을 바꿀 땐 내보내서 새 폰에서 불러오면 그대로 옮겨져요.
          </p>
          <div className="menu-group">
            {/* 데이터 내보내기 (펼침) */}
            <button className="menurow" onClick={() => setDataPanel((p) => (p === 'export' ? null : 'export'))} aria-expanded={dataPanel === 'export'}>
              <span className="mr-label">⬆️ 데이터 내보내기</span>
              <span className="mr-chev">{dataPanel === 'export' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'export' && (
              <div style={panelBox}>
                <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 13px' }}>
                  내 정보·기록·루틴, 진행 중인 운동까지 통째로 내보내요.
                </p>
                <div style={{ display: 'flex', gap: 8, marginBottom: 9 }}>
                  <button
                    onClick={() => void doCopyExport()}
                    style={{ flex: 1, textAlign: 'center', background: 'var(--ink)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: '#fff', border: '1px solid var(--ink)', minHeight: 0 }}
                  >복사하기</button>
                  <button
                    onClick={() => void doExport()}
                    style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: 'var(--accent)', minHeight: 0, boxShadow: 'none' }}
                  >파일 내보내기</button>
                </div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-600)', textAlign: 'center' }}>
                  마지막 백업: {backupAgeLabel(lastBackup)}
                </div>
              </div>
            )}

            {/* 데이터 불러오기 (펼침) */}
            <button className="menurow" onClick={() => setDataPanel((p) => (p === 'import' ? null : 'import'))} aria-expanded={dataPanel === 'import'}>
              <span className="mr-label">⬇️ 데이터 불러오기</span>
              <span className="mr-chev">{dataPanel === 'import' ? '▴' : '▾'}</span>
            </button>
            {dataPanel === 'import' && (
              <div style={panelBox}>
                <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 11px' }}>
                  불러오면 지금 데이터가 백업 내용으로 교체돼요. 교체 전에 무엇으로 바뀌는지 확인하고, 교체 후엔 "되돌리기"로 복구할 수 있어요.
                </p>
                <textarea placeholder="백업 JSON 붙여넣기" value={backupJson}
                  onChange={(e) => setBackupJson(e.target.value)}
                  style={{ width: '100%', minHeight: 90, marginBottom: 8, fontSize: 14, padding: 10, borderRadius: 12, border: '1px solid var(--accent-tint-border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }} />
                <button className="block" onClick={() => { const j = backupJson.trim(); if (!j) { alert('백업 JSON을 붙여넣으세요'); return } void runImport(j, () => setBackupJson('')) }} style={{ background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-600)' }}>붙여넣기로 가져오기</button>
                <div className="spacer" />
                <label className="block" style={{ display: 'block' }}>
                  <span className="small-muted">또는 파일로 불러오기</span>
                  <input type="file" accept="application/json" style={{ marginTop: 6 }}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((t) => runImport(t)) }} />
                </label>
                {canUndo && (
                  <button className="block" onClick={() => void undoImport()}
                    style={{ marginTop: 10, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)' }}>
                    ↩ 직전 상태로 되돌리기
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── 앱 ─────────────────────────────────────────────── */}
      {section === 'app' && (
        <>
          {detailHeader('앱')}
          <p className="small-muted" style={{ margin: '0 2px 12px', lineHeight: 1.6 }}>업데이트가 바로 안 보이면 눌러서 최신 버전을 받아오세요. (운동 기록은 유지돼요)</p>
          <div className="menu-group">
            <button className="menurow" onClick={() => void hardRefresh()}><span className="mr-label">↻ 완전 새로고침</span></button>
            <button className="menurow" onClick={() => navigate('/guide')}>
              <span className="mr-label">🧪 사용법 체험</span>
              <span className="mr-chev">›</span>
            </button>
          </div>
          <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', marginTop: 18 }}>버전 {__BUILD__}</div>
        </>
      )}
    </div>
  )
}

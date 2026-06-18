import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Settings as SettingsT, TrainingGoal, Sex } from '../types'
import { DEFAULT_SETTINGS, TRAINING_GOAL_LABELS } from '../types'
import { getSettings, saveSettings, exportAllJson, importJson, importRoutinesJson } from '../repo'
import { ROUTINE_IMPORT_PROMPT } from '../logic/routineImport'
import { hardRefresh } from '../lib/refresh'
import NumberField from '../components/NumberField'
import Stepper from '../components/Stepper'
import { resetAllTours } from '../lib/tour'
import { startDemo, endDemo } from '../lib/demo'
import { markBackedUp, getLastBackupAt, backupAgeLabel } from '../lib/backupStatus'

// 목표별 보조 라벨(예: "72% · 10회") — 디자인 세그먼트 컨트롤의 작은 설명줄.
const GOAL_DETAIL: Record<TrainingGoal, string> = {
  hypertrophy: '72% · 10회',
  strength: '85% · 5회',
  endurance: '60% · 15회',
}

export default function Settings() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })
  const [routineJson, setRoutineJson] = useState('')
  const [lastBackup, setLastBackup] = useState<string | null>(getLastBackupAt())
  const [backupJson, setBackupJson] = useState('')

  useEffect(() => { void getSettings().then(setS) }, [])

  async function save() {
    await saveSettings(s)
    alert('저장됐어요')
  }

  // 목표 세그먼트는 누르면 바로 저장한다(별도 저장 버튼 없이도 반영되도록).
  async function selectGoal(g: TrainingGoal) {
    const next = { ...s, goal: g }
    setS(next)
    await saveSettings(next)
  }

  async function runDemo() {
    const id = await startDemo()
    navigate(`/session/${id}`)
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(ROUTINE_IMPORT_PROMPT)
      alert('프롬프트를 복사했어요. 쓰던 AI(챗봇)에 붙여넣고 원하는 루틴을 말한 뒤, 받은 JSON을 아래 칸에 붙여넣으세요.')
    } catch {
      alert('복사에 실패했어요. 아래 "프롬프트 보기"를 펼쳐 직접 복사하세요.')
    }
  }

  async function importRoutines(text: string) {
    const json = text.trim()
    if (!json) { alert('JSON을 붙여넣거나 파일을 선택하세요'); return }
    try {
      const n = await importRoutinesJson(json)
      setRoutineJson('')
      alert(`루틴 ${n}개를 가져왔어요.`)
    } catch (err) {
      alert('가져오기 실패: ' + (err as Error).message)
    }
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

  async function doImportBackup(file: File) {
    if (!confirm('현재 데이터를 모두 지우고 백업으로 교체합니다. 계속할까요?')) return
    try {
      // 진행 중이던 체험을 먼저 정리: 복원된 루틴이 체험 루틴 id와 겹치면 잘못 삭제될 수 있다
      await endDemo()
      await importJson(await file.text())
      alert('불러오기 완료')
    } catch (err) {
      alert('불러오기 실패: ' + (err as Error).message)
    }
  }

  async function doImportPaste() {
    const json = backupJson.trim()
    if (!json) { alert('백업 JSON을 붙여넣으세요'); return }
    if (!confirm('현재 데이터를 모두 지우고 백업으로 교체합니다. 계속할까요?')) return
    try {
      await endDemo() // 진행 중 체험 정리(잘못 삭제 방지)
      await importJson(json)
      setBackupJson('')
      alert('불러오기 완료')
    } catch (err) {
      alert('불러오기 실패: ' + (err as Error).message)
    }
  }

  // 디자인의 흰색 진입 행(라운드 카드 + 우측 › 셰브론).
  const navRow = (label: string, sub: string | null, onClick: () => void) => (
    <button
      onClick={onClick}
      style={{
        width: '100%', background: '#fff', border: '1px solid var(--border)', borderRadius: 13,
        padding: '15px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        textAlign: 'left', minHeight: 0, boxShadow: 'none',
      }}
    >
      <span>
        <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>{label}</span>
        {sub && <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: 'var(--slate-600)', marginTop: 2 }}>{sub}</span>}
      </span>
      <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--faint)' }}>›</span>
    </button>
  )

  return (
    <div className="app">
      <div className="topbar">
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/')}>‹</button>
        <h1 className="title-lg">설정</h1>
      </div>

      {/* ── 훈련 목표 ──────────────────────────────────────── */}
      <h2 className="section-title">훈련 목표</h2>
      <div className="seg" style={{ marginBottom: 8 }}>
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
      <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', margin: '0 2px 22px' }}>
        무게 제안을 이 목표에 맞춰 계산해요.
      </div>

      {/* ── 진입 행 + 기본 휴식 시간 ─────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 22 }}>
        {navRow('운동별 1RM 입력', '더 정확한 무게 제안', () => navigate('/one-rm'))}
        {navRow('루틴 관리', null, () => navigate('/routines'))}
        {navRow('추천 루틴 가져오기', null, () => navigate('/recommended'))}
        <div style={{
          background: '#fff', border: '1px solid var(--border)', borderRadius: 13, padding: '11px 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>기본 휴식 시간</span>
          <Stepper
            value={s.defaultRestSeconds}
            onChange={(n) => { const next = { ...s, defaultRestSeconds: n }; setS(next); void saveSettings(next) }}
            step={5}
            unit="초"
            ariaLabel="기본 휴식 시간"
          />
        </div>
      </div>

      {/* ── 데이터 옮기기 · 백업 ─────────────────────────────── */}
      <h2 className="section-title">데이터 옮기기 · 백업</h2>
      <div style={{
        background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)',
        borderRadius: 15, padding: 16, marginBottom: 22,
      }}>
        <p style={{ font: '400 12px/1.5 inherit', color: 'var(--slate-600)', margin: '0 0 13px' }}>
          기록은 이 폰에 저장돼요. 폰을 바꿀 땐 내보내서 새 폰에서 가져오면 그대로 옮겨져요.
        </p>
        <div style={{ display: 'flex', gap: 8, marginBottom: 9 }}>
          <button
            onClick={() => void doCopyExport()}
            style={{ flex: 1, textAlign: 'center', background: 'var(--accent)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: '#fff', border: '1px solid var(--accent)', minHeight: 0 }}
          >복사하기</button>
          <button
            onClick={() => void doExport()}
            style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid var(--accent-tint-border)', borderRadius: 11, padding: 12, fontSize: 13, fontWeight: 700, color: 'var(--accent)', minHeight: 0, boxShadow: 'none' }}
          >파일 내보내기</button>
        </div>
        <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--slate-600)', textAlign: 'center' }}>
          마지막 백업: {backupAgeLabel(lastBackup)}
        </div>

        {/* 새 폰에서 백업을 직접 붙여넣어 전체 교체(붙여넣기 가져오기) */}
        <div className="spacer" />
        <textarea placeholder="② 새 폰에서: 백업 JSON 붙여넣기" value={backupJson}
          onChange={(e) => setBackupJson(e.target.value)}
          style={{ width: '100%', minHeight: 90, marginBottom: 8, fontSize: 14, padding: 10, borderRadius: 12, border: '1px solid var(--accent-tint-border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }} />
        <button className="block" onClick={() => void doImportPaste()} style={{ background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--slate-600)' }}>붙여넣기로 가져오기</button>
        <div className="spacer" />
        <label className="block" style={{ display: 'block' }}>
          <span className="small-muted">가져오기 (전체 교체) — 파일</span>
          <input type="file" accept="application/json" style={{ marginTop: 6 }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImportBackup(f) }} />
        </label>
      </div>

      {/* ── 신체정보 (선택) ─────────────────────────────────── */}
      <h2 className="section-title">내 신체정보 (선택)</h2>
      <div className="card">
        <p className="small-muted" style={{ marginTop: 0 }}>
          성별·키·몸무게·골격근량은 없어도 돼요. 적어두면 처음 해보는 운동의 시작 무게를 대략 잡아줄 뿐이에요. 기록이 쌓이면 기록을 우선으로 계산해요.
        </p>
        <label className="field">성별
          <select value={s.sex ?? ''} onChange={(e) => setS({ ...s, sex: (e.target.value || undefined) as Sex | undefined })}>
            <option value="">선택 안 함</option>
            <option value="male">남</option>
            <option value="female">여</option>
          </select>
        </label>
        <div className="spacer" />
        <div className="row">
          <label className="field">키(cm)
            <NumberField value={s.heightCm ?? 0} onChange={(n) => setS({ ...s, heightCm: n || undefined })} />
          </label>
          <label className="field">몸무게(kg)
            <NumberField decimal value={s.bodyWeightKg ?? 0} onChange={(n) => setS({ ...s, bodyWeightKg: n || undefined })} />
          </label>
        </div>
        <div className="spacer" />
        <label className="field">골격근량(kg)
          <NumberField decimal value={s.skeletalMuscleKg ?? 0} onChange={(n) => setS({ ...s, skeletalMuscleKg: n || undefined })} />
        </label>
        <div className="spacer" />
        <label className="field">나이(세)
          <NumberField value={s.ageYears ?? 0} onChange={(n) => setS({ ...s, ageYears: n || undefined })} />
        </label>
        <div className="spacer" />
        <button className="primary block" onClick={() => void save()}>저장</button>
      </div>

      {/* ── 루틴 가져오기 (AI) ──────────────────────────────── */}
      <h2 className="section-title">루틴 가져오기 (AI)</h2>
      <div className="card">
        <p className="small-muted" style={{ marginTop: 0 }}>
          ① 프롬프트를 복사해 쓰던 AI에 붙여넣고 원하는 루틴을 말하세요. ② AI가 준 JSON을 아래에 붙여넣거나 파일로 올리면 루틴이 자동 추가돼요.
        </p>
        <button className="block" onClick={() => void copyPrompt()}>① AI 프롬프트 복사</button>
        <details style={{ marginTop: 8 }}>
          <summary className="small-muted">프롬프트 보기</summary>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '.75rem', background: 'var(--surface-50)', padding: 10, borderRadius: 10, border: '1px solid var(--border)' }}>{ROUTINE_IMPORT_PROMPT}</pre>
        </details>
        <div className="spacer" />
        <textarea placeholder="② 여기에 AI가 준 JSON 붙여넣기 (```코드블록 그대로 붙여넣어도 돼요)" value={routineJson}
          onChange={(e) => setRoutineJson(e.target.value)}
          style={{ width: '100%', minHeight: 120, fontSize: 14, padding: 10, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box' }} />
        <div className="spacer" />
        <button className="primary block" onClick={() => void importRoutines(routineJson)}>JSON으로 루틴 추가</button>
        <div className="spacer" />
        <label className="block" style={{ display: 'block' }}>
          <span className="small-muted">또는 JSON 파일 선택</span>
          <input type="file" accept="application/json" style={{ marginTop: 6 }}
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) await importRoutines(await f.text()) }} />
        </label>
      </div>

      {/* ── 앱 (새로고침 · 안내 · 데모) ─────────────────────── */}
      <h2 className="section-title">앱</h2>
      <p className="small-muted" style={{ margin: '0 2px 9px' }}>업데이트가 바로 안 보이면 눌러서 최신 버전을 받아오세요. (운동 기록은 유지돼요)</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <button
          onClick={() => void hardRefresh()}
          style={{ width: '100%', background: '#fff', border: '1px solid var(--border)', borderRadius: 13, padding: '13px 16px', fontSize: 13, fontWeight: 700, color: 'var(--ink)', textAlign: 'left', minHeight: 0, boxShadow: 'none' }}
        >↻ 완전 새로고침</button>
        <button
          onClick={() => { resetAllTours(); alert('처음 사용 안내를 다시 켰어요. 홈과 운동 화면에 안내가 다시 나타나요.') }}
          style={{ width: '100%', background: '#fff', border: '1px solid var(--border)', borderRadius: 13, padding: '13px 16px', fontSize: 13, fontWeight: 700, color: 'var(--ink)', textAlign: 'left', minHeight: 0, boxShadow: 'none' }}
        >처음 사용 안내 다시 보기</button>
        <button
          onClick={() => void runDemo()}
          style={{ width: '100%', background: '#fff', border: '1px solid var(--border)', borderRadius: 13, padding: '13px 16px', fontSize: 13, fontWeight: 700, color: 'var(--ink)', textAlign: 'left', minHeight: 0, boxShadow: 'none' }}
        >사용법 체험 (1분 데모)</button>
      </div>

      <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 500, color: 'var(--slate-400)', marginTop: 18 }}>버전 {__BUILD__}</div>
    </div>
  )
}

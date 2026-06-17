import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Settings as SettingsT, TrainingGoal, Sex } from '../types'
import { DEFAULT_SETTINGS, TRAINING_GOAL_LABELS } from '../types'
import { getSettings, saveSettings, exportAllJson, importJson, importRoutinesJson } from '../repo'
import { ROUTINE_IMPORT_PROMPT } from '../logic/routineImport'
import { hardRefresh } from '../lib/refresh'
import NumberField from '../components/NumberField'
import { resetAllTours } from '../lib/tour'
import { startDemo, endDemo } from '../lib/demo'
import { markBackedUp, getLastBackupAt, backupAgeLabel } from '../lib/backupStatus'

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

  return (
    <div>
      <div className="topbar">
        <h1>설정</h1>
        <Link to="/"><button className="ghost">홈</button></Link>
      </div>

      <h2 className="section-title">내 정보·목표</h2>

      <div className="card">
        <h2>훈련 목표</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>무게 제안을 이 목표에 맞춰 계산해요. 잘 모르면 근비대로 두세요.</p>
        {(Object.keys(TRAINING_GOAL_LABELS) as TrainingGoal[]).map((g) => (
          <label key={g} className="row" style={{ alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <input type="radio" name="settings-goal" checked={s.goal === g} onChange={() => setS({ ...s, goal: g })} />
            <span><b>{TRAINING_GOAL_LABELS[g].label}</b> <span className="small-muted">— {TRAINING_GOAL_LABELS[g].hint}</span></span>
          </label>
        ))}
        <div className="spacer" />
        <button className="primary block" onClick={() => void save()}>저장</button>
      </div>

      <div className="card">
        <h2>내 신체정보 (선택)</h2>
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

      <div className="card">
        <h2>1RM 관리 (선택)</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>
          1RM은 한 번에 들 수 있는 최대 무게예요. 몰라도 돼요 — 기록으로 자동 추정하니, 아는 운동만 적어두면 더 정확해져요.
        </p>
        <button className="block" onClick={() => navigate('/one-rm')}>🏋️ 운동별 1RM 입력 열기</button>
      </div>

      <h2 className="section-title">루틴</h2>

      <div className="card">
        <h2>루틴 관리</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>루틴 이름 변경, 운동·무게 수정, 삭제는 여기서 해요.</p>
        <button className="block" onClick={() => navigate('/routines')}>📋 루틴 관리 열기</button>
      </div>

      <div className="card">
        <h2>루틴 가져오기 (AI)</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>
          ① 프롬프트를 복사해 쓰던 AI에 붙여넣고 원하는 루틴을 말하세요. ② AI가 준 JSON을 아래에 붙여넣거나 파일로 올리면 루틴이 자동 추가돼요.
        </p>
        <button className="block" onClick={() => void copyPrompt()}>① AI 프롬프트 복사</button>
        <details style={{ marginTop: 8 }}>
          <summary className="small-muted">프롬프트 보기</summary>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '.75rem', background: '#f8fafc', padding: 10, borderRadius: 10, border: '1px solid var(--border)' }}>{ROUTINE_IMPORT_PROMPT}</pre>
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

      <h2 className="section-title">운동</h2>

      <div className="card">
        <h2>기본 휴식 시간</h2>
        <label className="field">초
          <NumberField value={s.defaultRestSeconds} onChange={(n) => setS({ ...s, defaultRestSeconds: n })} />
        </label>
        <div className="spacer" />
        <button className="primary block" onClick={() => void save()}>저장</button>
      </div>

      <h2 className="section-title">앱·데이터</h2>

      <div className="card">
        <h2>앱</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>업데이트가 바로 안 보이면 눌러서 최신 버전을 받아오세요. (운동 기록은 유지돼요)</p>
        <button className="primary block" onClick={() => void hardRefresh()}>↻ 완전 새로고침 (최신 버전)</button>
        <div className="spacer" />
        <button className="block" onClick={() => { resetAllTours(); alert('처음 사용 안내를 다시 켰어요. 홈과 운동 화면에 안내가 다시 나타나요.') }}>
          📖 처음 사용 안내 다시 보기
        </button>
        <div className="spacer" />
        <button className="block" onClick={() => void runDemo()}>
          🧪 사용법 체험 (1분 데모)
        </button>
        <div className="small-muted" style={{ marginTop: 10, textAlign: 'center' }}>버전 {__BUILD__}</div>
      </div>

      <div className="card">
        <h2>데이터 옮기기 · 백업</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>
          기록은 이 폰에 저장돼요. 폰을 바꿀 땐 내보내서 새 폰에서 가져오면 그대로 옮겨져요.
        </p>
        <button className="primary block" onClick={() => void doCopyExport()}>복사하기</button>
        <div className="spacer" />
        <button className="block" onClick={() => void doExport()}>파일로 내보내기 (JSON)</button>
        <p className="small-muted" style={{ marginTop: 8 }}>마지막 백업: {backupAgeLabel(lastBackup)}</p>
        <div className="spacer" />
        <textarea placeholder="② 새 폰에서: 백업 JSON 붙여넣기" value={backupJson}
          onChange={(e) => setBackupJson(e.target.value)}
          style={{ width: '100%', minHeight: 90, marginBottom: 8 }} />
        <button className="block" onClick={() => void doImportPaste()}>붙여넣기로 가져오기</button>
        <div className="spacer" />
        <label className="block" style={{ display: 'block' }}>
          <span className="small-muted">가져오기 (전체 교체) — 파일</span>
          <input type="file" accept="application/json" style={{ marginTop: 6 }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImportBackup(f) }} />
        </label>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Settings as SettingsT } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import { getSettings, saveSettings, exportAllJson, importJson, importRoutinesJson } from '../repo'
import { ROUTINE_IMPORT_PROMPT } from '../logic/routineImport'
import { hardRefresh } from '../lib/refresh'
import NumberField from '../components/NumberField'
import { resetAllTours } from '../lib/tour'
import { startDemo, endDemo } from '../lib/demo'

export default function Settings() {
  const navigate = useNavigate()
  const [s, setS] = useState<SettingsT>({ ...DEFAULT_SETTINGS })
  const [routineJson, setRoutineJson] = useState('')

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

  return (
    <div>
      <div className="topbar">
        <h1>설정</h1>
        <Link to="/"><button className="ghost">홈</button></Link>
      </div>

      <div className="card">
        <h2>루틴 관리</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>루틴 이름 변경, 운동·무게 수정, 삭제는 여기서 해요.</p>
        <button className="block" onClick={() => navigate('/routines')}>📋 루틴 관리 열기</button>
      </div>

      <div className="card">
        <h2>기본 휴식 시간</h2>
        <label className="field">초
          <NumberField value={s.defaultRestSeconds} onChange={(n) => setS({ ...s, defaultRestSeconds: n })} />
        </label>
        <div className="spacer" />
        <button className="primary block" onClick={() => void save()}>저장</button>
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
        <h2>전체 백업</h2>
        <p className="small-muted" style={{ marginTop: 0 }}>모든 데이터는 이 기기에만 저장돼요. 기기 변경/백업 시 파일로 내보내세요.</p>
        <button className="block" onClick={() => void doExport()}>내보내기 (JSON 파일)</button>
        <div className="spacer" />
        <label className="block" style={{ display: 'block' }}>
          <span className="small-muted">불러오기 (전체 교체)</span>
          <input type="file" accept="application/json" style={{ marginTop: 6 }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImportBackup(f) }} />
        </label>
      </div>
    </div>
  )
}

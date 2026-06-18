import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { importRoutinesJson } from '../repo'
import { ROUTINE_IMPORT_PROMPT } from '../logic/routineImport'

// AI로 루틴 가져오기: 프롬프트 복사 → 챗봇 → JSON 붙여넣기/파일. 설정 → 메뉴 행에서 들어온다.
export default function ImportRoutine() {
  const navigate = useNavigate()
  const [routineJson, setRoutineJson] = useState('')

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
      navigate('/routines')
    } catch (err) {
      alert('가져오기 실패: ' + (err as Error).message)
    }
  }

  return (
    <div>
      <div className="topbar">
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/settings')}>‹</button>
        <h1 className="title-lg">AI로 루틴 가져오기</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 16px', lineHeight: 1.6 }}>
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
  )
}

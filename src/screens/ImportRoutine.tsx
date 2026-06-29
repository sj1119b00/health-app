import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { importRoutinesJson } from '../repo'
import { ROUTINE_IMPORT_PROMPT } from '../logic/routineImport'

type Msg = { kind: 'ok' | 'err'; text: string; recover?: boolean }

// AI로 루틴 가져오기: 프롬프트 복사 → 챗봇 → JSON 붙여넣기/파일. 설정 → 메뉴 행에서 들어온다.
export default function ImportRoutine() {
  const navigate = useNavigate()
  const [routineJson, setRoutineJson] = useState('')
  const [msg, setMsg] = useState<Msg | null>(null)

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(ROUTINE_IMPORT_PROMPT)
      setMsg({ kind: 'ok', text: '프롬프트를 복사했어요. 쓰던 AI에 붙여넣고 원하는 루틴을 말한 뒤, 받은 JSON을 아래 칸에 붙여넣으세요.' })
    } catch {
      setMsg({ kind: 'err', text: '복사에 실패했어요. 아래 "프롬프트 보기"를 펼쳐 직접 복사하세요.' })
    }
  }

  async function importRoutines(text: string) {
    const json = text.trim()
    if (!json) { setMsg({ kind: 'err', text: 'JSON을 붙여넣거나 파일을 선택하세요.' }); return }
    try {
      const n = await importRoutinesJson(json)
      setRoutineJson('')
      setMsg({ kind: 'ok', text: `루틴 ${n}개를 가져왔어요.` })
      navigate('/routines')
    } catch (err) {
      // 실패 시 "다음에 뭘 하면 되는지" 복구 안내까지 보여준다(JSON을 모르는 사용자 배려).
      setMsg({ kind: 'err', text: (err as Error).message, recover: true })
    }
  }

  return (
    <div>
      <div className="topbar">
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/routines')}>‹</button>
        <h1 className="title-lg">다른 앱 루틴 가져오기</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
        다른 운동앱 루틴을 <b>사진으로 찍어</b> AI(챗GPT·Claude·Gemini)에게 주면, AI가 정리해 줘요.
        그 결과를 아래에 붙여넣으면 루틴이 자동으로 만들어져요.
      </p>
      <button className="block" style={{ marginBottom: 14, background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', color: 'var(--accent-press)', fontWeight: 700 }}
        onClick={() => navigate('/import/guide')}>📖 처음이라면? 사진으로 가져오는 법 보기</button>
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

      {msg && (
        <div role="status" style={{
          marginTop: 14, padding: 13, borderRadius: 12, fontSize: 13, fontWeight: 600, lineHeight: 1.6,
          background: msg.kind === 'ok' ? 'var(--accent-tint)' : '#fef2f2',
          border: `1px solid ${msg.kind === 'ok' ? 'var(--accent-tint-border)' : '#fecaca'}`,
          color: msg.kind === 'ok' ? 'var(--accent)' : '#b91c1c',
        }}>
          <div>{msg.kind === 'ok' ? '✓ ' : '⚠ '}{msg.text}</div>
          {msg.recover && (
            <div style={{ marginTop: 8, color: 'var(--slate-600)', fontWeight: 500 }}>
              <div>AI가 준 게 JSON 형식이 아닐 수 있어요. AI에게 <b>"설명 빼고 순수 JSON만 줘"</b>라고 다시 요청한 뒤 그 결과만 붙여넣어 보세요.</div>
              <button className="block" style={{ marginTop: 9, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)' }}
                onClick={() => void copyPrompt()}>프롬프트 다시 복사</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

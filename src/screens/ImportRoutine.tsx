import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { importRoutinesJson } from '../repo'
import { ROUTINE_IMPORT_PROMPT, ROUTINE_IMPORT_PROMPT_EN } from '../logic/routineImport'
import { t, tn, getLang } from '../i18n'

type Msg = { kind: 'ok' | 'err'; text: string; recover?: boolean }

// AI로 루틴 가져오기: 프롬프트 복사 → 챗봇 → JSON 붙여넣기/파일. 루틴 탭에서 들어온다.
export default function ImportRoutine() {
  const navigate = useNavigate()
  const [routineJson, setRoutineJson] = useState('')
  const [msg, setMsg] = useState<Msg | null>(null)
  const prompt = getLang() === 'en' ? ROUTINE_IMPORT_PROMPT_EN : ROUTINE_IMPORT_PROMPT

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt)
      setMsg({ kind: 'ok', text: t('import.copyOkMsg') })
    } catch {
      setMsg({ kind: 'err', text: t('import.copyFailMsg') })
    }
  }

  async function importRoutines(text: string) {
    const json = text.trim()
    if (!json) { setMsg({ kind: 'err', text: t('import.needJsonMsg') }); return }
    try {
      const n = await importRoutinesJson(json)
      setRoutineJson('')
      setMsg({ kind: 'ok', text: tn('import.importedMsg', n) })
      navigate('/routines')
    } catch (err) {
      // 실패 시 "다음에 뭘 하면 되는지" 복구 안내까지 보여준다(JSON을 모르는 사용자 배려).
      setMsg({ kind: 'err', text: (err as Error).message, recover: true })
    }
  }

  return (
    <div>
      <div className="topbar">
        <button className="backbtn" aria-label={t('common.back')} onClick={() => navigate('/routines')}>‹</button>
        <h1 className="title-lg">{t('import.pageTitle')}</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
        {t('import.intro.pre')}<b>{t('import.intro.bold')}</b>{t('import.intro.post')}
      </p>
      <button className="block" style={{ marginBottom: 14, background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', color: 'var(--accent-press)', fontWeight: 700 }}
        onClick={() => navigate('/import/guide')}>{t('import.guideCta')}</button>
      <button className="block" onClick={() => void copyPrompt()}>{t('import.copyPromptCta')}</button>
      <details style={{ marginTop: 8 }}>
        <summary className="small-muted">{t('import.showPromptSummary')}</summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '.75rem', background: 'var(--surface-50)', padding: 10, borderRadius: 10, border: '1px solid var(--border)' }}>{prompt}</pre>
      </details>
      <div className="spacer" />
      <textarea placeholder={t('import.jsonPlaceholder')} value={routineJson}
        onChange={(e) => setRoutineJson(e.target.value)}
        style={{ width: '100%', minHeight: 120, fontSize: 14, padding: 10, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box' }} />
      <div className="spacer" />
      <button className="primary block" onClick={() => void importRoutines(routineJson)}>{t('import.addCta')}</button>
      <div className="spacer" />
      <label className="block" style={{ display: 'block' }}>
        <span className="small-muted">{t('import.orFileLabel')}</span>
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
              <div>{t('import.recoverPre')}<b>{t('import.recoverBold')}</b>{t('import.recoverPost')}</div>
              <button className="block" style={{ marginTop: 9, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)' }}
                onClick={() => void copyPrompt()}>{t('import.recopyCta')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

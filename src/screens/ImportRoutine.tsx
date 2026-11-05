import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { importRoutinesJson } from '../repo'
import { ROUTINE_IMPORT_PROMPT, ROUTINE_IMPORT_PROMPT_EN } from '../logic/routineImport'
import { t, tn, getLang } from '../i18n'
import { PageTop } from '../routineChange/rdoParts'
import '../styles/rd-routines.css'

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
      <PageTop title={t('import.pageTitle')} backLabel={t('common.back')} onBack={() => navigate('/routines')} />
      <p className="m-rise" style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--slate-600)', lineHeight: 1.6 }}>
        {t('import.intro.pre')}<b>{t('import.intro.bold')}</b>{t('import.intro.post')}
      </p>
      <button className="block m-rise m-press" style={{ marginBottom: 12, background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', color: 'var(--accent-press)', fontWeight: 700, boxShadow: 'none', ['--d' as string]: '60ms' }}
        onClick={() => navigate('/import/guide')}>{t('import.guideCta')}</button>
      <div className="rdo-card m-rise" style={{ ['--d' as string]: '120ms' }}>
      <button className="rdo-btn line nw m-press" style={{ width: '100%' }} onClick={() => void copyPrompt()}>{t('import.copyPromptCta')}</button>
      <details style={{ marginTop: 8 }}>
        <summary className="small-muted">{t('import.showPromptSummary')}</summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '.75rem', background: 'var(--surface-50)', padding: 10, borderRadius: 10, border: '1px solid var(--border)' }}>{prompt}</pre>
      </details>
      <div className="spacer" />
      <textarea placeholder={t('import.jsonPlaceholder')} value={routineJson}
        onChange={(e) => setRoutineJson(e.target.value)}
        style={{ width: '100%', minHeight: 120, fontSize: 14, padding: 12, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box' }} />
      <div className="spacer" />
      <button className="rdo-btn blue lg nw m-press" style={{ width: '100%' }} onClick={() => void importRoutines(routineJson)}>{t('import.addCta')}</button>
      </div>
      <label className="block m-rise" style={{ display: 'block', marginTop: 14, ['--d' as string]: '180ms' }}>
        <span className="small-muted">{t('import.orFileLabel')}</span>
        <input type="file" accept="application/json" style={{ marginTop: 6 }}
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) await importRoutines(await f.text()) }} />
      </label>

      {msg && (
        <div role="status" className={`rdo-msg m-in-up ${msg.kind}`}>
          <div>{msg.kind === 'ok' ? '✓ ' : '⚠ '}{msg.text}</div>
          {msg.recover && (
            <div style={{ marginTop: 8, color: 'var(--slate-600)', fontWeight: 500 }}>
              <div>{t('import.recoverPre')}<b>{t('import.recoverBold')}</b>{t('import.recoverPost')}</div>
              <button className="block m-press" style={{ marginTop: 9, background: '#fff', border: '1px solid var(--accent-tint-border)', color: 'var(--accent)', boxShadow: 'none' }}
                onClick={() => void copyPrompt()}>{t('import.recopyCta')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

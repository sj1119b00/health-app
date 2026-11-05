import type { CSSProperties, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { t, getLang } from '../i18n'
import { PageTop } from '../routineChange/rdoParts'
import '../styles/rd-routines.css'

// "다른 앱 루틴 가져오기" 사용 설명서. 사진 → AI 프롬프트 → 붙여넣기 흐름을
// 단계별 그림으로 안내한다. 앱 조작 단계는 실제 스크린샷, 외부(사진·챗봇) 단계는 일러스트.

// en 스크린샷 파일이 실제로 있는 base만 여기 등재. 없는 base는 ko 경로로 안전하게 폴백
// (새 Shot을 추가해도 en 파일을 안 만들었으면 자동으로 깨진 이미지가 되지 않는다).
const EN_SHOTS = new Set(['import-copy', 'import-paste'])

/** 가이드 스크린샷 경로. en 모드 + en 파일이 있는 이미지만 -en 경로, 그 외엔 ko 경로. */
function guideImg(base: string): string {
  return getLang() === 'en' && EN_SHOTS.has(base) ? `/images/guide/${base}-en.png` : `/images/guide/${base}.png`
}

const panel: CSSProperties = {
  border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden',
  background: '#fff', boxShadow: '0 10px 24px -18px rgba(15,23,42,.5)',
}
const phoneTop: CSSProperties = {
  height: 18, background: 'var(--surface-50)', borderBottom: '1px solid var(--border)',
  display: 'flex', alignItems: 'center', paddingLeft: 10, gap: 4,
}
const dot = (c: string): CSSProperties => ({ width: 6, height: 6, borderRadius: 99, background: c })

/** 단계 카드: 번호 배지 + 제목 + 설명 + 그림 */
function Step({ n, title, desc, children }: { n: number; title: string; desc: ReactNode; children: ReactNode }) {
  return (
    <div className="m-rise" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22, ['--d' as string]: `${n * 60}ms` }}>
      <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
        <span aria-hidden style={{
          width: 28, height: 28, borderRadius: 99, flex: '0 0 auto', background: 'var(--accent)', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15, fontFamily: 'var(--font-num)',
        }}>{n}</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)' }}>{title}</div>
          <div className="small-muted" style={{ marginTop: 3, lineHeight: 1.6 }}>{desc}</div>
        </div>
      </div>
      <div style={{ paddingLeft: 38 }}>{children}</div>
    </div>
  )
}

// 다른 앱의 루틴 화면처럼 보이는 일러스트(사진 찍을 대상 예시)
function OtherAppMock() {
  const rows = [
    [t('import.guide.mock.row1Name'), t('import.guide.mock.row1Desc')],
    [t('import.guide.mock.row2Name'), t('import.guide.mock.row2Desc')],
    [t('import.guide.mock.row3Name'), t('import.guide.mock.row3Desc')],
  ]
  return (
    <div style={{ ...panel, maxWidth: 230 }}>
      <div style={phoneTop}><span style={dot('#f87171')} /><span style={dot('#fbbf24')} /><span style={dot('#34d399')} /></div>
      <div style={{ padding: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8, color: 'var(--slate-600)' }}>{t('import.guide.mock.otherAppTitle')}</div>
        {rows.map(([n, s]) => (
          <div key={n} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 9px', marginBottom: 6, borderRadius: 9, background: 'var(--surface-50)' }}>
            <span style={{ fontSize: 12, fontWeight: 700 }}>{n}</span>
            <span className="num-font" style={{ fontSize: 11, fontWeight: 700, color: 'var(--slate-400)' }}>{s}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// 챗봇(ChatGPT·Claude·Gemini)에 사진 + 프롬프트를 함께 보내는 모습
function ChatMock() {
  return (
    <div style={{ ...panel, maxWidth: 250 }}>
      <div style={phoneTop}><span style={{ fontSize: 9, fontWeight: 700, color: 'var(--slate-400)' }}>ChatGPT · Claude · Gemini</span></div>
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ alignSelf: 'flex-end', maxWidth: '85%', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
          {/* 첨부한 루틴 사진 */}
          <div style={{ width: 92, height: 58, borderRadius: 10, background: 'var(--surface-50)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🖼️</div>
          {/* 붙여넣은 프롬프트 */}
          <div style={{ background: 'var(--accent)', color: '#fff', borderRadius: '12px 12px 4px 12px', padding: '8px 11px', fontSize: 11, fontWeight: 600, lineHeight: 1.5 }}>
            {t('import.guide.mock.promptPreview')}
          </div>
        </div>
        <div style={{ alignSelf: 'flex-start', maxWidth: '85%', background: 'var(--surface-50)', borderRadius: '12px 12px 12px 4px', padding: '8px 11px', fontFamily: 'var(--font-num)', fontSize: 10.5, color: 'var(--slate-600)', lineHeight: 1.5 }}>
          {/* i18n-ok — 실제 AI 출력 예시(muscle은 언어와 무관하게 한국어 고정) */}
          {'{ "routines": [ { "name": "가슴", "exercises": [ … ] } ] }'}
        </div>
      </div>
    </div>
  )
}

// AI 답(JSON)을 전체 선택해 복사하는 모습
function CopyAnswerMock() {
  return (
    <div style={{ ...panel, maxWidth: 250 }}>
      <div style={phoneTop}><span style={{ fontSize: 9, fontWeight: 700, color: 'var(--slate-400)' }}>{t('import.guide.mock.aiAnswerLabel')}</span></div>
      <div style={{ padding: 12 }}>
        <div style={{ position: 'relative', background: 'var(--surface-50)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 11px', fontFamily: 'var(--font-num)', fontSize: 10.5, color: 'var(--slate-600)', lineHeight: 1.6 }}>
          {/* i18n-ok — 실제 AI 출력 예시(muscle은 언어와 무관하게 한국어 고정) */}
          {'{ "routines": ['}<br />
          {'  { "name": "가슴", "exercises": ['}<br />
          {'    { "name": "벤치프레스", … }'}<br />
          {'  ] } ] }'}
          <span style={{ position: 'absolute', right: 8, top: 8, background: 'var(--accent)', color: '#fff', borderRadius: 8, padding: '4px 9px', fontSize: 10, fontWeight: 800 }}>{t('import.guide.mock.copyBadge')}</span>
        </div>
      </div>
    </div>
  )
}

// 실제 앱 스크린샷(public/images/guide/*.png). 못 불러오면 캡션만 남는다.
function Shot({ src, alt }: { src: string; alt: string }) {
  return (
    <img src={src} alt={alt} loading="lazy"
      style={{ width: '100%', maxWidth: 250, borderRadius: 16, border: '1px solid var(--border)', boxShadow: '0 10px 24px -18px rgba(15,23,42,.5)', display: 'block' }} />
  )
}

export default function ImportRoutineGuide() {
  const navigate = useNavigate()
  return (
    <div>
      <PageTop title={t('import.guide.pageTitle')} backLabel={t('common.back')} onBack={() => navigate('/import')} />
      <p className="m-rise" style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--slate-600)', lineHeight: 1.7 }}>
        {t('import.guide.intro.pre')}<b>{t('import.guide.intro.bold')}</b>{t('import.guide.intro.post')}
      </p>

      <Step n={1} title={t('import.guide.step1.title')}
        desc={<>{t('import.guide.step1.pre')}<b>{t('import.guide.step1.bold')}</b>{t('import.guide.step1.post')}</>}>
        <OtherAppMock />
      </Step>

      <Step n={2} title={t('import.guide.step2.title')}
        desc={<>{t('import.guide.step2.pre')}<b>{t('import.guide.step2.bold')}</b>{t('import.guide.step2.post')}</>}>
        <Shot src={guideImg('import-copy')} alt={t('import.guide.step2.shotAlt')} />
      </Step>

      <Step n={3} title={t('import.guide.step3.title')}
        desc={<>{t('import.guide.step3.pre')}<b>{t('import.guide.step3.bold1')}</b>{t('import.guide.step3.mid')}<b>{t('import.guide.step3.bold2')}</b>{t('import.guide.step3.post')}</>}>
        <ChatMock />
      </Step>

      <Step n={4} title={t('import.guide.step4.title')}
        desc={<>{t('import.guide.step4.pre')}<span className="num-font">{'{ "routines": … }'}</span>{t('import.guide.step4.mid')}<b>{t('import.guide.step4.bold')}</b>{t('import.guide.step4.post')}</>}>
        <CopyAnswerMock />
      </Step>

      <Step n={5} title={t('import.guide.step5.title')}
        desc={<>{t('import.guide.step5.pre')}<b>{t('import.guide.step5.bold1')}</b>{t('import.guide.step5.mid')}<b>{t('import.guide.step5.bold2')}</b>{t('import.guide.step5.post')}</>}>
        <Shot src={guideImg('import-paste')} alt={t('import.guide.step5.shotAlt')} />
      </Step>

      <div style={{ background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', borderRadius: 16, padding: 14, marginTop: 4 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent-press)', marginBottom: 6 }}>{t('import.guide.troubleTitle')}</div>
        <ul className="small-muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>{t('import.guide.trouble1.pre')}<b>{t('import.guide.trouble1.bold')}</b>{t('import.guide.trouble1.post')}</li>
          <li>{t('import.guide.trouble2')}</li>
        </ul>
      </div>

      <div className="spacer" />
      <button className="rdo-btn blue lg nw m-press" style={{ width: '100%' }} onClick={() => navigate('/import')}>{t('import.guide.backCta')}</button>
    </div>
  )
}

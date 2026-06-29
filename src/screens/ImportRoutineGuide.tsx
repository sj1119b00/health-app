import type { CSSProperties, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

// "다른 앱 루틴 가져오기" 사용 설명서. 사진 → AI 프롬프트 → 붙여넣기 흐름을
// 단계별 그림으로 안내한다. 앱 조작 단계는 실제 스크린샷, 외부(사진·챗봇) 단계는 일러스트.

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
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
  const rows = [['벤치프레스', '60kg × 12 · 4세트'], ['인클라인 덤벨', '22.5kg × 12 · 3세트'], ['딥스', '맨몸 × 12 · 3세트']]
  return (
    <div style={{ ...panel, maxWidth: 230 }}>
      <div style={phoneTop}><span style={dot('#f87171')} /><span style={dot('#fbbf24')} /><span style={dot('#34d399')} /></div>
      <div style={{ padding: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8, color: 'var(--slate-600)' }}>오늘의 가슴 루틴</div>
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
            너는 내 헬스 루틴을 JSON으로… (복사한 프롬프트)
          </div>
        </div>
        <div style={{ alignSelf: 'flex-start', maxWidth: '85%', background: 'var(--surface-50)', borderRadius: '12px 12px 12px 4px', padding: '8px 11px', fontFamily: 'var(--font-num)', fontSize: 10.5, color: 'var(--slate-600)', lineHeight: 1.5 }}>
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
      <div style={phoneTop}><span style={{ fontSize: 9, fontWeight: 700, color: 'var(--slate-400)' }}>AI 답변</span></div>
      <div style={{ padding: 12 }}>
        <div style={{ position: 'relative', background: 'var(--surface-50)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 11px', fontFamily: 'var(--font-num)', fontSize: 10.5, color: 'var(--slate-600)', lineHeight: 1.6 }}>
          {'{ "routines": ['}<br />
          {'  { "name": "가슴", "exercises": ['}<br />
          {'    { "name": "벤치프레스", … }'}<br />
          {'  ] } ] }'}
          <span style={{ position: 'absolute', right: 8, top: 8, background: 'var(--accent)', color: '#fff', borderRadius: 8, padding: '4px 9px', fontSize: 10, fontWeight: 800, fontFamily: 'Noto Sans KR' }}>복사 ⧉</span>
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
      <div className="topbar" style={{ marginBottom: 4 }}>
        <button className="backbtn" aria-label="뒤로" onClick={() => navigate('/import')}>‹</button>
        <h1 className="title-lg">다른 앱 루틴 가져오기 · 사용법</h1>
      </div>
      <p className="small-muted" style={{ margin: '0 0 20px', lineHeight: 1.7 }}>
        다른 운동앱에 있는 루틴을 <b>사진 한 장</b>으로 옮겨올 수 있어요. AI(챗GPT·Claude·Gemini)가 사진을 읽어 정리해 주고,
        그 결과를 여기에 붙여넣기만 하면 끝이에요. 아래 순서대로 따라 해 보세요.
      </p>

      <Step n={1} title="다른 앱의 루틴을 사진으로 찍기"
        desc={<>쓰던 운동앱에서 옮기고 싶은 루틴 화면을 <b>스크린샷</b>하거나 사진으로 찍어요. 운동 이름·무게·횟수·세트가 보이면 돼요.</>}>
        <OtherAppMock />
      </Step>

      <Step n={2} title="이 앱에서 ‘AI 프롬프트 복사’ 누르기"
        desc={<>‘다른 앱 루틴 가져오기’ 화면에서 <b>① AI 프롬프트 복사</b> 버튼을 누르면, AI에게 줄 안내문이 통째로 복사돼요.</>}>
        <Shot src="/images/guide/import-copy.png" alt="AI 프롬프트 복사 버튼 화면" />
      </Step>

      <Step n={3} title="챗GPT·Claude·Gemini에 사진 + 프롬프트 보내기"
        desc={<>AI 앱(또는 사이트)을 열고, <b>1번에서 찍은 사진</b>을 첨부한 뒤 <b>방금 복사한 프롬프트</b>를 붙여넣어 함께 보내요.</>}>
        <ChatMock />
      </Step>

      <Step n={4} title="AI가 준 답(JSON)을 전체 복사"
        desc={<>AI가 <span className="num-font">{'{ "routines": … }'}</span> 같은 글을 줄 거예요. 그걸 <b>전체 선택해서 복사</b>해요. (코드블록 ``` 째로 복사해도 괜찮아요.)</>}>
        <CopyAnswerMock />
      </Step>

      <Step n={5} title="이 앱에 붙여넣고 ‘루틴 추가’"
        desc={<>다시 이 앱으로 돌아와 칸에 <b>붙여넣기</b> 하고 <b>‘JSON으로 루틴 추가’</b>를 누르면, 루틴이 자동으로 만들어져요. 없는 운동은 새로 등록돼요.</>}>
        <Shot src="/images/guide/import-paste.png" alt="JSON 붙여넣고 루틴 추가하는 화면" />
      </Step>

      <div style={{ background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', borderRadius: 14, padding: 14, marginTop: 4 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent-press)', marginBottom: 6 }}>잘 안 될 때</div>
        <ul className="small-muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>AI가 설명을 길게 붙이면 “<b>설명 빼고 순수 JSON만 줘</b>”라고 다시 보내요.</li>
          <li>무게·세트가 사진에 안 보이면 AI가 적당히 0·3으로 넣어요. 가져온 뒤 루틴 편집에서 고치면 돼요.</li>
        </ul>
      </div>

      <div className="spacer" />
      <button className="primary block" onClick={() => navigate('/import')}>가져오기 화면으로</button>
    </div>
  )
}

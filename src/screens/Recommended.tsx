import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RECOMMENDED_ROUTINES, type RecommendedRoutine } from '../data/recommendedRoutines'
import { importRoutines } from '../repo'
import { appAlert } from '../lib/dialog'
import { t, tn, getLang } from '../i18n'
import { muscleLabel } from '../i18n/labels'
import { exName } from '../data/exerciseNamesEn'
import { PageTop } from '../routineChange/rdoParts'
import '../styles/rd-routines.css'

export default function Recommended() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function add(rec: RecommendedRoutine) {
    if (busy) return
    setBusy(true)
    try {
      // 루틴 이름(사용자 소유 라벨)만 언어에 따라 바꾼다. 운동 이름은 캐논(ko) 그대로 넘겨야
      // 카탈로그 매칭이 깨지지 않는다(영어로 넘기면 중복 운동이 새로 생김).
      const name = getLang() === 'en' ? rec.routineNameEn : rec.routine.name
      const [id] = await importRoutines([{ ...rec.routine, name }])
      await appAlert(t('rec.added.title', { name }), { message: t('rec.added.msg') })
      navigate(`/routine/${id}`, { replace: true }) // 편집 화면에서 저장하면 루틴 목록으로 — 뒤로가기에 추천 목록이 끼지 않게
    } catch (err) {
      await appAlert(t('rec.addFailed.title'), { message: (err as Error).message })
      setBusy(false)
    }
  }

  return (
    <div>
      <PageTop title={t('rec.pageTitle')} backLabel={t('common.back')} onBack={() => navigate(-1)} />

      <p className="m-rise" style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--slate-600)', lineHeight: 1.6 }}>
        {t('rec.intro')}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {RECOMMENDED_ROUTINES.map((rec, i) => (
          <div className="rdo-card m-rise" key={rec.routine.name} style={{ ['--d' as string]: `${60 + Math.min(i, 8) * 60}ms` }}>
            <div className="ell" style={{ font: '800 17px Pretendard', color: 'var(--ink)' }}>{getLang() === 'en' ? rec.bodybuilderEn : rec.bodybuilder}</div>
            <div style={{ font: '500 12px Pretendard', color: 'var(--muted)', margin: '2px 0 9px' }}>{getLang() === 'en' ? rec.taglineEn : rec.tagline}</div>
            {(() => {
              const exs = rec.routine.exercises
              const muscles = [...new Set(exs.map((e) => muscleLabel(e.muscle)))].join('·')
              const totalSets = exs.reduce((a, e) => a + e.sets, 0)
              const avgReps = Math.round(exs.reduce((a, e) => a + e.reps, 0) / exs.length)
              const emphasis = avgReps <= 6 ? t('rec.emphasis.strength') : avgReps <= 12 ? t('rec.emphasis.hypertrophy') : t('rec.emphasis.endurance')
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 11 }}>
                  <span className="badge" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}>{muscles}</span>
                  <span className="badge" style={{ background: 'var(--surface-50)', color: 'var(--muted)' }}>{emphasis}</span>
                  <span className="badge" style={{ background: 'var(--surface-50)', color: 'var(--muted)' }}>{tn('rec.exerciseCountBadge', exs.length)} · {tn('unit.setsN', totalSets)}</span>
                </div>
              )
            })()}
            {/* 의도적 편차: 에디토리얼 레퍼런스는 '운동 목록 보기 ▾' 디스클로저로 접지만,
                여기선 운동 목록을 항상 펼쳐 표시한다. 추가 탭 없이 루틴 구성을 바로 보여주는
                편이 더 유용하고(앱이 먼저 보여주는 UX) 실제 데이터에 정직하다. */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 13 }}>
              {rec.routine.exercises.map((e) => (
                <div className="between" key={e.name}>
                  <span className="ell" style={{ font: '600 13px Pretendard', color: 'var(--slate-600)' }}>{exName(e.name)}</span>
                  <span className="nw num" style={{ font: '600 11px Pretendard', color: 'var(--slate-400)', flexShrink: 0 }}>{tn('unit.repsBySets', e.reps, { sets: e.sets })}</span>
                </div>
              ))}
            </div>
            <button
              className="tint block nw m-press"
              disabled={busy}
              onClick={() => void add(rec)}
              style={{ borderRadius: 12 }}
            >
              {t('rec.addToMyRoutines')}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

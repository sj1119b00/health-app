import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { db } from '../db'
import { dateKey } from '../logic/calendar'
import { CameraIcon } from '../components/icons'
import { fmtRange, sumMeals } from './estimate'
import { listMeals } from './store'
import '../chat/chat.css'

/**
 * 홈 식단 줄: 오늘 먹은 것의 어림 합계(칼로리·단백질 범위) + [기록하기] 버튼.
 * AI를 쓸 수 있거나 식단 기록이 하나라도 있으면 보인다(AI를 꺼도 예전 기록으로 가는 길은 남긴다). 둘 다 아니면 빈 자리도 없다.
 */
export function HomeMealRow({ ai }: { ai: boolean }) {
  const navigate = useNavigate()
  const [today] = useState(() => dateKey(new Date()))
  const data = useLiveQuery(async () => ({ meals: await listMeals(today), any: (await db.meals.count()) > 0 }), [today])
  if (!data || (!ai && !data.any)) return null
  const sum = sumMeals(data.meals)
  return (
    <div className="rdc-home">
      <div className="rdc-home-b">
        <b className="nw">{t('rdf.home.title')}</b>
        <span>{data.meals.length ? t('rdf.home.today', { kcal: fmtRange(sum.kcal), protein: fmtRange(sum.protein) }) : t(ai ? 'rdf.home.desc' : 'rdf.home.none')}</span>
      </div>
      <button type="button" className="rdc-home-btn m-press" aria-label={t('rdf.home.aria')} onClick={() => navigate('/meals')}><CameraIcon size={16} />{t('rdf.home.btn')}</button>
    </div>
  )
}

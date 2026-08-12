import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getLang, hasChosenLang, chooseLang, isLbRegion, t, tn } from './index'
import { ko } from './ko'
import { en } from './en'

describe('i18n 코어', () => {
  beforeEach(() => localStorage.clear())

  it('기본 언어는 ko, 저장하면 en', () => {
    expect(getLang()).toBe('ko')
    expect(hasChosenLang()).toBe(false)
    localStorage.setItem('health:lang', 'en')
    expect(getLang()).toBe('en')
    expect(hasChosenLang()).toBe(true)
  })

  it('t: ko 조회와 {x} 보간', () => {
    expect(t('common.confirm')).toBe('확인')
    expect(t('test.hello', { name: '철수' })).toBe('안녕, 철수')
  })

  it('t: en 모드 조회, 누락 키는 ko 폴백', () => {
    localStorage.setItem('health:lang', 'en')
    expect(t('common.confirm')).toBe('OK')
    // en에서 키를 지운 상황을 강제해 폴백 확인
    const backup = (en as Record<string, unknown>)['test.hello']
    delete (en as Record<string, unknown>)['test.hello']
    expect(t('test.hello', { name: 'Kim' })).toBe('안녕, Kim')
    ;(en as Record<string, unknown>)['test.hello'] = backup
  })

  it('tn: ko는 단일 템플릿, en은 one/other 선택', () => {
    expect(tn('test.sets', 1)).toBe('1세트')
    expect(tn('test.sets', 3)).toBe('3세트')
    localStorage.setItem('health:lang', 'en')
    expect(tn('test.sets', 1)).toBe('1 set')
    expect(tn('test.sets', 3)).toBe('3 sets')
  })

  it('isLbRegion: 미국계만 true', () => {
    expect(isLbRegion('en-US')).toBe(true)
    expect(isLbRegion('en-GB')).toBe(false)
    expect(isLbRegion('ko-KR')).toBe(false)
    expect(isLbRegion('en')).toBe(false)
  })

  it('chooseLang: 단위 미저장이면 자동 결정, 있으면 안 건드림', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US')
    chooseLang('en')
    expect(localStorage.getItem('health:lang')).toBe('en')
    expect(localStorage.getItem('health:unit')).toBe('lb')
    localStorage.clear()
    chooseLang('ko')
    expect(localStorage.getItem('health:unit')).toBe('kg')
    localStorage.setItem('health:unit', 'kg')
    chooseLang('en') // 이미 kg로 정해져 있으면 유지
    expect(localStorage.getItem('health:unit')).toBe('kg')
    vi.restoreAllMocks()
  })

  it('chooseLang: document.documentElement.lang을 즉시 갱신', () => {
    chooseLang('en')
    expect(document.documentElement.lang).toBe('en')
  })

  it('en 사전은 ko의 모든 키를 가진다(타입+런타임 이중 방어)', () => {
    for (const k of Object.keys(ko)) expect(en, `en에 '${k}' 누락`).toHaveProperty(k)
  })
})

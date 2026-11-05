// @vitest-environment node
/// <reference types="node" />
// 이 파일은 tsconfig.app.json(include:["src"]) 밖이라 Node 타입이 앱 컴파일 단위에 누출되지 않는다
import { expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

// 주석 밖 한국어가 남아 있으면 실패 — 문구 스윕의 자동 검증.
// 사전·데이터·언어선택 화면은 한국어가 "데이터"이므로 허용한다.
const ALLOW = new Set([
  'src/i18n/ko.ts',
  'src/ai/messages.ts',          // Scoped KO dictionary with English keys; no UI exemptions.
  'src/i18n/labels.ts',            // 한국어 부위명이 매핑의 "키"
  'src/lib/dateFmt.ts',            // DOW_KO 등 ko 표기 데이터
  'src/data/defaultExercises.ts',
  'src/data/exerciseNamesEn.ts',   // 키가 한국어
  'src/data/exerciseInfo.ts',
  'src/data/recommendedRoutines.ts',
  'src/lib/demo.ts',               // 데모 루틴 이름 상수(ko·en 병행, cleanup이 둘 다 잡음)
  'src/screens/LanguageSelect.tsx',// 두 언어 병기 화면
  'src/types.ts',                  // ko 라벨 원천(표시는 labels.ts 경유)
  'src/logic/routineImport.ts',    // ko AI 프롬프트(멀티라인 템플릿) — Task 13 결정
])

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.|test-setup|vite-env/.test(name)) out.push(p)
  }
  return out
}

/** 줄 꼬리 주석 제거(간이 — 문자열 안 '//'가 지워질 수 있으나 그 경우 한글 누락은 스모크가 잡는다). */
function stripLineComment(line: string): string {
  return line.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')
}

// 이 줄 어딘가(줄 끝 슬래시-슬래시 주석 또는 식 중간 슬래시-별 주석)에 i18n-ok 마커가 있는가.
// 블록 주석 제거 전 원본 줄로 검사해야 한다 — noBlock 처리는 슬래시-별 마커 문구 자체를 지워버린다.
function hasInlineMarker(rawLine: string): boolean {
  return /\/\/ i18n-ok/.test(rawLine) || /\/\* i18n-ok/.test(rawLine)
}

/** 단독 주석 줄(그 줄 전체가 마커)인가 — JSX 멀티라인이라 같은 줄에 마커를 못 붙일 때 윗줄에 쓴다. */
function isStandaloneMarkerLine(line: string): boolean {
  return /^\s*(\{\s*)?\/\* i18n-ok|^\s*\/\/ i18n-ok/.test(line)
}

/** 마커 다음 면제를 최대 몇 줄까지 이어줄지 — 실사용 최대 블록(ImportRoutineGuide.tsx, 4줄)의 2배로 여유를 두되,
 *  상한이 없으면 "{"로 시작하는 줄이 우연히 쭉 이어질 때(극단적으로는 파일 끝까지) 무관한 실제 누출까지
 *  면제해버릴 수 있어 고정 상한으로 구조적으로 막는다. */
const MARKER_CHAIN_MAX_LINES = 8

/**
 * 단독 마커 줄 다음에 이어지는 "{...}" 형태의 JSX 표현식 줄들을 전부 면제 대상으로 모은다.
 * (ImportRoutineGuide.tsx의 AI 출력 예시처럼 마커 하나가 여러 줄의 데이터 블록을 커버하는 경우)
 * 첫 비-{ 줄에서 멈추거나 MARKER_CHAIN_MAX_LINES에 닿으면 멈추므로 실제 태그·문구 줄로는 번지지 않는다.
 */
function markerChainExemptLines(rawLines: string[], noBlockLines: string[]): Set<number> {
  const exempt = new Set<number>()
  for (let m = 0; m < rawLines.length; m++) {
    if (!isStandaloneMarkerLine(rawLines[m])) continue
    const limit = Math.min(noBlockLines.length, m + 1 + MARKER_CHAIN_MAX_LINES)
    for (let k = m + 1; k < limit && /^\s*\{/.test(noBlockLines[k]); k++) {
      exempt.add(k)
    }
  }
  return exempt
}

it('주석 밖 한국어 잔여 없음', () => {
  const leaks: string[] = []
  for (const file of walk('src')) {
    const rel = relative('.', file).replace(/\\/g, '/')
    if (ALLOW.has(rel) || rel.startsWith('src/i18n/rd/')) continue // 리디자인 영역별 사전(ko.ts와 같은 사전 파일)
    // CRLF(Windows) 정규화 — 안 하면 줄 끝 \r 때문에 stripLineComment의 `.*$`가 매치 실패한다.
    const rawContent = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
    const rawLines = rawContent.split('\n')
    // 블록 주석은 통으로 제거(줄 수 보존을 위해 줄바꿈만 남긴다)
    const noBlockLines = rawContent
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
      .split('\n')
    const chainExempt = markerChainExemptLines(rawLines, noBlockLines)

    noBlockLines.forEach((raw, i) => {
      if (hasInlineMarker(rawLines[i])) return // 같은 줄 마커 — 데이터·비교값으로 남긴 한국어 면제(레시피 3단계)
      if (chainExempt.has(i)) return // 윗줄 단독 마커가 커버하는 데이터 줄
      const line = stripLineComment(raw)
      if (/[가-힣]/.test(line)) leaks.push(`${rel}:${i + 1}: ${line.trim()}`)
    })
  }
  expect(leaks, `한국어 잔여:\n${leaks.join('\n')}`).toEqual([])
})

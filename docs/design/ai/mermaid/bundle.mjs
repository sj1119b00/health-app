// 머메이드 SVG를 목업 페이지에 인라인하려고 하나의 JS로 묶는다(file://에서는 fetch가 막혀서).
// 렌더(.mmd → .svg)는 Pretty-mermaid 스킬 CLI로 먼저 한다 — 명령은 ../index.html "다시 만들기" 참고.
// 사용: node docs/design/ai/mermaid/bundle.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const out = {}
for (const dir of ['mermaid', 'flows']) {
  for (const f of readdirSync(join(root, dir)).filter((n) => n.endsWith('.svg'))) {
    out[`${dir}/${f.replace(/\.svg$/, '')}`] = readFileSync(join(root, dir, f), 'utf8')
      .replace(/@import url\([^)]*\);?/g, '') // 구글폰트에 Pretendard는 없다 — 페이지 폰트를 그대로 쓴다
      .replace(/<svg([^>]*?) width="[\d.]+" height="[\d.]+"/, '<svg$1 preserveAspectRatio="xMidYMid meet"')
  }
}
writeFileSync(join(root, 'assets', 'svgs.js'), `window.MMD = ${JSON.stringify(out)};\n`)
console.log(Object.keys(out).join('\n'))

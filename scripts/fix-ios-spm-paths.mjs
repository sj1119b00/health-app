// Windows에서 `cap sync ios`를 돌리면 CapApp-SPM/Package.swift의 로컬 경로가 역슬래시로 써진다.
// 맥(Xcode)은 슬래시만 이해하므로 sync 직후 바꿔 준다. 사용: npm run cap:ios
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'ios/App/CapApp-SPM/Package.swift'
const before = readFileSync(file, 'utf8')
const after = before.replace(/path: "([^"]*)"/g, (_, p) => `path: "${p.split(String.fromCharCode(92)).join('/')}"`) // 92 = 역슬래시
if (after !== before) writeFileSync(file, after)
console.log(after !== before ? 'fixed Package.swift paths' : 'Package.swift paths already ok')

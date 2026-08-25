import { ARCHETYPES, solve, BONES } from './figure.mjs'

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
let failed = false
function assert(cond, msg) {
  if (!cond) { console.log('  ✗ FAIL: ' + msg); failed = true }
  else console.log('  ✓ ' + msg)
}

for (const arc of ARCHETYPES) {
  console.log(`\n[${arc.id}] ${arc.name}`)
  const A = solve(arc.A), B = solve(arc.B)
  // Bone lengths must stay constant between keyframes (no rubber-banding).
  const checkBone = (pose, p, c, len, label) =>
    assert(Math.abs(dist(pose[p], pose[c]) - len) < 0.6, `${label} length ~${len}`)
  for (const [pose, tag] of [[A, 'A'], [B, 'B']]) {
    checkBone(pose, 'hip', 'knee', BONES.thigh, `${tag} thigh`)
    checkBone(pose, 'knee', 'ankle', BONES.shin, `${tag} shin`)
    checkBone(pose, 'shoulder', 'elbow', BONES.upper, `${tag} upper arm`)
    checkBone(pose, 'elbow', 'hand', BONES.fore, `${tag} forearm`)
  }
}

// Movement sanity
const sq = ARCHETYPES.find((a) => a.id === 'squat')
const sqA = solve(sq.A), sqB = solve(sq.B)
console.log('\n[squat] movement sanity')
assert(sqB.hip.y > sqA.hip.y, 'hips drop at bottom')
assert(sqB.knee.x > sqB.hip.x, 'knees travel forward at bottom')
assert(sqB.knee.y > sqB.hip.y, 'knee below hip at bottom')
assert(sqB.ankle.y > 118 && sqB.ankle.y < 132, 'foot stays near ground')
assert(sqB.neck.x > sqA.neck.x, 'torso leans forward at bottom')

const cu = ARCHETYPES.find((a) => a.id === 'curl')
const cuA = solve(cu.A), cuB = solve(cu.B)
console.log('\n[curl] movement sanity')
assert(Math.abs(cuA.elbow.x - cuB.elbow.x) < 0.5 && Math.abs(cuA.elbow.y - cuB.elbow.y) < 0.5, 'elbow stays fixed')
assert(cuB.hand.y < cuA.hand.y - 15, 'hand rises on the way up')

const pr = ARCHETYPES.find((a) => a.id === 'press')
const prA = solve(pr.A), prB = solve(pr.B)
console.log('\n[press] movement sanity')
assert(prB.hand.y < prA.hand.y - 15, 'hand presses overhead')
assert(prB.hand.y < prB.shoulder.y, 'hand ends above shoulder')

console.log('\n' + (failed ? 'RESULT: FAILURES PRESENT' : 'RESULT: all checks passed'))
process.exit(failed ? 1 : 0)

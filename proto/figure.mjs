// Shared FK figure math for the animation-style prototype.
// Angles in degrees, screen convention: 0 = +x (right), 90 = +y (down), -90 = up.

export const BONES = {
  torso: 44,
  shoulderUp: 38, // shoulder point sits along torso, below the neck
  neck2head: 12,
  headR: 6,
  upper: 15,
  fore: 15,
  thigh: 25,
  shin: 25,
  foot: 10,
}

const d2r = (deg) => (deg * Math.PI) / 180
export const P = (x, y) => ({ x, y })
export function ext(p, ang, len) {
  const r = d2r(ang)
  return { x: p.x + len * Math.cos(r), y: p.y + len * Math.sin(r) }
}

// p: { hip:{x,y}, torso, head?, upper, fore, thigh, shin, foot }
export function solve(p) {
  const hip = p.hip
  const neck = ext(hip, p.torso, BONES.torso)
  const shoulder = ext(hip, p.torso, BONES.shoulderUp)
  const head = ext(neck, p.head ?? p.torso, BONES.neck2head)
  const elbow = ext(shoulder, p.upper, BONES.upper)
  const hand = ext(elbow, p.fore, BONES.fore)
  const knee = ext(hip, p.thigh, BONES.thigh)
  const ankle = ext(knee, p.shin, BONES.shin)
  const toe = ext(ankle, p.foot, BONES.foot)
  return { hip, neck, shoulder, head, elbow, hand, knee, ankle, toe }
}

// Standing base body (used by upper-body archetypes; only the arm moves)
const STAND = { hip: P(60, 74), torso: -90, head: -90, thigh: 90, shin: 90, foot: 0, upper: 92, fore: 80 }

export const ARCHETYPES = [
  {
    id: 'squat',
    name: '스쿼트',
    muscle: '하체',
    pattern: '스쿼트 (무릎·고관절 굽힘)',
    prop: 'backbar',
    dur: 1700,
    A: { hip: P(60, 72), torso: -87, head: -87, thigh: 92, shin: 90, foot: 0, upper: 120, fore: 70 },
    B: { hip: P(55, 90), torso: -65, head: -65, thigh: 35, shin: 120, foot: 0, upper: 120, fore: 70 },
  },
  {
    id: 'curl',
    name: '덤벨 컬',
    muscle: '이두',
    pattern: '컬 (팔꿈치 고정, 전완 회전)',
    prop: 'dumbbell',
    dur: 1500,
    A: { ...STAND, upper: 92, fore: 80 },
    B: { ...STAND, upper: 92, fore: -65 },
  },
  {
    id: 'press',
    name: '덤벨 숄더 프레스',
    muscle: '어깨',
    pattern: '프레스 (어깨→머리 위로)',
    prop: 'dumbbell',
    dur: 1600,
    A: { ...STAND, upper: 30, fore: -80 },
    B: { ...STAND, upper: -70, fore: -85 },
  },
]

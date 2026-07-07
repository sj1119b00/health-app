import type { TrainingGoal, Muscle, SexKey } from '../types'

// ── 1RM (검증됨: 보고서 A장) ──────────────────────────────
export const EPLEY_COEF = 0.0333 // 1RM = w × (1 + 0.0333 × r)
export const ONE_RM_MAX_REPS = 10 // 이 횟수 이하 세트만 1RM 추정에 사용
export const DEADLIFT_CORRECTION = 1.1 // 데드리프트 과소추정 +10% 보정
export const ISOLATION_MUSCLES: Muscle[] = ['이두', '삼두', '복근'] // 1RM 추정 신뢰도 낮음

// ── 목표별 처방 (검증됨: 보고서 B장) ──────────────────────
export const PRESCRIPTION: Record<TrainingGoal, { pct: number; reps: number }> = {
  strength: { pct: 0.85, reps: 5 },
  hypertrophy: { pct: 0.72, reps: 10 },
  endurance: { pct: 0.6, reps: 15 },
}

// ── 점진적 과부하 (검증됨: 보고서 C장, NSCA 2-for-2) ──────
export const PROGRESSION_CONSECUTIVE = 2 // 2세션 연속 목표 달성 시 증량

// ── 점진증량: 기록 기반 개인 천장 학습(배워서 올린다) ──────
// 모두 suggestionConstants 한 곳에서 튜닝. 근거: ACSM 2-10%·NSCA 2-for-2 + 2026-06-23 딥리서치/적대적 검증.
export const PROGRESSION_WINDOW = PROGRESSION_CONSECUTIVE // = 2, 같은 무게 최근 2세션으로 판정
export const REP_TOL = 1              // ±1회 흔들림 허용(증량·하락 게이트 대칭)
export const STUCK_MARGIN = 1         // r0 ≤ 목표범위 하한−1 이고 정체 → 너무 무거움(디로드). 근력 2회 정체도 잡음
export const DELOAD_PCT = 0.10        // 디로드 폭 −10%
export const MAX_BUMP_STEPS = 3       // 천장 학습: 증가가 inc*3 초과면 오타/단위오류로 폐기
export const CEILING_RECENT_DAYS = 45 // 이 일수 넘은 증량 이벤트는 천장 표본에서 제외
export const CEIL_MIN = 3             // 천장 하한 클램프
export const CEIL_MAX = 30            // 천장 상한 클램프
export const WEIGHT_EPS = 0.5         // "같은 무게" 절대 epsilon(kg). 실제 band = min(0.5, 0.49*inc)

// 목표별 반복수 범위(더블 프로그레션). cold-start 천장=hi, bump 후 리셋=lo, stuck=lo−STUCK_MARGIN.
// 단일 PRESCRIPTION.reps(목표 '중앙값')를 천장으로 쓰면 근력(저반복)에서 증량이 영영 안 떠 깨진다 → 범위로 분리.
export const REP_RANGE: Record<TrainingGoal, { lo: number; hi: number }> = {
  strength: { lo: 3, hi: 5 },
  hypertrophy: { lo: 8, hi: 12 },
  endurance: { lo: 12, hi: 20 },
}

// ── v2.2 엔진 보정 (설계 §4.3 P0: specs/2026-06-29-unified-progression-formula-design.md) ──
export const BIG_JUMP_FRAC = 0.15     // 증분/현재무게가 이 비율 초과면 큰 점프(경량·고립) → 천장을 상한 근처로 올려 늦게 증량(톱니 완화)
export const PATTERN_RECENT_N = 6     // 사용자 reps 패턴 판정에 쓰는 최근 세션 수
export const PATTERN_MIN_SESSIONS = 3 // 패턴 판정 최소 표본(그 미만이면 패턴 없음)

// ── 디트레이닝 (보수적 기본값: 보고서 D-2, 정확 %는 미검증) ──
export const DETRAIN_GRACE_DAYS = 21 // 이 일수 이하면 감량 없음(근력 ~3주 유지)
export const DETRAIN_PER_WEEK = 0.025 // 임계 후 주당 감량 비율
export const DETRAIN_MAX = 0.2 // 최대 감량 캡(−20%)

// ── 신체정보 기반 거친 추정 (스펙 외 확장, 미검증 휴리스틱) ──
// 부위별 1RM ≈ 체중 × 배수. 성별 구분, '선택안함'=neutral(보수적).
export const BODY_MULT: Record<Muscle, Record<SexKey, number>> = {
  가슴: { male: 0.75, female: 0.45, neutral: 0.55 },
  등: { male: 0.7, female: 0.42, neutral: 0.52 },
  어깨: { male: 0.5, female: 0.3, neutral: 0.38 },
  이두: { male: 0.3, female: 0.18, neutral: 0.22 },
  삼두: { male: 0.35, female: 0.2, neutral: 0.26 },
  하체: { male: 1.1, female: 0.7, neutral: 0.85 },
  // 복근은 대부분 맨몸이라 무게 추정을 거의 안 탐(케이블 크런치 등 예외용 보수값)
  복근: { male: 0.3, female: 0.18, neutral: 0.22 },
}
// 골격근량 보정: (골격근/체중) 비율이 기준보다 높으면 약간 상향(±SMM_MAX_ADJ 캡)
export const SMM_REF_RATIO: Record<SexKey, number> = { male: 0.45, female: 0.36, neutral: 0.4 }
export const SMM_SENSITIVITY = 2.0
export const SMM_MAX_ADJ = 0.1 // ±10%

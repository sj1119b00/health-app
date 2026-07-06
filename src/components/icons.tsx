// FitMate 전용 라인 아이콘 세트 — 탭바 아이콘과 같은 언어(스트로크 2, 라운드 캡, currentColor).
// 설정 행 등에서 이모지 대신 쓴다. 색은 부모의 color로 정한다.

function Svg({ children, size = 18 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  )
}

/** 훈련 목표(과녁) */
export function TargetIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="12" r="8.2" />
      <circle cx="12" cy="12" r="3.6" />
      <circle cx="12" cy="12" r="0.4" fill="currentColor" />
    </Svg>
  )
}

/** 기본 휴식 시간(스톱워치) */
export function StopwatchIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="13.5" r="7.2" />
      <path d="M12 10.2v3.3l2.4 1.6" />
      <path d="M9.8 3.5h4.4" />
    </Svg>
  )
}

/** 무게·횟수 추천(덤벨 — 탭바 루틴 아이콘과 동일 형태) */
export function DumbbellIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11" />
    </Svg>
  )
}

/** 체성분(체중계) */
export function ScaleIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M8.3 10.2a5 5 0 0 1 7.4 0" />
      <path d="M12 9.6l1.6-1.9" />
    </Svg>
  )
}

/** 신체정보(사람) */
export function PersonIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="7.8" r="3.6" />
      <path d="M5.2 20c.9-3.7 3.6-5.7 6.8-5.7s5.9 2 6.8 5.7" />
    </Svg>
  )
}

/** 데이터 내보내기(트레이에서 위로) */
export function ExportIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 14V4.5" />
      <path d="M8.5 8 12 4.5 15.5 8" />
      <path d="M4.5 14.5v2.8A2.7 2.7 0 0 0 7.2 20h9.6a2.7 2.7 0 0 0 2.7-2.7v-2.8" />
    </Svg>
  )
}

/** 데이터 불러오기(트레이로 아래로) */
export function ImportIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 4.5V14" />
      <path d="M8.5 10.5 12 14l3.5-3.5" />
      <path d="M4.5 14.5v2.8A2.7 2.7 0 0 0 7.2 20h9.6a2.7 2.7 0 0 0 2.7-2.7v-2.8" />
    </Svg>
  )
}

/** 완전 새로고침(순환 화살표) */
export function RefreshIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M4.6 12a7.4 7.4 0 0 1 12.7-5.2L19.5 9" />
      <path d="M19.5 4.6V9H15" />
      <path d="M19.4 12a7.4 7.4 0 0 1-12.7 5.2L4.5 15" />
      <path d="M4.5 19.4V15H9" />
    </Svg>
  )
}

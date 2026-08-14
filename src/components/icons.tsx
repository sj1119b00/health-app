// GritSet 전용 라인 아이콘 세트 — 탭바 아이콘과 같은 언어(스트로크 2, 라운드 캡, currentColor).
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

/** 추천(별) */
export function StarIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 3.6l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z" />
    </Svg>
  )
}

/** 사진(카메라) */
export function CameraIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M4.5 7.5h3l1.5-2.2h6L16.5 7.5h3A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5V9a1.5 1.5 0 0 1 1.5-1.5z" />
      <circle cx="12" cy="13" r="3.4" />
    </Svg>
  )
}

/** 루틴 목록(클립보드) */
export function ClipboardIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="5.5" y="5" width="13" height="16" rx="2.4" />
      <path d="M9.2 5a2.8 2.8 0 0 1 5.6 0" />
      <path d="M9 11h6M9 15h6" />
    </Svg>
  )
}

/** 통계(막대 차트) */
export function ChartBarsIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M4.5 20.5h15" />
      <path d="M7.5 20V13M12 20V7.5M16.5 20v-9.5" />
    </Svg>
  )
}

/** 연속(불꽃) */
export function FlameIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 3.8c.6 2.8-1.4 4.4-2.7 6C8 11.4 7 13 7 15a5 5 0 0 0 10 0c0-2.6-1.3-4.3-2.5-6-.9-1.3-1.9-2.9-2.5-5.2z" />
      <path d="M12 20.5a2.8 2.8 0 0 1-2.8-2.8c0-1.5 1.3-2.5 2.8-4 1.5 1.5 2.8 2.5 2.8 4A2.8 2.8 0 0 1 12 20.5z" />
    </Svg>
  )
}

/** 추이(우상향 선) */
export function TrendUpIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M4 17.5l5-5 3.5 3.5L20 9.5" />
      <path d="M15.5 9.5H20V14" />
    </Svg>
  )
}

/** 자동 저장(방패) */
export function ShieldIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </Svg>
  )
}

/** 구글 드라이브 백업(구름) */
export function CloudIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M17.5 18a4.5 4.5 0 0 0 .4-9 6 6 0 0 0-11.6 1.6A4 4 0 0 0 7 18h10.5z" />
    </Svg>
  )
}

/** 언어(지구본) */
export function GlobeIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17-2.5-2.6-2.5-14.4 0-17Z" />
    </Svg>
  )
}

/** 무게 단위(저울) */
export function WeightUnitIcon({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
      <path d="M12 12l3-3.5M12 12a4.5 4.5 0 0 0-4.5 4.5h9A4.5 4.5 0 0 0 12 12Z" />
    </Svg>
  )
}

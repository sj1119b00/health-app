import NumberField from './NumberField'

interface Props {
  value: number
  onChange: (n: number) => void
  /** − / ＋ 한 번에 바뀌는 양 (무게 2.5, 횟수·세트 1 등) */
  step?: number
  min?: number
  decimal?: boolean
  /** 가운데 숫자 뒤에 붙는 단위 (kg, 회 …) */
  unit?: string
  /** 값이 0(미설정)일 때 가운데에 흐리게 보일 안내 문구 (예: "미입력") */
  placeholder?: string
  /** 폭을 넓혀야 할 때 .stepper에 더할 클래스 (예: "wide") */
  className?: string
  ariaLabel?: string
}

/** 디자인의 "− 값 +" 컨트롤. 가운데 숫자는 그대로 직접 입력도 된다. */
export default function Stepper({ value, onChange, step = 1, min = 0, decimal, unit, placeholder, className, ariaLabel }: Props) {
  // 2.5 같은 소수 step에서 부동소수점 오차를 정리한다.
  const round = (n: number) => Math.round(n * 100) / 100
  return (
    <div className={`stepper${className ? ` ${className}` : ''}`}>
      <button type="button" aria-label={ariaLabel ? `${ariaLabel} 줄이기` : '줄이기'}
        onClick={() => onChange(round(Math.max(min, value - step)))}>−</button>
      <NumberField decimal={decimal} placeholder={placeholder} value={value} onChange={(n) => onChange(round(n))} ariaLabel={ariaLabel} />
      {unit && <span className="st-unit">{unit}</span>}
      <button type="button" aria-label={ariaLabel ? `${ariaLabel} 늘리기` : '늘리기'}
        onClick={() => onChange(round(value + step))}>＋</button>
    </div>
  )
}

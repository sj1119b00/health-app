interface Props {
  value: number
  onChange: (n: number) => void
  placeholder?: string
  decimal?: boolean
  ariaLabel?: string
}

// 숫자 입력 전용. value가 0이면 빈칸으로 보여줘서 "0이 안 지워지고 04가 되는" 문제를 없앤다.
// 포커스 시 전체 선택 → 타이핑하면 바로 교체된다.
export default function NumberField({ value, onChange, placeholder = '0', decimal, ariaLabel }: Props) {
  return (
    <input
      type="number"
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value === 0 ? '' : value}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      onFocus={(e) => e.currentTarget.select()}
    />
  )
}

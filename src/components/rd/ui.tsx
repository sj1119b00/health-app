import { type ReactNode } from 'react'
import './ui.css'

/** AI 상태 칩 하나로 여러 상태(캔버스 Motion.dc.html "상태 칩 하나로 다섯 상태") */
export type ChipKind = 'off' | 'wait' | 'slow' | 'ok' | 'fail' | 'busy'
export function StatusChip({ kind, label, className = '' }: { kind: ChipKind; label: string; className?: string }) {
  return (
    <span role="status" className={`rd-chip ${kind} nw ${className}`}>
      <span className={`rd-chip-dot${kind === 'wait' || kind === 'busy' ? ' m-dpulse' : ''}`} />{label}
    </span>
  )
}

/** 손잡이가 탄력 있게 미끄러지는 세그먼트 탭(기록 보기·기간·제안 종류) */
export function SegTabs({ items, value, onChange, label, height = 40 }: { items: string[]; value: number; onChange: (i: number) => void; label: string; height?: number }) {
  const n = items.length
  return (
    <div className="rd-seg" role="tablist" aria-label={label} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      <span className="rd-seg-thumb m-thumb" aria-hidden style={{ width: `calc((100% - 8px) / ${n})`, height, transform: `translateX(${value * 100}%)` }} />
      {items.map((l, i) => (
        <button key={l} type="button" role="tab" aria-selected={value === i} className={`rd-seg-btn${value === i ? ' on' : ''}`} style={{ height }}
          onClick={() => { if (i !== value) onChange(i) }}>{l}</button>
      ))}
    </div>
  )
}

/** 손잡이가 탄력 있게 움직이는 스위치 */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      className={`rd-switch m-track${checked ? ' on' : ''}`} onClick={() => onChange(!checked)}>
      <span className="rd-knob m-knob" />
    </button>
  )
}

/** 아래에서 튀어 오르는 시트(배경 누르면 닫힘) */
export function Sheet({ closing, onClose, label, children, className = '', maxHeight }: { closing?: boolean; onClose: () => void; label: string; children: ReactNode; className?: string; maxHeight?: string }) {
  return (
    <div className="rd-sheet-wrap">
      <div className={`rd-sheet-back ${closing ? 'm-back-out' : 'm-back-in'}`} onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={label} className={`rd-sheet ${closing ? 'm-sheet-down' : 'm-sheet-up'} ${className}`} style={maxHeight ? { maxHeight } : undefined}>
        <span className="rd-sheet-handle" aria-hidden />
        {children}
      </div>
    </div>
  )
}

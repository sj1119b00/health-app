// 루틴 영역 리디자인 아이콘(캔버스 App.dc.html·AICoach.dc.html의 선 아이콘 그대로). 색은 부모 color.
const S = ({ size, w = 2.4, children }: { size: number; w?: number; children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
)
export const ChevIcon = ({ size = 16, w = 2.4 }: { size?: number; w?: number }) => <S size={size} w={w}><path d="M9 5l7 7-7 7" /></S>
export const BackIcon = ({ size = 20 }: { size?: number }) => <S size={size} w={2.4}><path d="M15 5l-7 7 7 7" /></S>
export const CloseIcon = ({ size = 20 }: { size?: number }) => <S size={size} w={2.2}><path d="M6 6l12 12M18 6L6 18" /></S>
export const PlusIcon = ({ size = 16 }: { size?: number }) => <S size={size} w={3}><path d="M12 5v14M5 12h14" /></S>
export const CheckIcon = ({ size = 14 }: { size?: number }) => <S size={size} w={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></S>
export const AlertIcon = ({ size = 20 }: { size?: number }) => <S size={size} w={2.2}><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></S>
export const PlayIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5z" /></svg>
)

/** 전체 화면 상단(캔버스 AICoach.dc.html 머리줄과 같은 틀): 44px 뒤로 · 한 줄 제목 · 오른쪽 자리 */
export function PageTop({ title, onBack, backLabel, right }: { title: string; onBack: () => void; backLabel: string; right?: React.ReactNode }) {
  return (
    <div className="rdo-top">
      <button type="button" className="rdo-icon m-press" aria-label={backLabel} onClick={onBack}><BackIcon /></button>
      <h1 className="ell">{title}</h1>
      {right ?? <span />}
    </div>
  )
}

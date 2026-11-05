import { t, type MsgKey } from '../../i18n'
import { LOADER_COUNT } from './loaderPick'
import './loader.css'

const F = 'Pretendard, -apple-system, sans-serif'

/** AI 대기 로딩 15종(캔버스 Loader.dc.html). 진행률을 흉내 내지 않는 순수 장식 — 실제 경과 초는 부르는 쪽이 따로 보여 준다. */
export function Loader({ kind }: { kind: number }) {
  const k = Math.max(0, Math.min(LOADER_COUNT - 1, Math.round(kind)))
  return (
    <div className="rd-loader" data-kind={k}>
      <svg viewBox="0 0 320 180" width="100%" height="190" role="img" aria-label={t(`rd.loaderAria.${k}` as MsgKey)}>
        {k === 0 && <g>
          <ellipse className="l0s" cx="160" cy="160" rx="118" ry="5" fill="#3b82f6" fillOpacity=".25" />
          <g className="l0l">
            <rect x="26" y="83" width="268" height="7" rx="3.5" fill="#e2e8f0" />
            <rect x="110" y="74" width="7" height="25" rx="2" fill="#e2e8f0" /><rect x="203" y="74" width="7" height="25" rx="2" fill="#e2e8f0" />
            {[[94, 39, 13, 95, 0, -170], [79, 50, 12, 73, 160, -170], [65, 61, 11, 51, 320, -170], [213, 39, 13, 95, 0, 170], [229, 50, 12, 73, 160, 170], [244, 61, 11, 51, 320, 170]].map(([x, y, w, h, d, fx]) => (
              <rect key={`${x}`} className="l0p" style={{ ['--fx' as string]: `${fx}px`, animationDelay: `${d}ms` }} x={x} y={y} width={w} height={h} rx="3" fill="#1e293b" stroke="#3b82f6" strokeWidth="2" />
            ))}
          </g>
        </g>}
        {k === 1 && <g>
          <path d="M200 130 A80 80 0 0 0 98 54" fill="none" stroke="#3b82f6" strokeOpacity=".3" strokeWidth="2" strokeDasharray="4 6" />
          <line x1="120" y1="40" x2="120" y2="130" stroke="#e2e8f0" strokeWidth="10" strokeLinecap="round" />
          <g className="l1a">
            <line x1="120" y1="130" x2="196" y2="130" stroke="#e2e8f0" strokeWidth="9" strokeLinecap="round" />
            <rect x="198" y="126" width="34" height="8" rx="3" fill="#e2e8f0" />
            <rect x="196" y="108" width="12" height="44" rx="4" fill="#3b82f6" />
            <rect x="222" y="108" width="12" height="44" rx="4" fill="#3b82f6" />
          </g>
          <circle cx="120" cy="130" r="8" fill="#0f172a" stroke="#3b82f6" strokeWidth="3" />
        </g>}
        {k === 2 && <g>
          <path d="M80 92 A100 100 0 0 0 240 92" fill="none" stroke="#3b82f6" strokeOpacity=".3" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" />
          <circle cx="160" cy="26" r="6" fill="#e2e8f0" />
          <g className="l2s">
            <line x1="160" y1="26" x2="160" y2="104" stroke="#e2e8f0" strokeWidth="4" />
            <path d="M146 112 Q160 88 174 112" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
            <circle cx="160" cy="130" r="24" fill="#3b82f6" />
            <rect x="150" y="128" width="20" height="5" rx="2" fill="#0f172a" fillOpacity=".4" />
          </g>
        </g>}
        {k === 3 && <g>
          <path d="M0 96 L70 96 L84 96 L94 50 L106 144 L116 76 L126 96 L170 96 L184 96 L194 50 L206 144 L216 76 L226 96 L320 96" fill="none" stroke="#334155" strokeWidth="3" strokeLinejoin="round" />
          <path className="l3r" pathLength={100} strokeDasharray="28 72" d="M0 96 L70 96 L84 96 L94 50 L106 144 L116 76 L126 96 L170 96 L184 96 L194 50 L206 144 L216 76 L226 96 L320 96" fill="none" stroke="#3b82f6" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
          <circle className="l3b" cx="292" cy="40" r="7" fill="#3b82f6" />
          <text x="270" y="74" fill="#e2e8f0" fontFamily={F} fontWeight="800" fontSize="22">BPM</text>
        </g>}
        {k === 4 && <g>
          <circle className="l4a" cx="160" cy="90" r="76" fill="none" stroke="#3b82f6" strokeWidth="4" strokeDasharray="60 418" strokeLinecap="round" />
          <g className="l4p">
            <circle cx="160" cy="90" r="62" fill="#1e293b" stroke="#e2e8f0" strokeWidth="3" />
            <circle cx="160" cy="90" r="46" fill="none" stroke="#475569" strokeWidth="2" />
            <circle cx="160" cy="90" r="11" fill="#0f172a" stroke="#e2e8f0" strokeWidth="3" />
            <text x="160" y="58" textAnchor="middle" fill="#3b82f6" fontFamily={F} fontWeight="800" fontSize="16">20 KG</text>
            <text x="160" y="134" textAnchor="middle" fill="#e2e8f0" fontFamily={F} fontWeight="700" fontSize="11">GRITSET</text>
          </g>
        </g>}
        {k === 5 && <g>
          <rect x="150" y="18" width="20" height="12" rx="3" fill="#e2e8f0" />
          <circle cx="160" cy="98" r="62" fill="#1e293b" stroke="#e2e8f0" strokeWidth="3" />
          <circle cx="160" cy="98" r="52" fill="none" stroke="#64748b" strokeWidth="7" strokeDasharray="2 25.2" />
          <circle className="l5a" cx="160" cy="98" r="56" fill="none" stroke="#3b82f6" strokeWidth="4" strokeDasharray="352" transform="rotate(-90 160 98)" />
          <line className="l5h" x1="160" y1="98" x2="160" y2="52" stroke="#3b82f6" strokeWidth="4" strokeLinecap="round" />
          <circle cx="160" cy="98" r="6" fill="#e2e8f0" />
        </g>}
        {k === 6 && <g>
          <defs><clipPath id="rd-l6clip"><rect x="80" y="30" width="160" height="80" /></clipPath></defs>
          <text x="160" y="148" textAnchor="middle" fill="#94a3b8" fontFamily={F} fontWeight="700" fontSize="16" letterSpacing="4">REPS</text>
          <g clipPath="url(#rd-l6clip)">
            <g className="l6c" fontFamily={F} fontWeight="900" fontSize="84" fill="#e2e8f0" textAnchor="middle">
              {Array.from({ length: 10 }, (_, i) => <text key={i} x="160" y={102 + i * 80} fill={i >= 8 ? '#3b82f6' : undefined}>{i + 1}</text>)}
            </g>
          </g>
          <line x1="96" y1="122" x2="224" y2="122" stroke="#3b82f6" strokeWidth="3" />
        </g>}
        {k === 7 && <g>
          <ellipse cx="160" cy="160" rx="40" ry="4" fill="#3b82f6" fillOpacity=".25" />
          <g className="l7j"><circle cx="160" cy="92" r="16" fill="#e2e8f0" /><rect x="148" y="112" width="24" height="34" rx="10" fill="#e2e8f0" /></g>
          <g className="l7r"><path d="M100 104 Q160 196 220 104" fill="none" stroke="#3b82f6" strokeWidth="4" strokeLinecap="round" /></g>
          <rect x="92" y="96" width="10" height="20" rx="4" fill="#e2e8f0" /><rect x="218" y="96" width="10" height="20" rx="4" fill="#e2e8f0" />
        </g>}
        {k === 8 && <g>
          <line x1="150" y1="20" x2="150" y2="160" stroke="#334155" strokeWidth="2" strokeDasharray="4 6" />
          <path d="M150 28 Q162 64 160 100 Q158 70 150 28" fill="none" stroke="#3b82f6" strokeOpacity=".45" strokeWidth="3" />
          <g className="l8d"><circle cx="150" cy="30" r="22" fill="#1e293b" stroke="#e2e8f0" strokeWidth="3" /><circle cx="150" cy="30" r="6" fill="#3b82f6" /></g>
          <text x="210" y="60" fill="#94a3b8" fontFamily={F} fontWeight="700" fontSize="13" letterSpacing="2">BAR PATH</text>
        </g>}
        {k === 9 && <g>
          <line x1="60" y1="150" x2="260" y2="150" stroke="#334155" strokeWidth="2" />
          {[72, 100, 128, 156, 184, 212, 240].map((x, i) => (
            <rect key={x} className="l9b" style={{ animationDelay: `${i * 120}ms` }} x={x} y="40" width="18" height="108" rx="5" fill={i === 3 ? '#3b82f6' : '#e2e8f0'} />
          ))}
        </g>}
        {k === 10 && <g>
          <rect x="40" y="30" width="240" height="120" rx="60" fill="none" stroke="#334155" strokeWidth="14" />
          <rect x="58" y="48" width="204" height="84" rx="42" fill="none" stroke="#1e293b" strokeWidth="10" />
          <rect className="l10r" pathLength={100} strokeDasharray="10 90" x="40" y="30" width="240" height="120" rx="60" fill="none" stroke="#3b82f6" strokeWidth="14" strokeLinecap="round" />
          <rect className="l10r2" pathLength={100} strokeDasharray="6 94" x="58" y="48" width="204" height="84" rx="42" fill="none" stroke="#e2e8f0" strokeWidth="10" strokeLinecap="round" />
          <text x="160" y="97" textAnchor="middle" fill="#e2e8f0" fontFamily={F} fontWeight="800" fontSize="20">LAP</text>
        </g>}
        {k === 11 && <g>
          <rect x="156" y="20" width="8" height="142" rx="3" fill="#475569" />
          {[[90, 146, 140], [100, 126, 120], [110, 106, 100], [120, 86, 80], [132, 66, 56]].map(([x, y, w], i) => (
            <rect key={y} className="l11p" style={{ animationDelay: `${i * 220}ms` }} x={x} y={y} width={w} height="16" rx="5" fill={i % 2 ? '#e2e8f0' : '#3b82f6'} />
          ))}
        </g>}
        {k === 12 && <g>
          <circle className="l12w" cx="160" cy="90" r="22" fill="none" stroke="#3b82f6" strokeWidth="3" />
          <circle className="l12w" style={{ animationDelay: '700ms' }} cx="160" cy="90" r="22" fill="none" stroke="#3b82f6" strokeWidth="3" />
          <circle className="l12w" style={{ animationDelay: '1400ms' }} cx="160" cy="90" r="22" fill="none" stroke="#e2e8f0" strokeWidth="2" />
          <g className="l12c"><circle cx="160" cy="90" r="26" fill="#3b82f6" /><circle cx="160" cy="90" r="7" fill="#0f172a" /></g>
        </g>}
        {k === 13 && <g>
          <rect x="70" y="118" width="170" height="12" rx="5" fill="#475569" />
          <rect x="88" y="130" width="8" height="30" fill="#475569" /><rect x="214" y="130" width="8" height="30" fill="#475569" />
          <circle cx="96" cy="104" r="13" fill="#e2e8f0" />
          <line x1="112" y1="108" x2="214" y2="110" stroke="#e2e8f0" strokeWidth="16" strokeLinecap="round" />
          <line className="l13a" x1="130" y1="104" x2="130" y2="62" stroke="#e2e8f0" strokeWidth="8" strokeLinecap="round" />
          <g className="l13b"><circle cx="130" cy="52" r="28" fill="#1e293b" stroke="#3b82f6" strokeWidth="4" /><circle cx="130" cy="52" r="6" fill="#e2e8f0" /></g>
        </g>}
        {k === 14 && <g>
          <g className="l14a"><path d="M160 22 C190 62 214 90 206 120 C200 142 182 152 160 152 C138 152 120 142 114 120 C108 96 128 84 136 60 C142 84 152 88 156 92 C162 72 158 46 160 22 Z" fill="#ea580c" /></g>
          <g className="l14b"><path d="M160 74 C176 96 188 110 184 128 C180 142 170 150 160 150 C150 150 140 142 137 130 C134 116 144 106 150 94 C152 106 156 110 160 112 C164 100 162 88 160 74 Z" fill="#fdba74" /></g>
          <path d="M160 116 C168 126 172 134 170 142 C168 148 164 150 160 150 C156 150 152 148 150 142 C149 134 154 126 160 116 Z" fill="#FFFFFF" />
          <circle className="l14e" cx="130" cy="110" r="3" fill="#ea580c" />
          <circle className="l14e" style={{ animationDelay: '500ms' }} cx="190" cy="100" r="2.5" fill="#ea580c" />
          <circle className="l14e" style={{ animationDelay: '1000ms' }} cx="172" cy="80" r="2" fill="#fdba74" />
        </g>}
      </svg>
    </div>
  )
}

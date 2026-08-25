# 점진 과부하 무게처방 — 형식화된 공식 문헌 census (딥리서치 종합본)

- **조사일**: 2026-06-30
- **방법**: 5-에이전트 병렬 문헌조사(각 WebSearch/WebFetch로 1차문헌 정독) → 종합. 별도로 선행 5-에이전트 *설계* 검증(2026-06-30, 부록 C of 설계문서)이 있음.
- **목적**: FitMate 무게추천 재설계(v2.1)를 **기존에 형식화·출판된 표준 공식과 대조 검증**. 채택할 검증 공식이 있는지, 우리가 표준을 무시·재발명하는지 판정.
- **관련 문서**: 설계 `docs/superpowers/specs/2026-06-29-unified-progression-formula-design.md`(부록 C=설계검증, 부록 D=본 census 요약), 과학상수 `docs/research/2026-06-11-strength-science-formulas.md`.

---

## 0. 핵심 결론 (3대 판정)

**(a) "기록만으로 다음 무게를 정하는 단일·검증된 통합 공식"은 학계에 존재하지 않는다 — NO.**
과학은 **규칙·범위**만 제공한다(2-for-2, ACSM 2–10%, 주≥10세트, Nuzzo reps↔%1RM). 이를 하나의 검증된 방정식으로 묶은 논문은 없다. 어떤 앱의 단일 공식도 "검증된 방정식 재현"이 아니라 "휴리스틱의 운영화"다. (→ v1의 R=k·m·c가 깨진 근본 이유: 존재하지 않는 통합공식을 발명하려 함.)

**(b) 폰앱(최소입력·초보·iOS PWA) 구현가능 형식모델 = reps 기반 자가조절(더블프로그레션) 단 하나.**
VBT(속도계 필수)·Banister/FFM(ill-conditioned 식별불가)·ACWR(통계적 반박)·HRV(iOS 백그라운드 불가)·ML(소표본 미검증)·sRPE(모니터링지표지 처방 아님) 전부 탈락. 3중 제약의 논리적 귀결.

**(c) FitMate v2.1(엔진 단일권위 + 신체신호 조언화)은 정당하다 — 과소설계 아님.**
대체할 더 나은 형식모델이 존재하지 않으므로(a·b), 이는 "근거가 허용하는 정확한 상한". 신체신호를 무게 권위 없는 조언으로 둔 것은 근거수준(규칙·범위)과 권위수준을 일치시킨 정직한 설계.

**역설(중요)**: 가장 엄격한 풀링(Hickmott 2022)에서 자가조절 vs 단순 고정% 처방이 **근력 무차별(MD 2.07kg, p=0.09)** → 단순 더블프로그레션으로 과학적으로 충분. 정교함을 더 욕심낼 근거가 오히려 약하다.

---

## 1. 점진과부하·자가조절 형식화 (조사 ①)

| 항목 | 식/표 요약 | 출처 | 검증수준 | 폰앱 |
|---|---|---|---|---|
| NSCA 2-for-2 | 목표 reps+2를 2세션 연속 → 증량 2.5~10% | Baechle & Earle, *Essentials of S&C* | 교과서 합의 | 매우높음 |
| 더블 프로그레션 | rep범위 상한 도달 → +무게 후 하한 리셋 | 코칭 관행(Calvert 1911~) | 관행(형식정의 부재) | 매우높음 |
| ACSM 2–10% | 목표 1–2회 초과를 2연속 → 2–10% 증량(소근육 저%) | ACSM Position Stand 2009, DOI 10.1249/MSS.0b013e3181915670 | 포지션스탠드 합의 | 매우높음 |
| APRE (DAPRE) | set3 실패 reps로 set4·차기 무게 ±5~15lb 조정표 | Mann 2010 *JSCR* 24(7), PMID 20543732; Knight 1979 | 비무작위 비교 n=23 (중간) | 높음 |
| RIR-RPE | RPE↔RIR 매핑, 목표RPE 0.5당 ±2% 부하조정 | Zourdos 2016 *JSCR* 30(1):267, PMID 26049792; Helms 2018 | 타당도연구+소RCT | 높음(입력필요) |
| VBT 속도손실 | %1RM↔평속 회귀 R²=0.98; VL≤25%→근력, >25%→비대 | González-Badillo 2010 PMID 20180176; Pareja-Blanco 2017 | RCT+메타분석(최강) | **낮음(센서필수)** |

**APRE set4 조정표(Mann 2010, lbs)** — 6RM 예: set3 0–2회→−5~10 / 3–4회→−0~5 / 5–7회→유지 / 8–12회→+5~10 / 13회+→+10~15. 차기세션은 set4 reps로 같은 표 적용.

**핵심**: 숫자까지 RCT 검증된 형식화는 **VBT·부분적 RIR-RPE뿐**. 증량규칙(2-for-2·ACSM·더블프로그레션)은 **출판된 합의·관행이지 검증된 공식이 아님**.

---

## 2. 부하·피로 형식모델 (조사 ②) — 전부 "다음 무게 처방" 불가

| 모델 | 수식 | 출처 | 검증/한계 | 웨이트+폰 |
|---|---|---|---|---|
| sRPE | RPE(CR-10)×세션분 | Foster 2001 *JSCR* 15(1):109; Day&McGuigan 2004 PMID 15142026(ICC 0.88); Sweet 2004(ICC 0.95) | 부하 **모니터링** 검증 | 모니터링만, 처방 아님 |
| Monotony/Strain | Mono=주평균/SD, Strain=주총×Mono | Foster 1998 PMID 9662690 | 관찰적, 인과 약함 | 대시보드 알림 |
| ACWR | 급성(7일)/만성(28일) | Gabbett 2016 BJSM 50:273 | **반박됨**(Lolli 2019 PMID 29101104 커플링; Impellizzeri 2020 IJSPP 15:907) | 비권장 |
| Banister FFM | p=p0+k1·Σe^(−Δ/τ1)−k2·Σe^(−Δ/τ2) | Banister 1975; Morton 1990 | **ill-conditioned**: Hellard 2006 PMID 16608765 τf CI 6–32주; Marchal 2025 Sci Rep 베이지안 수렴 1–4/10·피로항 p>0.40 | **불가(처방)** |
| TRIMP | 시간×HRr×지수가중 | Banister 1991; Edwards 1993 | 심박·지구력용 | 부적합 |

**τ는 검증된 보편상수 아님**: 흔히 인용되는 45/15일은 1990 러닝 1편 값, 원저 50/11과 제각각, 개인피팅 불안정·파라미터 상호상관으로 식별 무의미. **결론: 피로를 미분방정식으로 풀어 다음 kg을 처방하는 검증 모델 부재.**

---

## 3. 1RM·reps↔%1RM·볼륨 회귀식 (조사 ③)

**1RM 추정식**(W=무게, R=반복):
- Epley: `1RM=W(1+0.0333R)` · Brzycki: `W·36/(37−R)` · Wathan: `100W/(48.8+53.8e^(−0.075R))` · Mayhew: `100W/(52.2+41.9e^(−0.055R))`.
- 검증(LeSuer 1997 *JSCR* 11(4):211, n=67): r>0.95, **RTF≤10에서만 정확, 데드는 모든 식이 과소추정**(종목 일반화 안 됨). 지수형(Wathan/Mayhew)이 고반복서 안정.

**Nuzzo 2023 reps↔%1RM** (*Sports Med* 54:303, DOI 10.1007/s40279-023-01937-7, **269연구·7,289명**):
- 자연 3차 스플라인 + 개인간 SD. **종목별 분리**: 70% → 벤치 ~14회 / 레그프레스 ~19회. 80% → 9 / 13. 90% → 4 / 9.
- 전통표(70%=11)는 무거운 쪽 편향. **이 영역 가장 견고한 정량모델.**

**볼륨 dose-response**: Schoenfeld 2017(*JSS* 35(11):1073) ≈ **+0.37%/세트**; Pelland 2026(*Sports Med* 56:481, 67편·2,058명) **수확체감 곡선, 관측된 천장 없음**(단일상수 아님). 근력은 볼륨 의존 약함(Ralston 2017 ES~0.18).

**MEV/MAV/MRV(RP/Israetel)**: MV~6 / MEV~8–10 / MAV~12–20 / MRV~20+ 세트. **동료심사 검증 없는 코칭 휴리스틱** — Pelland 2026이 "비대 천장"을 뒷받침 못해 MRV 가정과 상충. 디트레이닝(3주 유지 후 가속, 8주 −7%)·MPS(24h +109%, 36h 종료)는 **닫힌 수식 부재**(구간 점추정).

---

## 4. 상용·오픈 앱 알고리즘 (조사 ④) — 공개+검증된 개인화공식 0

| 시스템 | 진행규칙 | 공개/검증 |
|---|---|---|
| 5/3/1 | 사이클당 고정증량(상체+5/하체+10lb), AMRAP 무관 | 공개/미검증 |
| Starting Strength·Texas | 성공=고정증량, 실패=디로드 후 재진행 | 공개/미검증 |
| StrongLifts 5x5 | **3연속 실패 → 10% 디로드** | 공개/미검증(경험칙) |
| GZCLP | **단계강등(5×3→6×2→10×1) 후 85% 재시작** | 공개/미검증 |
| RP / Juggernaut AI | 개인 데이터 자가조절 표방 | **블랙박스**(알고리즘·RCT 비공개) |
| Liftosaur(Liftoscript) | 진행로직 코드화(Epley·TM 내장) | **오픈소스**(검증대상 아님) |

**결론**: 명시적 if-then 규칙은 전부 "직전 ± 고정스텝 + 실패카운터 디로드", 상수에 임상근거 없음. **개인 데이터→다음무게 매핑이 공개+동료심사 검증된 사례는 없음.** 자가조절 메타(Hickmott 2022 PMC8762534): 자가조절 vs 고정% 근력 무차별(p=0.09).

---

## 5. 우리 v2.1 대조표 (조사 ⑤ 판정)

| v2.1 결정 | 판정 | 근거 |
|---|---|---|
| reps 엔진=무게 단일권위 | ✅ | 폰 유일 구현 + 자가조절 최선과 동급 |
| 신체신호=조언(무게 안 건드림) | ✅ | 근거수준=권위수준 일치 |
| c·τ·ACWR 폐기 | ✅ | 식별불가/반박/모니터링한정 |
| VOL_CAP(MRV) 폐기 | ✅ | MRV 미검증·Pelland와 상충 |
| sRPE v2.x 보류 | ✅ | 검증됐으나 처방모델 아님·초보 부정확 |
| 1RM 콜드스타트 처방 | ⚠️ 개선여지 | **Nuzzo 2023 종목별 표** 채택 후보 |

**스펙 인용오류 5건 적발→정정 완료**: ①Lin→Huang et al. 2025(J Exerc Sci Fit 23(4):360, PMC12336695) ②"93% 향상확률"→SUCRA 순위(스쿼트 한정), 자가조절 방법 간 무차별 ③sRPE 0.95=Sweet 2004(Day는 0.88) ④Pelland "MRV 미식별"→"천장 미관측" ⑤엔진=더블프로그레션(APRE 계열)≠NMA APRE 프로토콜·Plotkin 하체숙련 한정.

---

## 6. 후속 (선택)
1. **Nuzzo 종목별 reps↔%1RM**을 콜드스타트 처방(현 flat PRESCRIPTION 표)에 반영 검토 — 유일한 "채택할 검증 공식".
2. 검증 충분 → writing-plans(구현 계획).

## 주요 출처 (1차)
- 자가조절 NMA: Huang et al. 2025 *J Exerc Sci Fit* 23(4):360, PMC12336695 / Hickmott 2022 Sports Med Open 8:9, PMC8762534
- 점진/처방: ACSM 2009 PMID 19204579 · Mann 2010 PMID 20543732 · Zourdos 2016 PMID 26049792 · Helms 2018 Front Physiol 9:247 · Pareja-Blanco 2017 · González-Badillo 2010 PMID 20180176
- 1RM/reps: LeSuer 1997 *JSCR* 11(4):211 · Nuzzo 2023 *Sports Med* 54:303 DOI 10.1007/s40279-023-01937-7 PMC10933212
- 볼륨: Schoenfeld 2017 *JSS* 35(11):1073 PMID 27433992 · Pelland 2026 *Sports Med* 56:481 PMID 41343037 · Ralston 2017 PMID 28755103 · RP/Israetel(휴리스틱)
- 피로모델: Foster 2001/1998 · Day&McGuigan 2004 PMID 15142026 · Sweet 2004 · Banister 1975/Morton 1990 · Hellard 2006 PMID 16608765 · Marchal 2025 Sci Rep · Imbach 2022 PMC8894528 · Lolli 2019 PMID 29101104 · Impellizzeri 2020 IJSPP 15:907
- 앱: 5/3/1·StrongLifts·GZCLP(thefitness.wiki) · RP rpstrength.com · Juggernaut AI · Liftosaur github.com/astashov/liftosaur
- 회복/등가: MacDougall 1995 PMID 8563679 · Phillips 1997 · Plotkin 2022 PeerJ 10:e14142 PMID 36213501 · Grgic 2018 PMID 29470825 · Schoenfeld 2019

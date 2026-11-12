# Camera-Based AI Form Checking and AI in Connected Home-Gym Hardware (census as of Nov 2026)

Scope note: product-by-product census of computer-vision (CV) form feedback and AI in connected strength/cardio hardware, plus phone-camera form-check apps, digital PT, and LLM vision usage. Wearables, endurance apps, nutrition and pure logging apps are excluded (covered elsewhere). Dates marked "historical" predate 2026. Search coverage of Reddit/app-store threads was poor (searches returned no usable Reddit threads), so "user reception" relies mostly on hands-on reviewer reports; this is flagged under Gaps.

---

## Q1. Product census — what the AI does, launch dates, pricing, accuracy, reception

### Takeaway
Real-time CV form feedback + rep counting is now standard on premium connected strength hardware (Tonal 2 Smart View, Peloton IQ on Cross Training "Plus" models, Tempo's 3D ToF sensor), with auto-weight suggestions ("go heavier/lighter") as the most concrete AI action. Reviewers consistently describe it as "useful but imperfect": dependable rep counting with occasional misses/overcounts, form cues that catch gross errors (pace, posture, shallow reps) but miss subtle positioning, and no coverage for yoga/pilates on Peloton. Standalone phone/webcam CV apps (Kemtai, Zenia, Gymscore, Ochy) rest mostly on vendor-claimed accuracy with no independent validation.

### Cited Findings

**Peloton (Guide → Peloton IQ)**
- Peloton stopped selling the Peloton Guide (its TV-attached CV camera) on July 30, 2025; existing owners remain supported (historical) — [PeloBuddy / search summary of Peloton announcements](https://www.pelobuddy.com/cross-training-announcement); [Tom's Guide Guide review (historical)](https://www.tomsguide.com/reviews/peloton-guide-review)
- Peloton IQ launched October 1, 2025 as an AI + computer-vision system "retooled" from Guide; IQ software reaches older equipment via update, but the most advanced CV features (rep counting, form feedback, voice control) are on the new Cross Training "Plus" line (Bike+, Tread+, Row+) with a built-in camera — [Business Wire (Peloton, Oct 1 2025)](https://www.businesswire.com/news/home/20251001824619/en); [TechRadar](https://www.techradar.com/health-fitness/exercise-equipment/peloton-revamps-loads-of-its-fitness-equipment-introduces-an-ai-powered-coaching-features-and-of-course-hikes-prices)
- Relaunch came with price rises: All-Access $44 → $49.99/mo; App+ $24 → $28.99; App One $12.99 → $15.99; Tread+ $6,695 (+$700); effective-date reporting differs between outlets (immediate vs. first billing on/after Oct 31) — [The Clip Out](https://theclipout.com/membership-price-adjustments-what-you-need-to-know/); [Retail Dive](https://retaildive.com/news/peloton-raises-membership-pricing-holidays/761567); [CBS News](https://www.cbsnews.com/news/peloton-ai-product-line-revamp/)
- Engadget (Aug 2026 review): Cross Training Bike+ $2,695 + mandatory ~$50/mo All-Access; camera gives real-time form feedback and rep counts in strength and core classes, counts down static holds; upgraded algorithms "rarely make mistakes in their guidance" vs. the older camera; movement tracking does not extend to yoga or pilates; IQ weekly plans described as pushy with little customization; camera sits in a rotating capsule, feed used only for coaching/rep counting, not streamed — [Engadget](https://www.engadget.com/2227813/peloton-cross-training-bike-plus-ai-tracking-camera-review/)
- Women's Health tester (certified trainer, 1 week): IQ "removed a significant amount of the guesswork"; prompted her to go heavier when reps stayed steady; form feedback caught pacing/control but missed smaller positioning adjustments; rep count once logged 12 for 10 done; no way to enter injuries/limitations — [The Clip Out summary of Women's Health & Fast Company](https://theclipout.com/peloton-iq-womens-health-fast-company-review/)
- Good Morning America's Becky Worley reportedly ranked Peloton IQ top among AI fitness tools, citing form-checking (secondhand via The Clip Out) — [The Clip Out](https://theclipout.com/peloton-iq-womens-health-fast-company-review/)
- Long-term review: rep counts sometimes missed, floor-based movements least consistent — [Steady Athlete](https://steadyathlete.com/peloton-cross-training-bike-plus-review/)
- Another reviewer says the tracker won't credit a shallow lunge (lower-quality blog source) — [Gimmie.ai](https://www.gimmie.ai/blog/peloton-iq-review-ai-coaching-features-is-it-worth-it)
- Investor commentary frames the AI relaunch as having "fell flat" commercially (opinion piece) — [Investing.com analysis](https://www.investing.com/analysis/peloton-ai-gamble-fell-flat-but-can-the-stock-still-recover-200668336)

**Tonal (Tonal 2, Smart View, Daily Lift)**
- Tonal 2 announced at CES, January 8, 2025: up to 250 lb, drop sets, improved AI coaching, "aero HIIT"; new camera that Tonal says analyzes 500 data points per second — [Business Wire (Jan 8 2025)](https://www.businesswire.com/news/home/20250108657893/en); [Connect the Watts](https://connectthewatts.com/2025/01/08/tonal-2-smart-home-gym-redefining-strength-training-at-ces-2025/); [Fitt Insider](https://insider.fitt.co/tonal-2-release/)
- Price: $4,295 + $59.95/mo membership (12-month minimum); the $59.95 rate dates from a Feb 2023 hike from $49 (historical) — [tonal.com](https://tonal.com/products/tonal); [PeloBuddy (2023 hike)](https://www.pelobuddy.com/tonal-increase-2023/); [Athletech News](https://athletechnews.com/tonal-raises-membership-cost-trainer-price/)
- Smart View: on Tonal 1 it used the phone camera; on Tonal 2 the built-in 120° full-body camera is primary, phone optional as second angle; lets you see yourself, get real-time cues, and review session video afterward — [Tonal blog: Smart View](https://tonal.com/blogs/all/tonal-smart-view); [Trail & Kale review](https://trailandkale.com/tonal-2-home-gym-review/)
- Reviewer: Smart View caught hunched shoulders / dropping chest, but did not flag when the tester did an entirely different exercise (narrow hamstring curl instead of wide biceps curl); hard to watch the screen mid-set so relied on post-workout video; camera feature optional — [Cybernews Tonal 2 review](https://cybernews.com/reviews/tonal-2-review/); [Forbes](https://www.forbes.com/sites/forbes-personal-shopper/article/tonal-2-review/)
- Daily Lift (2025): AI-generated daily workout adapting to recent data and recovery, "powered by Tonal Intelligence" — [Athletech News](https://athletechnews.com/tonal-daily-lift-ai-workouts/); [Engadget](https://www.engadget.com/home/smart-home/tonals-ai-created-workouts-will-adapt-to-your-daily-progress-170037100.html)
- Oct 2025: Tonal Pilates loops (pre-order Oct 14, rollout Nov 17, 2025) — [Business Wire via Mammoth Times](https://business.mammothtimes.com/mammothtimes/article/bizwire-2025-10-14-tonal-introduces-a-reimagined-pilates-experience-powered-by-personalized-resistance-and-guided-by-renowned-coach-kristin-mcgee)
- 2026: aggregator reports Tonal offering existing owners ~$1,000 off upgrading to Tonal 2 (secondary source, unverified); Tonal.com also shows a rental option ($279/mo after a free first month) — [search summary, CO/AI](https://getcoai.com/news/tonal-announces-ai-upgrades-to-its-smart-home-gym-at-ces-2025); [tonal.com servicing](https://tonal.com/products/servicing)

**Tempo (Studio, Move)**
- Tempo Studio uses 3D Time-of-Flight sensors for rep counting, form corrections, and weight recommendations — suggests heavier weight when form is good, lighter when the user swings; GGR testers: rep tracking "pretty dependable" with occasional missed reps, form critiques "pretty average," basic for advanced lifters but useful for beginners; optional squat rack may interfere with the sensors; needs ~6 ft clearance — [Garage Gym Reviews: Tempo Studio](https://www.garagegymreviews.com/tempo-studio-review)
- Pricing: Studio $2,495 (Starter list), Move just under $500 (often $395 on sale); membership $39/mo, unchanged — [GGR Tempo Studio](https://www.garagegymreviews.com/tempo-studio-review); [GGR Tempo Move](https://www.garagegymreviews.com/tempo-move-review); [Slickdeals](https://daily.slickdeals.net/health-beauty/tempo-at-home-workout-systems)
- July 2023 update (historical) added body-composition scanning, readiness score, HR-based rest, RPE/RIR logging, goal-based programming (initially Move only) — [GGR Tempo Studio](https://www.garagegymreviews.com/tempo-studio-review)
- No 2025–2026 company news (layoffs, funding) found for Tempo — [search returned only reviews](https://www.garagegymreviews.com/tempo-move-review)

**Speediance**
- Gym Monster 2 introduced 2024 (also VeloNix bike) — [Wikipedia: Speediance](https://en.wikipedia.org/wiki/Speediance_Life_Technology_Inc.)
- Sept 2026: Speediance repositioning "from a smart home gym to an AI-powered fitness company," with three AI capabilities (Votus, Oryn, Somni) under an experience layer "AEVIS" that can create workouts and push them to Gym Monster; AEVIS does not yet autonomously control resistance (on roadmap) — [PR Newswire](https://www.prnewswire.com/news-releases/speediance-maps-its-next-chapter-from-a-smart-home-gym-to-an-ai-powered-fitness-company-302887393.html)

**Vitruvian (V-Form Trainer / Trainer+)**
- 2025 report: company went quiet after founder Jon Gregory's exit, a short-lived interim CEO and loss of much staff; an engineer said it is "restructuring," not folding; company pledged continued Trainer+ support (apps, firmware, parts) — [Connect the Watts (Aug 2025)](https://connectthewatts.com/2025/08/08/vitruvian-trainer-resurfaces-with-update-after-a-year-of-silence/)
- 2026 GGR review still covers Trainer+; Echo Mode (eccentric-loading mode) expanded to all members — [GGR Vitruvian Trainer+](https://www.garagegymreviews.com/vitruvian-trainer-review)

**CLMBR and Ergatta (now Interactive Strength / TRNR)**
- CLMBR is owned by Interactive Strength (Nasdaq: TRNR); CLMBR Connected 02 listed on Rogue Fitness at $4,995 — [Newswire (TRNR)](https://www.newswire.com/news/trnrs-secures-placement-for-clmbr-on-rogue-fitness-expanding-access-to-new); [Rallies](https://rallies.ai/news/interactive-strength-adds-4995-clmbr-to-rogue-fitness-platform-boosting-dtc-reach)
- TRNR completed acquisition of Ergatta (game-based rower) March 11, 2026; Ergatta expected >$10M 2026 revenue at ~30% EBITDA margin; TRNR 2026 pro forma guidance >$30M; plans to bring Ergatta's gaming layer to Wattbike and CLMBR; TRNR claims 98.3% Ergatta retention (company claim) — [Newswire](https://www.newswire.com/news/trnr-completes-acquisition-of-ergatta-confirms-increased-2026-pro-forma-revenue); [Rallies](https://rallies.ai/news/interactive-strength-publishes-qa-on-ergattas-cash-generative-business-and-983-retention)
- TRNR FY2025 revenue $11.5M (+114%) — [Newswire](https://www.newswire.com/news/trnr-reports-record-full-year-2025-results-driven-by-114-revenue-growth)
- No CV/AI form-feedback feature found for CLMBR or Ergatta (their "smart" layer is gamification/metrics).

**Hydrow**
- May 2024 (historical): Hydrow took a majority stake in Speede Fitness, a free-standing connected strength machine with AI-powered cameras/sensors and claimed up to 2,000 lb resistance, aimed at athletes/B2B; CEO change around the deal — [Business Wire](https://businesswire.com/news/home/20240509535484/en/Hydrow-Acquires-Majority-Stake-in-Speede-Fitness); [TechCrunch](https://techcrunch.com/2024/05/09/rowing-company-hydrow-majority-stake-speede-fitness-ceo-steps-down)
- Sept 2025: Hydrow Arc Rower (strength + cardio), framed as following the Speede acquisition — [Business Wire](https://www.businesswire.com/news/home/20250916204390/en/Hydrow-Introduces-Hydrow-Arc-Rower)

**lululemon Studio / Mirror (discontinued)**
- lululemon stopped selling Mirror hardware (announced 2023 alongside a Peloton content partnership), continuing support for existing devices; ~$443M impairment tied to Mirror; it had reportedly sought buyers (including Hydrow) in 2023 (historical). Sources vary on whether end of sales is dated late 2023 or 2024 — [Retail Dive](https://www.retaildive.com/news/lululemon-discontinues-mirror-peloton-apparel-fitness-content-partnership/694995/); [Benzinga](https://www.benzinga.com/markets/equities/23/06/32981232/lululemon-struggles-to-find-buyer-for-mirror-despite-slashing-prices-report); [TipRanks](https://www.tipranks.com/news/lululemon-considers-offloading-mirror-approaches-hydrow)

**Phone/webcam CV fitness apps & SDKs**
- Kemtai: webcam/browser CV trainer with form feedback and rep counting; ~$19/mo (or ~$190/yr) in 2021–2023 coverage; current status unconfirmed (historical) — [Connect the Watts (2021)](https://connectthewatts.com/2021/05/12/kemtai-a-new-web-based-fitness-app-and-tempo-competitor/); [Laptop Mag](https://www.laptopmag.com/reviews/kemtai-adaptive-home-exercise-platform); [Bustle](https://www.bustle.com/wellness/kemtai-fitness-app-ai-virtual-trainer-review)
- Sency: B2B motion-tracking SDK (not consumer app); $99.99/mo fixed fee up to 100 users, then pay-as-you-go — [Sency pricing](https://www.sency.ai/pricing); [Sency](https://www.sency.ai/fitness-ai)
- Zenia (yoga): front-camera joint tracking with pose feedback; founder-cited 95% recognition accuracy; early pricing $14.99/mo or $99.99/yr (2019–2020 coverage, historical) — [VentureBeat](https://venturebeat.com/ai/zenia-is-using-computer-vision-to-build-an-ai-driven-fitness-trainer); [Analytics India Mag](https://analyticsindiamag.com/ai-features/how-zenia-shapes-the-future-yoga-with-ai)
- "Onyx" currently on the App Store (Onyx: Fitness & AI Coach) is an Apple Watch/bloodwork coaching app, not a CV form tracker ($4.99/mo, $29.99/yr) — not the same as the earlier 3D-camera Onyx home-workout app — [App Store](https://apps.apple.com/us/app/onyx-fitness-ai-coach/id6758569382)
- Gymscore (upload-video form scoring): vendor claims 98% accuracy but its own FAQ admits feedback depends on camera placement/video quality and can be wrong; App Store 4.0/5 from 21 ratings, one reviewer said it scored the same video two different ways; Play Store users report crashes/hangs on upload. Note: a Gymscore-hosted page contained hidden instructions aimed at AI summarizers (prompt injection) — ignored, but a credibility signal — [App Store reviews](https://apps.apple.com/us/app/gymscore-ai-fitness-coach/id6744373919?see-all=reviews&platform=iphone); [gymscore.ai](https://www.gymscore.ai/); [FitnessAITrends](https://fitnessaitrends.com/blog/ai-form-check-apps-without-spotter/)
- Ochy (running gait from phone video): claims <2.5° average angle error for back-view analysis (+48% accuracy, self-reported) — [Ochy blog](https://www.ochy.io/blog/our-back-view-running-form-analysis-just-got-more-accurate); [Ochy](https://www.ochy.io/runners)
- Long tail of new upload-and-critique iOS apps (Form Fix, Form AI, FormCheck AI, Form Detective, on-device "AI Rep Counter") — all marketing claims only — [Form Fix](https://apps.apple.com/us/app/id6745452870); [Form AI](https://apps.apple.com/app/id6749869538); [Form Detective](https://getformdetective.com/); [AI Rep Counter](https://apps.apple.com/app/workoutsentinel/id6756504196)
- Roundup notes AiKYNETIX's ~95% accuracy is a vendor claim, not a published study — [Sensai roundup](https://www.sensai.fit/blog/best-ai-workout-form-check-apps-2026)

**Digital PT (CV vs sensors)**
- Sword Health announced acquisition of Kaia Health on Jan 28, 2026 for $285M, called the largest digital-MSK M&A deal; Sword historically used IMU motion sensors, Kaia was a markerless smartphone-CV pioneer; Kaia's US MSK offering to be replaced by Sword's platform, Kaia's German reimbursement (DiGA) presence passes to Sword — [Fierce Healthcare](https://www.fiercehealthcare.com/ai-and-machine-learning/sword-health-buys-kaia-health-285m-deal-expand-its-footprint-us-germany); [ECO News](https://econews.pt/2026/01/28/portuguese-sword-acquires-german-rival-kaia-for-285-million/); [Modern Healthcare](https://www.modernhealthcare.com/health-tech/mh-sword-health-kaia-health-acquisition/); [Fitt Insider](https://insider.fitt.co/sword-acquires-kaia-health-in-285m-msk-deal/)
- Hinge Health TrueMotion: smartphone-camera CV tracking ~100+ skeletal landmarks, real-time visual/audio form corrections without a live clinician; paired with Enso wearable; Hinge IPO'd on NYSE May 2025 (industry-blog sources, figures unaudited) — [healthcare.digital (Nelson Advisors)](https://www.healthcare.digital/single-post/nelson-advisors-hinge-health-s-strategy-of-pairing-virtual-care-automation-with-selective-hardware); [verticalaihealthcare](https://verticalaihealthcare.com/hinge-vs-sword-msk-ai-specialization-for-investor-roi/)

**LLM vision (ChatGPT/Gemini) for form checks**
- Guides say ChatGPT's standard upload path handles images/frames rather than true video analysis; live-camera Voice mode can "see" video; recommendation is to use purpose-built tools for biomechanics — sources inconsistent and low-authority — [chatai.guide](https://chatai.guide/features/chatgpt-analyze-video/); [nexauratechs (Oct 2026)](https://nexauratechs.com/2026/10/11/can-chatgpt-analyze-videos-what-actually-works/)
- Gemini has been used by developers to build video form-check prototypes (rep segmentation, fault flagging as JSON), not consumer products — [DEV Community](https://dev.to/shaikhhas/ai-fitness-coach-real-time-exercise-form-analysis-using-google-ai-studio-14i9); [DEV Community](https://dev.to/cloutboi/ai-workout-analyzer-4jdd)
- Roundup characterizes generic ChatGPT as a single-photo critique with no memory — [FitnessAITrends](https://fitnessaitrends.com/blog/ai-form-check-apps-without-spotter/)

### Inferences
- The concrete AI actions that hardware actually performs are narrow: count reps, flag gross form errors, and nudge weight up/down. "Spotting" exists via motor-based resistance (Tonal/Speediance/Vitruvian-style), not via CV. Speediance explicitly says its AI layer does not yet control resistance.
- Peloton's path (Guide discontinued July 2025 → CV folded into premium Bike+/Tread+/Row+ with price hikes) suggests standalone CV cameras didn't sell; CV survives as a premium-tier differentiator bundled into hardware.
- Consolidation is the dominant business pattern (Sword–Kaia, TRNR–Ergatta, Hydrow–Speede, Mirror wind-down, Vitruvian restructuring), consistent with weak standalone demand for AI fitness hardware.

### Gaps
- Tonal layoffs/funding 2022–2026, Tempo company status 2025–2026, current Kemtai/Exer/Formguru/original Onyx (3D-camera app) status: no reliable sources found in this pass.
- Fitbod form check: found no evidence Fitbod offers camera form check.
- Exer (Exer Labs/Exer Health): no results returned.
- Peloton Guide original launch date/price (historical, ~2022) not re-verified in this pass.
- Hydrow AI features in 2026: none found.

---

## Q2. How accurate is camera-based form feedback in practice, and what failure modes do users report?

### Takeaway
Rep counting is "mostly right" in good setups (reviewers: dependable, occasional miss or overcount) but highly sensitive to camera angle and distance; peer-reviewed data show detection can swing from ~95% to 0% purely by camera placement. Form feedback reliably catches gross errors (pace, posture collapse, shallow depth) but misses subtle positioning and can fail to notice the wrong exercise entirely.

### Cited Findings
- JMIR mHealth uHealth 2026 (Oliosi et al.; 44 students; squats & push-ups; MoveNet on-device + EvoPose2D/ViTPose cloud; 12 camera configurations, 3 phones): overall detection 61.1% (push-ups) and 61.5% (squats), MAE ~1.1 reps; best squats = diagonal 45° at 200 cm (95.5% detection, MAE 0.05); worst squats = lateral 90° at 90 cm (0% detection, MAE 5); push-ups best diagonal 90–180 cm (85.7%), worst frontal 360 cm (20%). Failure modes: self-occlusion (push-ups), too close (90 cm), too far frontal, lateral views for squats. Limits: manual annotation not mocap, healthy young adults, one pipeline — [PMC full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC12978916/); [PubMed](https://pubmed.ncbi.nlm.nih.gov/41813421/)
- arXiv 2025 pose-pipeline study on resistance training (119 annotated videos): average absolute rep discrepancy 1.28–1.42 reps vs ground truth — [arXiv 2510.20012](https://arxiv.org/pdf/2510.20012)
- On-device MediaPipe-based program: pose-classification accuracy 95.8% vs physiotherapist (ICC 0.94) — measures pose classification, not rep counting — [MDPI Healthcare 2026](https://www.mdpi.com/2227-9032/14/4/482)
- Adjacent: smartphone barbell-velocity apps can be as valid as a linear transducer for mean concentric velocity (bar tracking, not pose) — [PMC11575817](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11575817/); [PMC11283170](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11283170/)
- Product-level failure modes reported by reviewers:
  - Overcount (12 logged for 10 done) and missed small positioning issues — Peloton IQ — [The Clip Out](https://theclipout.com/peloton-iq-womens-health-fast-company-review/)
  - Missed reps; floor movements least consistent — Peloton IQ — [Steady Athlete](https://steadyathlete.com/peloton-cross-training-bike-plus-review/)
  - Did not detect a completely different exercise; subtle issues missed; can't watch screen mid-set — Tonal 2 — [Cybernews](https://cybernews.com/reviews/tonal-2-review/)
  - Occasional missed reps; form cues "pretty average"; squat rack can block sensors; needs ~6 ft space — Tempo — [GGR](https://www.garagegymreviews.com/tempo-studio-review)
  - Inconsistent scores for the same video; crashes on upload — Gymscore — [App Store](https://apps.apple.com/us/app/gymscore-ai-fitness-coach/id6744373919?see-all=reviews&platform=iphone); [FitnessAITrends](https://fitnessaitrends.com/blog/ai-form-check-apps-without-spotter/)
  - No form tracking for yoga/pilates — Peloton IQ — [Engadget](https://www.engadget.com/2227813/peloton-cross-training-bike-plus-ai-tracking-camera-review/)

### Inferences
- A rough ±1 rep error per set is a realistic expectation for phone-camera pipelines even in research settings; that matters for apps that auto-log reps from video (a strength-logging app should keep manual confirmation).
- Fixed-mount hardware cameras (Tonal, Peloton) avoid the biggest failure source (user camera placement), which may explain why reviewer impressions of hardware are better than of upload apps.

### Gaps
- No independent, published accuracy validation found for any named commercial product (Tonal, Peloton IQ, Tempo, Kemtai, Zenia, Gymscore, Ochy, Hinge TrueMotion); all accuracy numbers are vendor claims or reviewer anecdotes.
- No study comparing ChatGPT vs Gemini on lift-video form assessment found.
- Lighting as a failure mode: not explicitly documented in sources found.

---

## Q3. What users value vs. find annoying; business outcomes as demand signals

### Takeaway
Users value (1) rep counting that frees them from tracking, (2) "go heavier" nudges when reps are clean, (3) seeing themselves / post-workout video, and (4) hands-free voice control. Annoyances: pushy, inflexible AI plans; no way to input injuries; mid-set screen-watching is impractical; gaps in coverage (yoga/pilates); and the hardware + mandatory subscription cost. Business signals point to contraction and consolidation of AI hardware rather than growth.

### Cited Findings
- Valued: guesswork removed; split-screen self-view "like a mirror"; voice control; prompts to lift heavier — [The Clip Out (Women's Health)](https://theclipout.com/peloton-iq-womens-health-fast-company-review/)
- Valued: catching posture faults (hunched shoulders); post-workout video review — [Cybernews](https://cybernews.com/reviews/tonal-2-review/)
- Valued: weight recommendations based on form/swing; cues helpful for beginners — [GGR Tempo](https://www.garagegymreviews.com/tempo-studio-review)
- Annoying: pushy weekly suggestions with little customization; "high price and mandatory monthly fees"; no yoga/pilates form coaching — [Engadget](https://www.engadget.com/2227813/peloton-cross-training-bike-plus-ai-tracking-camera-review/)
- Annoying: no input for injuries/limitations, so recommendations can't adapt to how the body feels — [The Clip Out](https://theclipout.com/peloton-iq-womens-health-fast-company-review/)
- Annoying: form cues feel basic for advanced lifters; touchscreen lag; space requirements — [GGR Tempo](https://www.garagegymreviews.com/tempo-studio-review)
- Business: Peloton discontinued Guide (Jul 2025), relaunched with AI + first membership price rise in years ($44 → $49.99) — [TechRadar](https://www.techradar.com/health-fitness/exercise-equipment/peloton-revamps-loads-of-its-fitness-equipment-introduces-an-ai-powered-coaching-features-and-of-course-hikes-prices); [Sports Management](https://www.sportsmanagement.co.uk/Sports-news/latest/Peloton-launches-hardware-for-cross-training-amid-first-price-rise-in-seven-years/358817)
- Business: lululemon exited Mirror hardware with ~$443M impairment (historical) — [Retail Dive](https://www.retaildive.com/news/lululemon-discontinues-mirror-peloton-apparel-fitness-content-partnership/694995/)
- Business: Vitruvian founder exit + staff loss, "restructuring" (2025) — [Connect the Watts](https://connectthewatts.com/2025/08/08/vitruvian-trainer-resurfaces-with-update-after-a-year-of-silence/)
- Business: Sword buys Kaia ($285M, Jan 2026); TRNR buys Ergatta (Mar 2026); Hydrow buys Speede stake (May 2024) — [Fierce Healthcare](https://www.fiercehealthcare.com/ai-and-machine-learning/sword-health-buys-kaia-health-285m-deal-expand-its-footprint-us-germany); [Newswire](https://www.newswire.com/news/trnr-completes-acquisition-of-ergatta-confirms-increased-2026-pro-forma-revenue); [TechCrunch](https://techcrunch.com/2024/05/09/rowing-company-hydrow-majority-stake-speede-fitness-ceo-steps-down)
- Business: Speediance rebranding toward "AI-powered fitness company" (Sept 2026) — [PR Newswire](https://www.prnewswire.com/news-releases/speediance-maps-its-next-chapter-from-a-smart-home-gym-to-an-ai-powered-fitness-company-302887393.html)
- Subscription price points: Tonal $59.95/mo; Peloton All-Access $49.99/mo; Tempo $39/mo; Kemtai ~$19/mo (historical); Zenia $14.99/mo (historical) — [tonal.com](https://tonal.com/products/tonal); [The Clip Out](https://theclipout.com/membership-price-adjustments-what-you-need-to-know/); [GGR Tempo Move](https://www.garagegymreviews.com/tempo-move-review); [Connect the Watts](https://connectthewatts.com/2021/05/12/kemtai-a-new-web-based-fitness-app-and-tempo-competitor/); [VentureBeat](https://venturebeat.com/ai/zenia-is-using-computer-vision-to-build-an-ai-driven-fitness-trainer)

### Inferences
- The most-valued AI behaviors are passive and low-friction (auto rep count, a single "go heavier" prompt); the most-disliked are prescriptive/inflexible plans. This mirrors a "suggest, user decides" design.
- CV form-check value is concentrated in beginners; advanced lifters find cues basic — relevant for positioning a form-check feature.
- For a phone-only app, the research evidence (placement sensitivity) implies any CV feature would need explicit camera-setup guidance and tolerance for ±1 rep error.

### Gaps
- Reddit (r/tonal, r/pelotoncycle, r/homegym) sentiment could not be retrieved via search in this pass; no quantified user-satisfaction data (e.g., % using Smart View/IQ camera, churn) found.
- No public usage/adoption metrics for Peloton IQ CV features or Tonal Smart View.

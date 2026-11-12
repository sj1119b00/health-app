# AI Features in Endurance (Running / Cycling / Triathlon) Training Apps — Census & User Reception (as of Nov 2026)

Research scope note: about 25 search/fetch calls. Coverage is strong for Strava, Runna, TrainerRoad, the ChatGPT-plan study, and Humango/TriDot, and thin for Nike Run Club, adidas Running, Zwift, Wahoo SYSTM, JOIN, Enduco, PKRS.AI, Athletica, and the MOVESCOUNT successors (see Gaps). Several "2026 comparison" blogs in the results are written by competing AI-coach vendors, such as therunninggenie.com, afasteryou.com and sensai.fit. They are flagged as vendor sources wherever they are used.

## Q1. What does the AI do in each app (adaptive plans, missed-session adjustment, pace/FTP prediction, activity summaries, chat coach, injury risk)? Is it rule-based, ML or LLM? When did it launch, and which tier pays for it?

### Takeaway
Most endurance apps use "AI" for two things: (a) plans that reschedule themselves after each logged workout, which is algorithmic or ML, and (b) LLM-written text summaries of activities, the Strava Athlete Intelligence model. Real conversational LLM coaches appear mostly in triathlon apps (Humango's "Hugo") and in a long tail of small 2025–26 App Store startups. Apps almost never publish the split between rules, ML and LLM. Every major AI feature is behind a paywall.

### Cited Findings

**Strava (Athlete Intelligence, AI routes, Runna)**
- Athlete Intelligence (AI) was announced on 3 Oct 2024 and rolled out "to all subscribers in beta over the coming weeks". After an upload it summarizes the run, ride, walk or hike, adds tips, and tracks 30-day progress, zone effort and PBs. It is subscriber-only. The underlying model and technology are not disclosed. — [Strava Stories](https://stories.strava.com/articles/meet-athlete-intelligence-personalized-ai-insights-that-help-you-reach-your)
- The beta launched in 14 languages and summarizes pace, heart rate, elevation and Relative Effort. — [PR Newswire / Strava](https://www.prnewswire.com/news-releases/stravas-athlete-intelligence-translates-workout-data-into-simple-and-personalized-insights-302266680.html); [TechRadar](https://www.techradar.com/health-fitness/strava-s-powerful-ai-insights-are-here-athlete-intelligence-is-now-available-in-beta)
- AI left beta in early 2025, announced together with anti-cheating tools and "flyover" sharing. Strava claims that 80%+ of polled subscribers found it "very helpful". This is Strava's own figure. — [Android Central](https://www.androidcentral.com/wearables/strava-announces-stable-athlete-intelligence-anti-cheating-and-flyover-sharing); [Kowatek mirror, 21 Feb 2025](https://blog.kowatek.com/2025/02/21/strava-upgraded-its-ai-out-of-beta-and-added-better-anti-cheating-tools/)
- AI routing: in 2025 a revamped Routes feature combined the Global Heatmap with AI to generate routes from the current location or any starting point in the Maps tab, with point-to-point routing slated for July 2025. AI-generated routes had been on Strava's 2024 roadmap. — [GearJunkie](https://gearjunkie.com/technology/strava-updates-2025-ai-routes); [endurance.biz](https://endurance.biz/2025/industry-news/strava-adds-ai-powered-routing-and-leaderboard-updates-for-summer-2025/)
- Pricing: Strava Premium costs $79.99/yr. The Strava + Runna bundle launched in July 2025 at $149.99/yr (US) or £119.99 (UK). — [the5krunner Runna hub](https://the5krunner.com/runna/)
- Strava acquired Runna on 17 Apr 2025 for an undisclosed price. Both apps keep operating independently. — [the5krunner](https://the5krunner.com/2025/04/17/strava-acquires-runna-training-app/); [Sifted](https://sifted.eu/articles/strava-buys-runna-deal-fitness-app)
- Strava's leadership described the deal as a growth/investment play, "not to do a forced integration". — [TechRadar CEO interview](https://www.techradar.com/health-fitness/fitness-apps/what-strava-buying-runna-means-for-users-of-both-fitness-apps-according-to-their-ceos)
- Integration so far: Strava race discovery uses Runna's race database (9 Jul 2026), and Runna was one of 14 integrations in Strava's May 2026 strength overhaul. — [the5krunner Runna hub](https://the5krunner.com/runna/)
- I found no confirmed launch of a new Strava LLM chat coach in 2025–26. — search result set summarized from [T3](https://www.t3.com/active/strava-2026-future-and-challenges)

**Runna (owned by Strava)**
- Runna was founded in 2021 by Dom Maskell and Ben Parker and launched in March 2022. A plan is built from a profile of current running, available days and goal. It includes easy, speed, long and recovery runs with pace targets, plus strength and mobility. Paces adjust as sessions are completed, and a predicted race time updates as fitness changes. Premium syncs the next two weeks of runs to the watch every Monday. — [the5krunner Runna hub](https://the5krunner.com/runna/)
- Technology: per the5krunner, Runna combines human coach input, machine learning and generative AI. The split is undisclosed. — [the5krunner, 21 Feb 2026](https://the5krunner.com/2026/02/21/runna-ai-marathon-training-injury/)
- "Adapt for Heat" launched on 29 Jul 2026. It adjusts paces from forecast data, not measured heat strain. Upcoming Plans and revamped post-race recovery plans followed in Aug 2026. — [the5krunner Runna hub](https://the5krunner.com/runna/); [Advnture](https://www.advnture.com/tech/the-highly-anticipated-strava-runna-subscription-lands-giving-runners-ai-powered-coaching-for-less-than-the-price-of-a-pair-of-running-shoes)
- Price: $119.99/yr or $19.99/mo (US) at the time of the acquisition. — [the5krunner Runna hub](https://the5krunner.com/runna/)
- Runna's own coach has argued that personalised coaching needs nuance that fully automated AI coaches cannot replicate, which positions the product as "coach-built + algorithm". — summarized in search results from [Believe in the Run](https://believeintherun.com/articles/strava-runna)

**TrainerRoad (cycling and triathlon)**
- Adaptive Training is ML-based plan adjustment and launched in 2021. — [Cyclingnews](https://www.cyclingnews.com/news/trainerroad-launches-machine-learning-based-training-plans)
- Current mechanism, per TrainerRoad's own blog: after each saved ride it re-simulates the next four weeks from the rider's current state, so a missed workout or fatigue does not require manual replanning. It also simulates candidate workouts using the rider's own ride history and picks the best fit, with or without a plan. — [TrainerRoad blog, c. Oct 2026](https://www.trainerroad.com/blog/?p=77173)
- AI FTP Detection estimates FTP from every ride with no test. Over 22,000 users joined during a 9-month early access before general release. TrainerRoad claims it is "38% less likely to overestimate" and "75% less likely to underestimate" FTP than a 20-minute test. The methodology is unpublished, so these are vendor claims. A separate "AI FTP Prediction" forecasts future FTP. — [TrainerRoad blog](https://trainerroad.com/blog/?p=75091); [AI FTP Prediction](https://www.trainerroad.com/blog/?p=76816); [Forum: available for everyone](https://www.trainerroad.com/forum/t/ai-ftp-detection-is-now-available-for-everyone/78237?page=3)
- TrainerRoad's Zwift integration adjusts TrainerRoad workouts after every ride done in Zwift. — [TrainerRoad Zwift integration](https://www.trainerroad.com/de/zwift-integration)

**Zwift / Wahoo SYSTM (incl. RGT)**
- Zwift: I found no official Zwift announcement of adaptive training or AI FTP detection. A 2026 comparison by a competing vendor says Zwift's built-in plans "don't adapt". Another snippet attributing "Adaptive Training / AI FTP Detection" to Zwift appears to confuse it with TrainerRoad's Zwift integration. Treat the question as unresolved. — [afasteryou (vendor)](https://afasteryou.com/blog/en/best-zwift-training-plan/); [Zwift forum "Use AI on Zwift"](https://forums.zwift.com/t/use-ai-on-zwift/537026)
- Wahoo SYSTM offers daily workout recommendations and structured plans in its Pro tier. Users on Wahoo's forum in 2024–25 still asked for adaptive plans, and one thread is titled "Lack of adaptive training makes me switch from SYSTM". — [Wahoo forum](https://wahoox.forum.wahoofitness.com/t/lack-of-adaptive-training-makes-me-switch-from-systm/29548); [Wahoo forum AI plans thread](https://wahoox.forum.wahoofitness.com/t/artificial-intelligence-generated-adaptive-training-plans/24261)

**Triathlon AI planners (Humango, TriDot, Athletica, Mottiv)**
- Humango's "Hugo" is a personal AI coach that builds plans around goals, fitness and daily availability. The app is free to download with in-app purchases and offers Sprint-to-Ironman plans. — [App Store](https://apps.apple.com/app/id1554430755)
- A 2024 third-party review says Hugo is "powered by ChatGPT". Humango has not stated this officially. — [Fueled by Lolz review, 28 Aug 2024](https://fueledbylolz.com/2024/08/28/humango-review/)
- A competitor comparison says the chatbot reschedules conversationally around schedule conflicts. Accounts of the pricing tiers conflict (2 tiers vs 4). — [gneta compare (competitor)](https://www.gneta.app/compare/humango); [Fueled by Lolz](https://fueledbylolz.com/2024/08/28/humango-review/)
- TriDot vs Humango (2026 review): TriDot wins on long-term data analysis, its "injury prevention algorithms" and EnviroNorm (adjustment for heat and humidity). Humango wins on daily readiness adjustment. Verdict: a tie. — [Best Triathletes](https://besttriathletes.com/tridot-vs-humango/)
- Mottiv: an RRCA coach tested it for a month and found it intuitive, best for beginners and intermediates and for multisport (it can combine run, bike, tri and duathlon events). Its AI voice coaching was still in development, with full release pointed to early 2027. — [Active.com](https://www.active.com/running/articles/mottiv-app-review)
- Athletica: a user on its own forum praised its "quantitative" AI workout feedback. — [Athletica forum](https://forum.athletica.ai/t/athletica-vs-humango-vs-tridot/1930)

**Other running apps**
- TrainAsONE: described as using ML to build fully personalised plans that adapt daily, and rated "good" at handling missed or modified workouts. The source is a vendor blog. — [therunninggenie.com (vendor)](https://therunninggenie.com/blog/best-ai-running-coach-apps)
- Coopah (UK): AI answers plus access to human coaches, and no in-run guidance. Price is just under £60/yr. It raised a £1.5M seed round backed by the London Marathon. — [the5krunner Coopah vs Runna, 28 Oct 2026](https://the5krunner.com/2026/10/28/coopah-vs-runna/); [inkl/TechRadar review](https://www.inkl.com/news/coopah-app-review-an-ideal-reasonably-priced-running-companion-app); [Athletech News](https://athletechnews.com/coopah-raises-1-9m-ai-run-coaching-app)
- Kiprun Pacer (Decathlon): free plans for 5k, 10k, half marathon, marathon and trail. Decathlon Spain cites more than 8,000 reviews averaging 4.7/5. — [Kiprun](https://kiprun.com/pacer); [Decathlon press](https://saladeprensa.decathlon.es/download_pdf/?id=8611)
- Vert.run (trail and ultra): device-agnostic (Apple Watch, Garmin, COROS, Suunto), rated 4.39 from about 70 App Store ratings. — [AppGoblin](https://appgoblin.info/apps/1560376613)
- Nike Run Club: KEEP and Nike launched a China-specific service in which users can switch between KEEP's AI coach "Kaka" and NRC coaches, with real-time adjustment suggestions. The date is unclear. — [iTiger](https://www.itiger.com/news/1156014035)
- adidas Running: I found no 2025–26 AI coaching feature. The only recent item is a promotion giving adiClub members up to 12 months of Strava premium. — search result set ([RCR Wireless historical](https://rcrwireless.com/20100803/wireless/new-adidas-app-hits-ground-running))

**LLM chat running coaches, 2024–26 (long tail)**
- Many small App Store "AI running coach" apps appeared in 2025–26, including RunXP, Daptiv, RunNerd, Running Genie (Strava-data plans), RunWatch and "AI Coach – Run Beyond Limits". None of their listings name the underlying model (GPT, Claude or Gemini). — [RunXP](https://apps.apple.com/app/runxp/id6746470596); [Daptiv](https://apps.apple.com/us/app/daptiv/id6751173422); [Running Genie](https://apps.apple.com/app/id6742008915); [RunWatch](https://apps.apple.com/app/id6689522616)
- A 2026 comparison blog by an AI-coach vendor frames Athlete Intelligence as "descriptive" (it explains the past) and a dedicated coach as "prescriptive". — [the-running-genie (vendor)](https://the-running-genie-68f60.web.app/blog/strava-athlete-intelligence-vs-ai-coaches)

### Inferences
- Endurance AI splits into three architectural types. (1) Simulation or ML plan engines that re-plan after each logged session: TrainerRoad, TrainAsONE, TriDot, Runna's adaptivity. (2) LLM narrative summaries of a single activity: Strava AI. (3) LLM chat front-ends that renegotiate the schedule: Humango Hugo and the long-tail startups. The most-praised features (see Q2) are type 1. The most-mocked one is type 2.
- "Adjusts automatically after missed or extra sessions" has become table stakes in cycling (TrainerRoad). Wahoo SYSTM's lack of it is a stated churn reason.
- Injury-risk prediction is marketed explicitly only by TriDot ("injury prevention algorithms"). Runna responded to injury criticism with user-controlled intensity rather than predictive models.

### Gaps
- No reliable sources found for JOIN Cycling, Enduco, PKRS.AI, or MOVESCOUNT successors (Suunto app) AI features. Searches returned nothing substantive.
- No official confirmation of Zwift adaptive or AI FTP features, and no confirmation of Wahoo RGT AI features.
- No official disclosure from any app of which LLM vendor it uses. Humango = ChatGPT is a single third-party claim.
- No reliable source for the exact general-availability dates of TrainerRoad AI FTP Detection, Humango Hugo, or NRC/adidas AI features.
- Garmin, Coros and Polar adaptive plans were deliberately not researched; the wearables researcher covers them.

## Q2. User reception: praise, complaints, controversies

### Takeaway
Strava Athlete Intelligence is the clearest backlash case: users called it obvious and sometimes wrong, and opting out is hard. Runna's issue is plans that feel too aggressive. Reddit and TikTok anecdotes plus a WSJ-reported wave of injuries pushed Runna to add ways to lower intensity, though no study shows higher injury rates. Adaptive plan engines (TrainerRoad, Humango's daily readiness) get the most genuine praise, but individual estimates (FTP, chatbot quality) draw sharp complaints.

### Cited Findings

**Strava Athlete Intelligence**
- It went viral for "wacky" comments. Critics found the feedback obvious and sometimes wrong. A Reddit user said it "doesn't add value and probably costs them a ton of money." — [Fortune, 11 Oct 2024](https://fortune.com/2024/10/11/strava-app-artificial-intelligence-fitness-athletic-memes); [AOL syndication](https://www.aol.com/finance/fitness-app-strava-ai-coach-110000016.html)
- Android Central's testing found errors, such as calling a run averaging 150 bpm "anaerobic". It also said the insights later became more useful and accurate. — [Android Central exec interview](https://www.androidcentral.com/apps-software/strava-interview-athlete-intelligence-inaccurate-gps-race-leaderboards-and-more)
- Cycling Weekly headline: Strava says the feature is "not a novelty", and the reviewer thinks it's "pointless". The full text was not retrieved. — [Cycling Weekly](https://www.cyclingweekly.com/news/strava-says-its-new-ai-feature-is-not-a-novelty-but-i-think-its-pointless)
- Opt-out controversy: Clubic reported that AI can no longer be switched off. Strava's French and Russian help pages describe a way to dismiss it from an activity's detail page. Sources conflict. — [Clubic](https://clubic.com//actualite-627307-vous-ne-voulez-pas-de-l-ia-de-strava-il-n-est-desormais-plus-possible-de-la-desactiver.html); [Strava support FR](https://support.strava.com/fr/articles/15401629-athlete-intelligence-sur-strava)
- Counter-claim: Strava says 80%+ of polled subscribers find it "very helpful". This is a vendor poll with no published methodology. — [Android Central](https://www.androidcentral.com/wearables/strava-announces-stable-athlete-intelligence-anti-cheating-and-flyover-sharing)
- T3 ran a hands-on "I tried" piece, and Escape Collective covered it in its year-of-Strava review. Neither was fetched. — [T3](https://t3.com/active/strava-athlete-intelligence-i-tried); [Escape Collective](https://escapecollective.com/a-year-of-strava-in-review/)

**Runna: plan aggressiveness and injury**
- The WSJ, as relayed by bioethics.com and the5krunner, reported in Feb 2026 that physical therapists were seeing multiple Runna-related injuries a week: stress fractures, shin splints and Achilles tendinopathy. Runna was adding ways to tone down plan intensity. I could not retrieve the WSJ original. — [the5krunner, 21 Feb 2026](https://the5krunner.com/2026/02/21/runna-ai-marathon-training-injury/); [bioethics.com](https://bioethics.com/archives/101474)
- the5krunner stresses that no comparative peer-reviewed study shows Runna users get injured more than people on other plans, and calls the anecdotes "real but unproven". For context it cites a Utrecht study (9 in 10 marathon trainees injured or ill over 16 weeks) and an NYC Marathon analysis (48% with injuries that impeded training). — [the5krunner](https://the5krunner.com/2026/02/21/runna-ai-marathon-training-injury/)
- Specific complaints: a Reddit user objected that running a 5K classifies someone as "intermediate". Trustpilot reviewers say distances and paces rose too quickly. One injured reviewer asked for a "report injury" function. In a review reply, Runna said it balances "building gently" against building fast. — summarized via search from [Trustpilot CA](https://ca.trustpilot.com/review/runna.com?page=8); [TechRadar coach interview](https://www.techradar.com/health-fitness/are-ai-training-apps-like-runna-putting-you-at-risk-of-injury-i-asked-a-real-life-running-coach)
- Lifehacker (Mar 2026, syndicated) advises lowering intensity through the "training preferences" setting, which only works if baseline fitness is entered accurately. — [pulse.bot syndication](https://www.pulse.bot/fitness/news/how-to-avoid-injury-while-using-runna-training-programs-37456982-b5b3-42c6-8277-f855d3230d11)
- Reader comments: one Runna user got three 10K PBs in a year but found paces "borderline too fast" and switched apps. Another found TrainAsONE "way to conservative" (sic), resetting them to short runs after missed sessions. — [the5krunner comments](https://the5krunner.com/2026/02/21/runna-ai-marathon-training-injury/)
- An unverified claim on news.lavx.hu of a "2025 JAMA study" showing 23% higher injury rates on AI plans could not be confirmed and conflicts with the5krunner's statement that no comparative study exists. Treat it as unreliable. — [news.lavx.hu](https://news.lavx.hu/article/runna-s-ai-training-adjustments-highlight-fitness-algorithm-safety-challenges)

**TrainerRoad AI FTP Detection**
- Forum reception was mixed. One user's detected FTP came out at 47% of their SYSTM value. Another called the next-FTP result "solid" with Adaptive Training. — [TrainerRoad forum](https://www.trainerroad.com/forum/t/introducing-ai-ftp-detection/69122?page=18); [Forum p.28](https://www.trainerroad.com/forum/t/introducing-ai-ftp-detection/69122?page=28)
- Third-party (non-neutral) comparisons call TrainerRoad's adaptation "the most mature" in the industry. — [aitoolsbakery](https://aitoolsbakery.com/blog/best-trainerroad-alternatives/)

**Triathlon apps**
- An Athletica forum user called Humango's AI "laughably bad and pretty much useless" and said TriDot kept prescribing weekly long runs during an injury. Another user praised Humango's ease and customization. — [Athletica forum](https://forum.athletica.ai/t/athletica-vs-humango-vs-tridot/1930)
- Triathlete.com had age-groupers test AI tri apps for two months and found that one app's responses were much less detailed than ChatGPT's for similar prompts (the app was early-stage). The article is paywalled, so I could not fetch which app. — [Triathlete](https://www.triathlete.com/gear/tech-wearables/ai-triathlon-training-apps?scope=anon)
- A Slowtwitch forum thread discusses TriDot, Humango, Athletica, 2Peak and TriQ. Not fetched. — [Slowtwitch](https://forum.slowtwitch.com/t/triathlon-ai-training-thoughts-tridot-humango-athletica-2peaks-triq/831893)

### Inferences
- Users reject AI that narrates data they can already see (Strava AI) but accept AI that changes what they do tomorrow. Being "descriptive vs prescriptive" separates mockery from praise.
- The worst reputational risk for AI plan apps is over-aggressive progression for novices, compounded by self-reported fitness. Runna's fix (user intensity controls, a planned academic review) is a "user stays in control" pattern, not better prediction.
- Forcing an AI feature on users without a clear opt-out (Strava AI) creates its own backlash, separate from content quality.

### Gaps
- I could not retrieve the WSJ Runna article, the Cycling Weekly full text, or the Triathlete paywalled review directly. Their contents are second-hand.
- No systematic app-store sentiment analysis was found for Runna or Strava AI.
- Reddit threads were not fetched directly; the Reddit quotes above are relayed by journalists and aggregators.

## Q3. Studies or measured evaluations of AI plan quality or outcomes

### Takeaway
The only peer-reviewed evaluation found is Düking et al. 2024 (JSSM). Ten expert coaches rated ChatGPT running plans as sub-optimal, though better with more input. Beyond that there is one n=1 arXiv case study and vendor claims (TrainerRoad FTP accuracy, Strava's 80% helpful). A Runna–Loughborough academic review was announced in Aug 2026, with no results found yet.

### Cited Findings
- Düking et al. 2024, J Sports Sci Med 23:56–72: 10 coaches (master's degree or higher, at least 5 years of coaching) rated three ChatGPT 6-week running plans on 22 criteria (1–5 Likert). Median scores ranged from 2 (least input) to 4 (most input). The authors advise against using ChatGPT plans without expert feedback. — [JSSM full text](https://jssm.org/jssm-23-56.xml-Fulltext); [Marathon Handbook summary](https://marathonhandbook.com/expert-coaches-examine-chatgpts-ability-to-create-running-training-plans/)
- arXiv 2025 single-subject study: one runner used a general-purpose LLM as a text coach for half-marathon prep (25 Jul–28 Sep 2025). It reported meaningful progress, but there was no control group, and the LLM gave encouragement only when prompted. — [arXiv 2509.26593](https://arxiv.org/html/2509.26593v1)
- A Runna × Loughborough University academic review was announced on 25 Aug 2026, covering pace progression, intensity distribution and recovery. No results found. — [the5krunner Runna hub](https://the5krunner.com/runna/)
- TrainerRoad's FTP-detection accuracy claims (38% and 75% less over- and under-estimation than a 20-minute test) have no published methodology. — [TrainerRoad blog](https://trainerroad.com/blog/?p=75091)
- the5krunner's own test of an AI-built duathlon plan, cross-checked across three LLMs: it looked strong but the ramp-up seemed miscalibrated, and the author picked up a recurrence of a past injury. This is n=1 and anecdotal. — [the5krunner](https://the5krunner.com/2026/02/21/runna-ai-marathon-training-injury/)

### Inferences
- Measured evidence that AI plans improve outcomes or reduce injury is essentially absent. Marketing claims far outrun the evidence base, so an app that is careful and transparent about this is differentiated.
- Düking's finding that quality rises with input detail suggests LLM coaches depend heavily on the quality of the onboarding data they get.

### Gaps
- No RCT or cohort study comparing AI-plan users with human-coach or static-plan users on injury or performance.
- No independent validation of TrainerRoad AI FTP Detection, Runna race-time predictions, or TriDot injury algorithms.

## Q4. Which AI features drove retention and paid conversion (Runna growth, Strava subscriber data)?

### Takeaway
There is little hard data. Runna reportedly grew from a few thousand paid subscribers in 2023 (figures conflict) to about 2 million monthly users by early 2026, and became valuable enough for Strava to buy it and bundle it. Strava's paid subscriber count is not public. The S-1 was filed confidentially in early 2026, and estimates vary widely. No public figures attribute conversion to Athlete Intelligence specifically.

### Cited Findings
- Runna's paid subscribers in 2023 are reported as roughly 3,000 (CEO Dom Maskell, 2023) or 7,000 (co-founder Ben Parker interview). The figures conflict. — [Sifted](https://sifted.eu/articles/strava-buys-runna-deal-fitness-app); [startups.co.uk](https://startups.co.uk/news/runna-acquired-by-strava/)
- Runna had about 2 million monthly users (the5krunner also cites 2.1M MAU) as of Feb 2026, priced at $120/yr. — [the5krunner](https://the5krunner.com/2026/02/21/runna-ai-marathon-training-injury/)
- Runna recorded 2.8 million miles of 5Ks in one day on Global Running Day (10 Jun 2026). — [the5krunner Runna hub](https://the5krunner.com/runna/)
- Strava reported "unprecedented" usage in 2024, with nearly 1 billion runs recorded, around the time of the Runna deal. — [Athletech News](https://athletechnews.com/strava-acquires-runna-amid-spike-in-race-day-goals/)
- Strava's valuation reached $2.2B (WSJ, June 2025) after the Runna and Breakaway acquisitions. It had 150M+ users at acquisition and 180M+ registered users by late 2025. — [Escape Collective](https://escapecollective.com/strava-hits-2-2b-valuation/); [Advnture](https://www.advnture.com/tech/apps-software/a-perfect-fit-stravas-150-million-users-get-a-new-running-coach-as-brand-acquires-coaching-app-runna); [the5krunner Runna hub](https://the5krunner.com/runna/)
- Strava confidentially submitted a draft S-1 in Feb 2026, with Goldman Sachs reportedly leading. Revenue estimates range from $163M–$265M ARR (2023, Sacra/Fintool) to "<$500M after 50% growth" (Pulse). Subscriber estimates of 2–5M come from unsourced forum comments. Sensor Tower measured more than $180M in consumer subscription spend through Sep 2025, which Strava says understates revenue. — [Fintool](https://fintool.com/news/strava-ipo-confidential-filing-goldman); [Sacra](https://sacra.com/c/strava/); [Pulse](https://www.pulse.bot/saas/news/strava-makes-confidential-ipo-filing-as-subscriptions-and-revenue-grow-58319114-ea40-42d3-8136-6c1bfdf9bbf8/)
- the5krunner references a Jan 2026 IPO filing at roughly a $3B valuation. Not independently confirmed. — [the5krunner](https://the5krunner.com/2026/02/21/runna-ai-marathon-training-injury/)
- Strava's paid strategy for AI: Athlete Intelligence is subscriber-exclusive, and Runna is sold as a bundle priced above Strava alone ($149.99 vs $79.99). — [Strava Stories](https://stories.strava.com/articles/meet-athlete-intelligence-personalized-ai-insights-that-help-you-reach-your); [the5krunner Runna hub](https://the5krunner.com/runna/)
- TrainerRoad AI FTP Detection drew more than 22,000 early-access sign-ups in 9 months, a vendor-reported engagement signal. — [TrainerRoad blog](https://trainerroad.com/blog/?p=75091)

### Inferences
- What drove Runna's growth was a goal-specific (race-date) prescriptive plan with pace targets that syncs to the watch, not chat or summaries. Strava paid to acquire that capability rather than building it with its own LLM summary feature. This is the strongest available market signal that prescriptive plans convert better than descriptive AI.
- Strava treats AI summaries as a perk that justifies the subscription, not a standalone driver. The 80% "helpful" poll is its only public metric, which suggests no strong conversion data worth publishing.

### Gaps
- No public Strava paid-subscriber count or churn data (the S-1 is confidential). No Runna post-acquisition paid-subscriber or conversion figures.
- No retention or conversion data attributable to any specific AI feature in any endurance app.
- Runna's "2M monthly users" comes from one secondary source (the5krunner), not a company release.

# Western (English-language) strength / gym apps: AI features and user reviews (as of Nov 2026)

Source-quality warning that applies to the whole file: much of the 2025–2026 English web coverage of "AI workout apps" is written by **competing apps** (sensai.fit, prpath.app, dr-muscle.com, boostcamp.app, alphaprogression.com, jefit.com/blog, arvo.guru) or affiliate/SEO sites (aitoolsbakery.com, fitnessaitrends.com, getfitcraft.com). They are cited below where they quote primary material (App Store listings, help centers, Reddit threads) and flagged where they are only opinion. Direct Reddit pages were not fetched successfully. Reddit evidence below is second-hand, via pages that quote and link the threads.

## Q1. What AI features does each app actually have (rule-based vs ML vs LLM; tier; launch)?

### Takeaway
Most "AI" in Western strength apps is **deterministic progression logic**: an estimated 1RM, a rep ladder, or RPE/pump/soreness feedback mapped to load and set changes. Only a few apps run a true LLM chat coach. Of the major apps, several now say plainly that their engine is an algorithm (Hevy and Gravl do). LLM chat is concentrated in newer, small "AI personal trainer" apps and in integrations that pipe app data into ChatGPT or Claude (Hevy's HevyGPT, Caliber, Liftosaur MCP), not in the core engines of the incumbents.

### Cited Findings

**Fitbod** (the reference "AI workout generator")
- Generates each session from goal, experience, equipment, split and duration, and pulls exercises from its library to match the selected equipment. An "Exercise Variability" setting (More Consistent / Balanced / More Variable) controls rotation. It shows a muscle-recovery heat map. — [Garage Gym Reviews](https://www.garagegymreviews.com/fitbod-review)
- The algorithm "adapts over time using completed sets, reps, weight, and recovery data." A tester said the generated programs "only guess at weights." — [Garage Gym Reviews](https://www.garagegymreviews.com/fitbod-review)
- **Conflicting claim about an LLM chat:** one review site says Fitbod recently added an LLM text coaching assistant with answers "more like an FAQ lookup." A 2026 review table says Fitbod is rules-based ML on workout history with no coaching dialogue. No official Fitbod announcement of a chat feature was found. A January 2026 Fitbod blog post discusses future "smarter scoring and preference learning" but confirms no chat launch. — [search summary of techshark/sensai/Fitbod blog](https://fitbod.me/blog/the-future-of-ai-in-fitness-how-fitbod-is-redefining-personalized-training/); [Sensai Fitbod review 2026](https://www.sensai.fit/blog/fitbod-review-2026)
- Third-party reviews say Fitbod does not use HRV or sleep data, which is unverified. — [fitnessaitrends](https://fitnessaitrends.com/blog/is-fitbod-still-worth-it-2026/)

**Hevy** (largest free-first tracker): explicitly "not AI"
- **Hevy Trainer** launched **18 Feb 2026** and is Pro-only. It builds a program from goal, 1–6 days/week, equipment and injuries, and auto-progresses load session to session from last-set performance. — [PRPath Hevy review](https://prpath.app/blog/hevy-app-review-2026.html); [Hevy announcement](https://www.hevyapp.com/announcing-hevy-trainer/)
- Hevy's own help center says: "Our programs are generated using an algorithm, and do not rely on AI." It also says the overload suggestions are performance-based and research-backed. — [Hevy Help Center](https://help.hevyapp.com/hc/en-us/articles/38385724273047-Hevy-Trainer-Explained-How-It-Builds-Your-Workout-Program)
- An April 2026 update added more granular equipment options for Trainer. — [aitoolsbakery Hevy review](https://aitoolsbakery.com/blog/hevy-review/)
- **HevyGPT**: a ChatGPT integration (Pro) that drafts routines from goals and equipment. It is not aware of day-to-day training state. — [PRPath](https://prpath.app/blog/hevy-app-review-2026.html)
- "Hevy Coach" is a separate B2B app for human trainers managing clients, not an AI coach. — [App Store: Hevy Coach](https://apps.apple.com/app/id6502961756)

**Strong**: no AI
- Multiple 2026 reviews describe Strong as minimalist and "no-AI". Its March 2026 v6.2 update rebuilt the Apple Watch app and added no AI. — [PRPath Strong review](https://prpath.app/blog/strong-app-review-2026.html)
- The same PRPath page also claims an "April 2026 v17" with "Adaptive Plan, AI Progressive Overload, NSPI score". This is internally inconsistent, and "Adaptive Plan"/"NSPI" are JEFIT terms, so it is probably a copy error. Treat it as **unverified/likely wrong**. — [PRPath Strong review](https://prpath.app/blog/strong-app-review-2026.html)

**JEFIT**: "AI" branding on an algorithm, Elite-only
- **Adaptive Plan** (Elite) builds a 12-week program in three periodization blocks around goal, equipment and schedule. Jefit says it runs on "an algorithm built on Jefit users' training data". It can swap exercises, and users can override it. — [Jefit Adaptive Plan page](https://jefit.com/ai-workout-tracker/adaptive-plan)
- "Adaptive Mesocycle Training" reportedly shipped to Elite on **15 Apr 2026**, per a competitor comparison. — [Sensai Jefit vs Hevy](https://www.sensai.fit/blog/jefit-vs-hevy-2026)
- Jefit markets an "AI-powered NSPI (North Star Progress Index)" that analyzes training adaptation weekly. It also markets AI next-load suggestions for progressive overload. — [JEFIT blog](https://www.jefit.com/blog/best-strength-training-apps-for-2026-7-options-tested-by-lifters)

**Gravl** (dev: GAINS AI; markets itself as "AI Personal Trainer")
- Gravl's own July 2026 engineering post describes a **rule-based** system. It estimates 1RM from a reps–weight relationship, applies a ~7% fatigue discount for a second exercise on the same muscle, and snaps loads to the user's equipment. Progression is a rep ladder followed by a weight step, driven by Easy/Ideal/Hard ratings, with estimated-1RM changes capped at ~10% per session. Progress carries over to variants (~90%) and same-muscle work (~50%). After more than 2 weeks off, loads are eased ~1%/week. No ML or LLM is mentioned. — [Gravl blog: Inside the Gravl algorithm](https://gravl.ai/blog/how-gravl-algorithm-works)
- Help content says suggestions snap to machine increments and can scan a weight-stack label. A newer listing mentions an **AI form checker**. — [Gravl help/search summary](https://gravl.ai/blog/10-gravl-features); [App Store TH listing](https://apps.apple.com/th/app/personal-trainer-gravl/id6450921637)
- Includes 300+ trainer videos and in-app messaging with coaches. — [App Store](https://apps.apple.com/app/id6450921637)

**Dr. Muscle**: long-running algorithm (DUP, deloads, rest-pause)
- App Store lists evidence-based features: deloads, rest-pause, daily undulating periodization. — [App Store](https://apps.apple.com/us/app/-/id1073943857)
- A January 2026 press release announced a new app (**Muscle X**). It says the progressive overload algorithm, "refined over nearly a decade", still drives recommendations. The headline claims the company saved $125k/yr by replacing developers with AI, so the AI here is the dev process, not the coaching. — [GlobeNewswire (Jan 5 2026)](https://www.globenewswire.com/news-release/2026/01/05/3212909/0/en/AI-Workout-App-Dr-Muscle-Launches-New-App-Saves-125-000-a-Year-by-Replacing-Developers-with-AI.html) (page 403 on fetch; summary from search snippet)

**JuggernautAI** (Chad Wesley Smith / Juggernaut Training Systems)
- Powerlifting and powerbuilding around the squat, bench and deadlift, with periodized progression. — [App Store](https://apps.apple.com/us/app/-/id1515756471)
- Engine is an RPE/RIR feedback loop: per-set difficulty ratings adjust later sessions. Blocks are structured around MRV and competition peaking. It is "coded" from the Juggernaut Method. Rule-based vs ML is not disclosed. — [aitoolsbakery JuggernautAI review](https://aitoolsbakery.com/blog/juggernautai-review/)

**RP Hypertrophy** (Renaissance Periodization)
- RP's help center describes a transparent feedback rule. Set count changes with pump, soreness and "beat up" ratings: low pump and low soreness add sets, extreme soreness removes them. Load rises by small percentage steps each week, and reps fill in when the next jump is too big. — [RP Help Center](https://help.rpstrength.com/hc/en-us/articles/32600173777815-Hypertrophy-App-Progressions)
- It has been marketed as "AI real-time adjustments" in 2024 listicles. — [Gymbird (2024)](https://www.gymbird.com/fitness-apps/best-workout-apps-with-personal-trainers)

**Alpha Progression**
- A plan generator builds a program from goals, experience, schedule, equipment, duration and muscle priorities, tied to progression recommendations, deloads and periodization. The generator and the weight/rep recommendations are Pro. Tracking and self-built plans are free. — [Alpha Progression blog (vendor)](https://alphaprogression.com/en/blog/alpha-progression-vs-boostcamp); [fitnessdrum review](https://fitnessdrum.com/alpha-progression-app-review/)

**Boostcamp**
- Its free library holds 11k–14k programs (its own pages conflict). Pro adds a questionnaire-based "personalized program builder" with a starter periodization plan, plus Auto Progression, Strength Score and Muscle Tracker. One comparison says Boostcamp now **markets the builder as an "AI coach."** — [Boostcamp Pro](https://boostcamp.app/pro); [gymnoteplus](https://www.gymnoteplus.com/blog/alpha-progression-alternatives)

**Liftosaur**: programmable progression plus LLM authoring via MCP
- Progression rules are written in its own scripting language, Liftoscript. Its **MCP server** lets an assistant like Claude write, validate and save programs to the user's account. The site links a prompt guide for converting programs with AI tools. — [Liftosaur MCP docs](https://www.liftosaur.com/doc/mcp); [Liftosaur](https://www.liftosaur.com/)

**Setgraph**: a fast minimalist logger with charts, Free plus Pro (lifetime option). No AI program generator was found. — [rirlift comparison](https://www.rirlift.com/blog/best-workout-log-app/)

**Evolve AI** (Skynet Coaching Inc.)
- Builds plans from goals, experience and feedback, and is said to "learn" over time. It began powerlifting-focused and later pivoted to general fitness. — [dr-muscle.com review (competitor)](https://dr-muscle.com/evolve-ai-app-review/); [App Store](https://apps.apple.com/us/app/-/id1631174176)
- No connection to Jeff Nippard was found.

**Freeletics (Coach)**: the oldest "AI coach" brand, mostly bodyweight HIIT
- ML was added to the Bodyweight Coach in 2017, and an AI algorithm update was announced 18 Nov 2020, with an undisclosed claim of "85% accuracy after just five sessions." The "Ultimate Strength" gym journey launched in 2025 with Coach-assigned machines and in-workout swaps. — [Sensai Freeletics review (competitor, cites help center)](https://www.sensai.fit/blog/freeletics-review)
- Adjustments come from post-session feedback and fixed "Adapt" options: less time, no equipment, or excluding up to two body areas. There is no free-text input. The Coach does **not** use heart rate or sleep, and Freeletics says the Coach "is not a real person that you can talk to." There is no chat. — [Sensai Freeletics review](https://www.sensai.fit/blog/freeletics-review)

**Zing Coach**
- The AI Coach proactively suggests goals and schedules. **Zing Vision** gives real-time camera form feedback, and **AI Body Scan** estimates body fat and lean mass from a phone camera. Workouts adapt to performance and fatigue, and the app reads Apple Health. No LLM is disclosed. — [Techpoint Africa 45-day review (labelled partnership content)](https://techpoint.africa/guide/zing-coach-ai-review/)

**Caliber**: primarily human coaching
- The free app has coach-designed plans, logging and analytics. Paid tiers add human coaches. Its AI angle is syncing training data **to ChatGPT and Claude** for insights. — [search summary of Caliber listing/reviews](https://apps.apple.com/us/app/caliber-strength-training/id1482405410); [BarBend Caliber review](https://barbend.com/caliber-fitness-app-review/)

**Future**: a human 1:1 remote coach (~$199/mo) built around Apple Watch, "not mainly an AI trainer". No AI coach announcement was found. — [Sensai best AI personal trainers](https://www.sensai.fit/blog/best-ai-personal-trainer-apps-2026)

**Ladder**: AI only in nutrition
- **Ladder Nutrition** launched in Oct 2025 with food logging and "AI-powered personalization". Smart Log estimates macros from a typed meal or up to 5 photos. Ladder describes its training as "coach-designed and program-based, not algorithm-generated." — [BusinessWire Oct 27 2025](https://www.businesswire.com/news/home/20251027087979/en/Ladder-Launches-Nutrition-Expanding-the-1-Strength-Training-App-Into-an-All-in-One-Destination-for-Strength-and-Smart-Fueling); [Sensai Ladder review](https://www.sensai.fit/blog/ladder-app-review-2026)
- Ladder was reported as #2 top-grossing Health & Fitness on the US App Store (vendor-written guide). — [chatty.fit guide](https://chatty.fit/guides/best-ai-personal-trainer-apps-2026)

**Apple Workout Buddy** (watchOS 26, announced June 2025): strength-relevant
- Supports Traditional and Functional Strength Training at launch and can be turned off per workout type. It was English-only at launch. It uses Apple Intelligence over live and historical workout data, rings and training load to give **motivational voice commentary**, using a generative TTS voice modeled on Fitness+ trainers. It needs an iPhone nearby. — [heise](https://heise.de/-10475361); [DC Rainmaker](https://dcrainmaker.com/2025/06/apple-watchos-26-announced-workout-buddy-and-more-explained.html); [BGR](https://bgr.com/2048525/watchos-26-workout-buddy-ai-features-disappointing)

**Newer LLM-chat "AI personal trainer" apps (2024–2026)**
- "Workout Buddy: AI Gym Coach" (third-party, not Apple): its chat coach "Buddy" reads the user's logged history, weekly volume, PRs and recovery to answer questions. It logs sets from the Watch or Dynamic Island, tracks RIR, and builds programs **from a photo**. — [App Store](https://apps.apple.com/us/app/workout-buddy-ai-gym-coach/id6771810116)
- Other examples seen: ChattyFit (chat-first coach), PRPath "Atlas" coach, SensAI, FitBot, Arvo, MyTrainer, Base Strength AI, Strength Coach AI. Most are small apps whose marketing pages double as comparison content. — [chatty.fit](https://chatty.fit/guides/best-ai-personal-trainer-apps-2026); [App Store FitBot](https://apps.apple.com/us/app/fitbot-ai-powered-fitness-chat/id6469784881); [App Store MyTrainer](https://apps.apple.com/us/app/-/id6612038194)
- Platform threat: **ChatGPT Health** (Jan 2026) can ingest Apple Health, MyFitnessPal and Garmin data and give workout suggestions. One commentator frames it as a threat to specialist apps. Will Ventures argues dedicated apps still win on function. — [the5krunner](https://the5krunner.com/2026/01/07/chatgpt-health-digital-god-fitness-openai/); [Will Ventures](https://www.willventures.com/blog/the-ai-personal-trainer)

### Inferences
- **The AI-washing spectrum** (my classification, from the evidence above):
  - **Algorithm, and says so:** Hevy Trainer ("do not rely on AI"); Gravl publishes its formulas despite the "AI Personal Trainer" name; RP publishes its rules and has not marketed them as AI on its own pages.
  - **Algorithm branded "AI":** JEFIT Adaptive Plan/NSPI, Boostcamp's "AI coach" (questionnaire builder), Gravl's store name, Evolve AI, RP in third-party listicles, and arguably JuggernautAI (the name), which is an RPE-autoregulation ruleset.
  - **Longer-standing ML claims, undisclosed:** Fitbod, Freeletics (85% accuracy claim, method not shown).
  - **Actual generative AI:** Apple Workout Buddy (generative voice and commentary, motivational rather than programming), HevyGPT, Caliber's and Liftosaur's integrations with ChatGPT/Claude, and the new chat-coach apps.
- The emerging pattern among incumbents is to **bolt an LLM onto the side** (HevyGPT, Caliber sync, Liftosaur MCP) rather than letting an LLM set weights. Deterministic progression stays the source of truth.
- Photo/text **import of workouts** via LLM appears mainly in small new apps (Workout Buddy "programs from a photo") and Liftosaur's AI-to-Liftoscript conversion. No major incumbent markets it.

### Gaps
- No official confirmation (or denial) of a Fitbod LLM chat coach. The exact date of the Fitbod price increase is unknown.
- Gymshark Training, Nike Training Club, Centr, Sweat and StrongLifts: no reliable 2025–2026 source on AI features was found. Search returned only low-quality SEO pages with conflicting claims, e.g. NTC "no personalization engine" vs "uses AI to adapt plans". — [getfitcraft](https://getfitcraft.com/compare/fitness-app-subscription-pricing-comparison-2026); [dilogs.ai](https://www.dilogs.ai/blog/how-nike-is-using-ai/)
- Muscle X (Dr. Muscle) feature details beyond the press-release headline were not retrieved (403).
- Gravl's AI form checker launch date and quality are unknown.
- I could not determine what model, if any, powers Zing Coach's coaching.

## Q2. What do users actually say (praise and complaints)?

### Takeaway
The dominant complaint across "AI" strength apps is **wrong or unrealistic weight suggestions**. The weights ignore real equipment increments, guess without known maxes, or swing too far, and users end up overriding them. That is followed by **lack of multi-week structure/randomness** (Fitbod), **reliance on subjective ratings** that beginners can't give accurately (RP pump, Juggernaut RPE), and, for subscription-heavy brands (Freeletics, Zing), **billing and renewal anger** that has nothing to do with the AI. Praise centers on variety, not having to plan, and auto-progression "just working" when the feedback loop is simple.

### Cited Findings

**Fitbod**
- Recurring r/fitbod complaint: suggestions ignore equipment, e.g. "Keeps giving dumbbell weights at 22.5 or 17.5" despite 5-lb increments (Jan 2024). A back-squat suggestion came in below a recent working set. — [fitnessaitrends quoting r/fitbod](https://fitnessaitrends.com/blog/is-fitbod-still-worth-it-2026/); [r/fitbod thread](https://reddit.com/r/fitbod/comments/1919w6d/1st_try_skeptical/)
- One user left for a rival that matched 2-kg increments, saying the issue went unaddressed "for at least 3 years" (Jun 2024). — [r/fitbod "Last rant - Alternatives"](https://reddit.com/r/fitbod/comments/1dcw2iv/last_rant_alternatives/)
- Users want to run "the same program for 4-8 weeks at a time". Generated workouts called "a bit random and incomplete at times." — [r/fitbod](https://reddit.com/r/fitbod/comments/1919w6d/1st_try_skeptical/)
- Aug 2026: a user who mostly runs saved workouts was told it is "not worth it". Another moved to Planfit at about 2/3 of the price. — [r/fitbod "Is it still worth it for me?"](https://reddit.com/r/fitbod/comments/1vm3d5l/is_it_still_worth_it_for_me/)
- Praise: "I like it for the variation that it gives me". Users like easy storage and stats, and breaking the habit of repeating the same routine. — [r/fitbod via fitnessaitrends](https://fitnessaitrends.com/blog/is-fitbod-still-worth-it-2026/)
- Expert tester: Olympic-lifting "weights and rep schemes seemed wildly off". The tester wanted to enter maxes, and found AI workouts "less than stellar". — [Garage Gym Reviews](https://www.garagegymreviews.com/fitbod-review)
- Ratings remain high: 4.8★ on iOS (285k+ ratings), 4.5★ on Google Play (31.2k). — [Garage Gym Reviews](https://www.garagegymreviews.com/fitbod-review)

**Hevy Trainer**
- A launch-video commenter questioned how accurate the rep-range and overload logic would be, and welcomed the "no AI" framing. — [YouTube launch video](https://www.youtube.com/watch?v=DcGawOfDqk4)
- No independent accuracy review of Trainer was found. Reviewer cons for Hevy overall include "no conversational AI coach" and occasional sync issues. — [PRPath (competitor)](https://prpath.app/blog/hevy-app-review-2026.html)

**Gravl**
- Store reviewers mostly praise the weight suggestions but say some need adjusting. One said "AI mode" was poor while the standard PPL templates worked. Another said a dumbbell variant's load was far too low compared with the barbell version, a cross-exercise carryover issue. — [Google Play listing reviews](https://play.google.com/store/apps/details?id=com.liteup.getgains); [Sensai Gravl review](https://www.sensai.fit/blog/gravl-app-review-2026)
- Rated 4.9★ in some regional App Store listings. — [App Store MX](https://apps.apple.com/MX/app/id6450921637)

**RP Hypertrophy**
- Praise: "I love how it changes weights, reps, and number of sets based on feedback". Users credit auto-progression for steady gains. Complaints include no rest timer (at the time) and limited customization. — [App Store reviews](https://apps.apple.com/us/app/rp-hypertrophy/id1555614554?see-all=reviews&platform=iphone)
- Criticism: reliance on "pump" ratings is hard for beginners and questionable for strength goals (competitor reviews, ~2024–25). — [dr-muscle.com RP review](https://dr-muscle.com/rp-hypertrophy-app-beginners/)
- A Trustpilot user called the logic "a simple calculation" that is easy to replicate and switched to MacroFactor Workouts. Most RP Trustpilot negativity concerns its human coaching and service, not the app. — [Trustpilot RP Strength](https://ch.trustpilot.com/review/renaissanceperiodization.com)

**JuggernautAI**
- Praised for programming quality, adaptive loading, community/Q&A and technique videos. Volume can feel excessive or unpredictable when users don't rate RPE honestly. There is no Apple Health or Garmin integration, rack calculator or timer. (Sourced to an unsourced "some users report" section; low evidentiary weight.) — [aitoolsbakery](https://aitoolsbakery.com/blog/juggernautai-review/)
- Assumes accurate RPE rating, which most beginners cannot do. — [aitoolsbakery best AI bodybuilding apps](https://aitoolsbakery.com/blog/best-ai-bodybuilding-apps/)
- G2: "not enough reviews". — [G2](https://www.g2.com/sellers/juggernautai)

**Dr. Muscle**
- Called "most scientifically rigorous AI workout app for hypertrophy" by one reviewer, who also lists **documented cancellation issues**. — [aitoolsbakery Dr. Muscle review](https://aitoolsbakery.com/blog/dr-muscle-review/)

**Evolve AI**
- Users who need high volume or highly tailored programs may be frustrated (lower-volume approach). Feedback on quality is mixed and thin. One Reddit thread asks if it's "a poor man's AI based program" (Jul 2023). — [dr-muscle.com (competitor)](https://dr-muscle.com/evolve-ai-app-review/); [r/strength_training mirror](https://lr.us.psf.lt/r/strength_training/comments/158cwkc/evolveai_a_poor_mans_ai_based_program_or_is_it)

**Freeletics**
- Trustpilot TrustScore 2.6 from ~3,098 reviews. Complaints are dominated by unexpected annual renewals and refused refunds, and Trustpilot notes the company "hasn't replied to negative reviews". App Store 4.6★ (22k), Google Play 4.2★ (261k). — [Sensai Freeletics review](https://www.sensai.fit/blog/freeletics-review); [Trustpilot](https://www.trustpilot.com/review/www.freeletics.com)
- Feedback is coarse: one reviewer had to mark a whole workout "too much" to flag a single exercise. Trustpilot reviewers called the coach "rubbish AI". — [Sensai](https://www.sensai.fit/blog/freeletics-review); [Trustpilot](https://www.trustpilot.com/review/www.freeletics.com)

**Zing Coach**
- Trustpilot (~48 reviews, ~3.5): unexpected renewal charges, "misleading advertising", weak support. iOS 4.8★ vs Google Play 3.9★. — [Trustpilot Zing](https://www.trustpilot.com/review/zing.coach?page=2); [herdailyfit](https://www.herdailyfit.com/programs/zing-coach/)
- In a 45-day test, form feedback caught back arch and uneven lifts but sometimes lagged or **flagged correct form as wrong**. The app froze mid-workout, Apple Health sync failed, swaps and rep ranges offered limited control, and the same exercise repeated for several days. — [Techpoint Africa](https://techpoint.africa/guide/zing-coach-ai-review/)

**Apple Workout Buddy**
- BGR found it "really helpful" for strength sessions. MacStories called it "too cheesy, too forced". Reviewers note it depends on the iPhone. — [BGR](https://bgr.com/2048525/watchos-26-workout-buddy-ai-features-disappointing); [MacStories](https://www.macstories.net/stories/watchos-26-the-macstories-review/3/); [heise](https://heise.de/-10475361)

### Inferences
- Complaints track **input fidelity**. Where the app lacks the user's real constraints (equipment increments, known maxes) or depends on ratings users can't give reliably (pump, RPE), suggestions feel wrong and users override them. Gravl's published fixes, snapping to equipment and scanning stack labels, read as a direct response to Fitbod's best-known complaint.
- Users want **multi-week program structure** more than daily novelty once past the beginner stage. Fitbod's randomness is praised by casual users and criticized by serious ones.
- For subscription-first "AI coach" brands, **billing practices damage trust more than AI quality does** (Freeletics, Zing, Dr. Muscle cancellations).
- I found almost no evidence of LLM-chat **hallucination** complaints for strength apps specifically, likely because the incumbents haven't put LLMs in the weight-setting path.

### Gaps
- Primary Reddit threads from r/fitness, r/weightroom and r/naturalbodybuilding on JuggernautAI, Dr. Muscle and RP could not be retrieved. The community sentiment above is second-hand.
- No systematic review-mining (e.g., counts of complaint categories) exists for these apps in public sources.
- No user-review evidence was found for JEFIT's Adaptive Plan/NSPI accuracy, Boostcamp's builder or Alpha Progression's generator beyond vendor and affiliate claims. One review said some experienced lifters "don't fully trust" JEFIT's AI yet, but it is unsourced. — [JEFIT search summary](https://www.jefit.com/blog/best-strength-training-apps-for-2026-7-options-tested-by-lifters)

## Q3. Which AI features are genuinely useful vs gimmicky; anything removed or rolled back?

### Takeaway
**Auto-progression with transparent, simple feedback** (RP, Hevy Trainer, Gravl's rep ladder, Juggernaut RPE) is the AI-adjacent feature users value and stick with. **Fully generated daily workouts** (Fitbod style) split opinion. **Camera form check, body scans and generative voice commentary** are seen as novel but unreliable or "cheesy". Chat coaches are mostly a differentiation pitch from new entrants. No clear case of a major Western strength app removing an AI feature was found. The visible "rollback" is rhetorical: Hevy deliberately positions Trainer as *not* AI.

### Cited Findings
- Hevy explicitly disclaims AI for Trainer, and a launch commenter welcomed this. — [Hevy Help](https://help.hevyapp.com/hc/en-us/articles/38385724273047-Hevy-Trainer-Explained-How-It-Builds-Your-Workout-Program); [YouTube](https://www.youtube.com/watch?v=DcGawOfDqk4)
- RP's auto-progression is the most-praised element in App Store reviews. — [App Store](https://apps.apple.com/us/app/rp-hypertrophy/id1555614554?see-all=reviews&platform=iphone)
- A Gravl user said "AI mode" was poor and fixed templates were better. — [Sensai Gravl review](https://www.sensai.fit/blog/gravl-app-review-2026)
- Zing's form monitoring sometimes misjudged correct form. — [Techpoint](https://techpoint.africa/guide/zing-coach-ai-review/)
- Apple Workout Buddy is "too cheesy, too forced". — [MacStories](https://www.macstories.net/stories/watchos-26-the-macstories-review/3/)
- Freeletics' AI "Adapt" options are fixed menus, not free text, and the Coach ignores health data. — [Sensai](https://www.sensai.fit/blog/freeletics-review)
- Fitbod: users allege missing gym profiles, equipment weights and workouts (Jun 2024), unconfirmed on current builds. No feature removal was confirmed. — [fitnessaitrends](https://fitnessaitrends.com/blog/is-fitbod-still-worth-it-2026/)
- Ladder deliberately keeps training "coach-designed … not algorithm-generated" and confines AI to nutrition logging, while ranking near the top in US grossing. — [Sensai Ladder](https://www.sensai.fit/blog/ladder-app-review-2026); [chatty.fit](https://chatty.fit/guides/best-ai-personal-trainer-apps-2026)

### Inferences
- The market signal is that **human-designed programs plus algorithmic progression** (Ladder, Hevy Trainer, RP, Boostcamp's library) are commercially at least as strong as "AI-generated" plans. "Not AI" has become a selling point for serious lifters.
- The AI features likely to be judged useful are ones that **reduce friction without taking control away**: next-load suggestions the user can override, equipment-aware rounding, LLM routine drafting and import. The ones judged gimmicky make claims that are hard to check (body-fat scans, "learning" coaches, motivational voice).

### Gaps
- No documented example was found of a Western strength app publicly removing an AI or chat feature. Absence of evidence is not evidence of absence.
- There is no data on usage or retention of LLM chat features in strength apps.

## Q4. Pricing of AI tiers and AI as a paywall driver

### Takeaway
"AI" (generation plus auto-progression) is the main thing behind the paywall almost everywhere. Logging is free or cheap, and personalized plans or next-weight suggestions are paid. Price bands are clear: cheap tracker-pro tiers (~$24–70/yr: Hevy, Strong, Boostcamp, JEFIT), mid-priced generators (~$80–100/yr: Fitbod, Gravl, Zing), premium autoregulated programs ($35–50/mo: JuggernautAI, Dr. Muscle), and human-coach hybrids (~$199/mo: Future). Fitbod raised its prices recently, and users cite cheaper rivals.

### Cited Findings
- **Fitbod:** $15.99/mo, $95.99/yr. Older $12.99/$79.99 tiers still appear, implying a recent rise. No free version. The trial is listed as 7 days and as 3 workouts in different places, a conflict. — [fitnessaitrends](https://fitnessaitrends.com/blog/is-fitbod-still-worth-it-2026/); [Garage Gym Reviews](https://www.garagegymreviews.com/fitbod-review)
- **Hevy Pro:** $2.99/mo, $23.99/yr, $74.99 lifetime. Trainer and HevyGPT are Pro. The free tier caps at 4 routines, 3 months of history and 7 custom exercises. — [PRPath](https://prpath.app/blog/hevy-app-review-2026.html)
- **Strong:** $4.99/mo or $29.99/yr. No AI. Free tier capped at 3 routines. — [PRPath](https://prpath.app/blog/hevy-app-review-2026.html)
- **JEFIT Elite:** ~$12.99/mo or $69.99/yr. Adaptive Plan is Elite-only. — [Sensai Jefit vs Hevy](https://www.sensai.fit/blog/jefit-vs-hevy-2026); [App Store](https://apps.apple.com/app/id449810000)
- **Boostcamp Pro:** $59.99/yr or $11.99/mo, with a 7-day trial (another page says "from $4.99/mo"). The personalized builder and auto-progression are Pro. — [Boostcamp Pro](https://boostcamp.app/pro); [Boostcamp premium](https://www.boostcamp.app/premium)
- **Alpha Progression:** the generator and weight/rep recommendations are Pro; tracking is free. Price not retrieved. — [Alpha Progression blog](https://alphaprogression.com/en/blog/alpha-progression-vs-boostcamp)
- **Gravl:** ~$14.99/mo, $79.99/yr in the US (another source lists $59.99–$89.99/yr tiers; a 2025 source lists $10.99/$59.99). Three free workouts, then a paywall. A macros bundle and lifetime option exist. — [Sensai Gravl](https://www.sensai.fit/blog/gravl-app-review-2026); [Gravl help](https://gravl.ai/help/gravl-workouts-macros-bundle)
- **JuggernautAI:** $34.99/mo or $349.99/yr, with a 2-week trial (sources conflict on 7 vs 14 days). — [aitoolsbakery](https://aitoolsbakery.com/blog/juggernautai-review/)
- **Dr. Muscle:** $48.99/mo or $399.99/yr (varies by region). — [App Store](https://apps.apple.com/us/app/-/id1073943857)
- **Evolve AI:** App Store shows $64.99 and $219.99/yr subscriptions. Another roundup says $14.99/mo, which conflicts. — [dr-muscle.com](https://dr-muscle.com/evolve-ai-app-review/); [App Store](https://apps.apple.com/us/app/-/id1631174176)
- **Freeletics:** no monthly plan; 3/6/12-month terms at $34.99–$79.99 (Coach) and $49.99–$89.99 (bundle). Personalized plans require a subscription. The 14-day refund covers only the first purchase. — [Sensai Freeletics](https://www.sensai.fit/blog/freeletics-review)
- **Zing:** $9.99/mo or $99.99/yr. The body scan may be a separate fee. — [Techpoint](https://techpoint.africa/guide/zing-coach-ai-review/)
- **Future:** ~$199/mo (human coach). — [Sensai](https://www.sensai.fit/blog/best-ai-personal-trainer-apps-2026)
- **Ladder:** AI nutrition launched free for existing members. — [Sensai Ladder](https://www.sensai.fit/blog/ladder-app-review-2026)

### Inferences
- The free/paid boundary across the market is consistent: **record = free, recommend = paid**. That leaves "free logging with no lock-in" (Hevy free, Strong, Setgraph, Liftosaur) as a crowded but trusted segment. Paying for AI is justified mainly when the progression is visibly better than a spreadsheet.
- Price sensitivity is real at the ~$96/yr point. Fitbod users cite cheaper rivals, while Hevy undercuts at $24/yr with a comparable auto-progression feature.
- Apps whose free tier only covers a handful of workouts (Gravl, Fitbod) depend on the AI promise for conversion, so suggestion quality directly drives churn.

### Gaps
- Alpha Progression, Caliber paid-tier, Centr, Sweat, NTC (free), Gymshark Training and StrongLifts pricing was not verified in this pass.
- Conversion and retention figures for AI tiers are not public.

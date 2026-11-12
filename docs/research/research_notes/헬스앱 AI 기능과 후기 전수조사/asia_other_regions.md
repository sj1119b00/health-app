# AI features in fitness/health apps outside the English-language West and Korea (China, Japan, India, SEA/LatAm/Middle East/continental Europe) — census as of Nov 2026

Research date: 2026-11-05. Method: about 19 web searches and fetches. Most findings come from company filings and press releases, Chinese, Japanese and Indian trade or financial press, and review and affiliate sites. Every item that rests on one secondary or AI-generated source is flagged. Reviews are paraphrased, and quotes are kept under 15 words.

## Q1. What AI features exist, on which LLM/vendor, and are they free or paid? (app-by-app census)

### Takeaway
China leads on agentic coaching tied to in-house models. Keep has gone "All in AI" with its coach 卡卡 (Kaka) and its own Keepace.ai model, and in Aug 2026 it added a separate ¥88/month "超级AI会员" (Super AI membership). Phone and wearable makers (Huawei, Xiaomi) bolt third-party LLMs onto their health apps: DeepSeek, Pangu, iFlytek and Ant's 阿福. Japan's AI is almost all nutrition: photo or voice meal logging plus AI dietitian advice, sold through cheap tiered subscriptions. India's leader HealthifyMe runs Ria on OpenAI, with live voice and camera. Europe and LatAm locals add chat coaches inside existing subscriptions.
(KR 요약: 중국=자체 대형모델·AI 전용 고가 요금제, 일본=식사기록·AI 영양사 중심, 인도=OpenAI 기반 음성·카메라 코치, 유럽·남미=기존 구독에 대화형 코치 추가)

### Cited Findings

**China — Keep (卡卡 / Kaka, Keepace.ai)**
- Keep announced its "All in AI" strategy in Feb 2025, repositioning from a content platform to an "AI-powered, data-driven fitness agent." — [HKEX FY2025 results announcement (2026-03-25)](https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0325/2026032500119.pdf); [Gelonghui](https://m.gelonghui.com/news/5194269)
- A May 20, 2025 upgrade gave Kaka AI plan generation, real-time training guidance, workout-data logging, diet logging and evaluation, image recognition and voice guidance. — [Sina Finance 2025-05-20](https://finance.sina.com.cn/stock/roll/2025-05-20/doc-inexfeny1295267.shtml); [Tencent News](https://news.qq.com/rain/a/20250520A07WXC00)
- **Aug 2026: "超级AI会员" (Super AI membership)** at ¥88/month, ¥238/quarter or ¥798/year, sold on top of regular VIP (¥12.5/month, ¥148/year). It includes AI voice-interactive running (ask questions, adjust the metronome or cadence, switch music, all by voice mid-run), eat-train-sleep integrated analysis, a "body age" assessment, and an "AI PB coach" that builds race targets and plans from past data. There is a ¥9 first-month trial. — [SMZDM post (flagged by the site as AI-generated, compiled from other sources)](https://post.smzdm.com/p/ad7mo9qn/)
- Model: Keep's own sports-health large model **Keepace.ai**, reportedly filed with national and Beijing regulators in Aug 2026. No third-party LLM is named. — [SMZDM](https://post.smzdm.com/p/ad7mo9qn/) (single source, not independently verified)

**China — 薄荷健康 Boohee**
- Boohee builds a diet-specific LLM from a general-purpose base model plus diet-domain fine-tuning. The official site claims a 1.5M+ food database, nutrition scoring, key-nutrient analysis, personalized recipes and about 1M AI model calls per day. — [ai.boohee.com diet solution page](https://ai.boohee.com/solution/diet/)
- CEO 马海华 (Ma Haihua) described an LLM-driven "integrated weight-loss" model that combines exercise, diet and, where needed, medication (GLP-1 context). It also works as an assistant tool for weight-loss doctors. The company claims it is built on nearly 1M real users' data and that users lose about 10% of body weight in roughly 3 months (company claim, not independently verified). — [China Wealth/cfbond 2025-03-05](https://www.cfbond.com/2025/03/05/991079745.html?id=15656); [Sina Finance](https://finance.sina.com.cn/jjxw/2025-03-05/doc-inenrcyc8773834.shtml)
- Boohee's international AI app **maxbud** reportedly ranked #1 among GLP-1-specific apps in the UK, Australia, Canada, Sweden and Denmark (company-sourced claim). — [cfbond](https://www.cfbond.com/2025/03/05/991079745.html?id=15656)

**China — Huawei Health (华为运动健康) / 小艺 Celia**
- Huawei's assistant 小艺 has integrated DeepSeek. — [China Fund News](https://www.chnfund.com/article/AR51f4e29e-1754-3461-8a93-3a17e7e42b7e)
- On HUAWEI WATCH 5, wrist-side 小艺 uses the Pangu and DeepSeek models. It can voice-control 100+ workout functions and 15 health apps. Saying "开始跑步" ("start running") starts a run that reports heart rate and intervals. — [Zhihu column on WATCH 5](https://zhuanlan.zhihu.com/p/1916171651520898805); [Huawei Celia page](https://consumer.huawei.com/cn/mobileservices/celia/)
- iFlytek's medical AI **讯飞晓医** was the first health AI app integrated into 小艺 (Feb 2025). — [China.com 2025-02-12](https://m.tech.china.com/hea/article/20250212/022025_1636623.html)

**China — Xiaomi 小米运动健康 (Mi Fitness)**
- In Jan 2026 Xiaomi's health app added in-context calls to **Ant Group's 蚂蚁阿福** AI on the sleep and heart-rate screens. It gives personalized interpretation across six areas: sleep, mental health, sports-injury rehab, nutrition/weight loss and others. — [ITBear 2026-01](https://www.itbear.com.cn/html/2026-01/1097069.html)

**China — 咕咚 Codoon**
- Codoon's AI is an "AI running training engine" with a virtual pace rabbit (配速兔子), a pace-stability score and improvement courses. Some AI features are members-only. — [Codoon App Store listing](https://apps.apple.com/hn/app/%E5%92%95%E5%92%9A-%E8%B7%91%E6%AD%A5%E7%9B%B4%E6%92%AD%E8%BF%90%E5%8A%A8ai%E5%81%A5%E8%BA%AB%E8%AE%AD%E7%BB%83/id453480684?l=en-GB)

**China — general LLM context**
- In China's consumer AI market, 豆包 Doubao had 226M MAU and DeepSeek 135M (QuestMobile, Dec 2025). 千问 Qwen passed 30M MAU within 23 days of its public beta on 2025-11-17. — [Guancha](https://www.guancha.cn/economy/2026_03_03_808630.shtml); [Jiemian](https://www.jiemian.com/article/13762003.html)

**Japan — あすけん asken (AI 栄養士 "未来さん")**
- Generative AI improved asken's "AI image analysis" for meal photos; accuracy rose 25% over the previous version after about 4 months of testing (May 2025). — [PR TIMES (asken)](https://prtimes.jp/main/html/rd/p/000000186.000058653.html)
- An Oct 2025 release introduced "話して記録" (speak-to-log meals by voice) among other new AI features. — [PR TIMES 2025-10-20](https://prtimes.jp/main/html/rd/p/000000212.000058653.html)
- **"プレミアムPlusプラン" (Premium Plus) launched 2026-07-29 at ¥980/month.** It raises the AI meal-consultation (AI食事相談) allowance from 10 to 90 sessions per month. — [Mynavi News 2026-07-30](https://news.mynavi.jp/article/20260730-4756493/)
- Regular Premium is cited at about ¥580/month (older articles say ¥480), with a reported price rise in Aug 2026. Free users get one AI advice per day (end of day), while paid users get advice after every meal. — [calorix.ai comparison](https://calorix.ai/ja/compare/asken-premium-price/); [cocohouse](https://cocohouse.site/3011/); [otokurashi](https://otokurashi.jp/asuken/) (affiliate or competitor sites, so verify in-app)

**Japan — カロミル Calomeal**
- Calomeal logs meals from one photo; image-analysis AI calculates the nutrients automatically. — [renue 2026 guide](https://renue.co.jp/posts/ai-diet-weight-management-calorie-app-guide-2026)
- On 2025-10-28 it launched customizable "AIアドバイス" and "AIアドバイスチャット" (an AI advice chat). — [Calomeal press release 2025-10-28](https://www.calomeal.com/pressrelease/20251028.html)
- On 2026-05-20 it added "たけまりチャットbot", an AI persona of fitness instructor 竹脇まりな (Takewaki Marina), so a celebrity trainer is available as an AI chat. — [Calomeal press release 2026-05-20](https://www.calomeal.com/pressrelease/20260520.html)

**Japan — FiNC**
- Its "AI coach" gives combined advice across exercise, diet and sleep, and the app bundles meal logging, steps, sleep, weight and workout videos. FiNC Plus costs ¥480/month or ¥1,950 per half-year. — [issin.cc comparison 2026](https://issin.cc/blogs/article/asken-calomeal-finc-welly-motivation-comparison-2026) (affiliate blog)

**India — HealthifyMe / Healthify (Ria)**
- Dec 2, 2025: Ria was upgraded to **real-time voice and camera conversation**. Pointing the camera at food identifies and logs it. Ria also gives day/week/month health overviews from fitness, sleep and CGM data, logs a whole meal from one description, and scans the photo gallery to suggest meals the user forgot to log. Healthify also demoed Ray-Ban Meta glasses. — [TechCrunch 2025-12-02](https://techcrunch.com/2025/12/02/healthify-upgrades-its-ai-assistant-ria-with-real-time-conversation-capabilities)
- Vendor: the conversational mode runs on **OpenAI** (Realtime API). Ria handles 50+ languages, including 14 Indian languages and code-mixed input such as Hinglish. — [TechCrunch](https://techcrunch.com/2025/12/02/healthify-upgrades-its-ai-assistant-ria-with-real-time-conversation-capabilities); [SMEStreet on Ria Voice](https://smestreet.in/technology/healthify-unveils-ria-voice-real-time-ai-coaching-platform-10871626)
- Pricing: a **US AI plan at $20/month** (updated Ria plus meal planning). Indian pricing was not stated. — [TechCrunch](https://techcrunch.com/2025/12/02/healthify-upgrades-its-ai-assistant-ria-with-real-time-conversation-capabilities)
- Historical: "Snap" photo food recognition was upgraded with GPT-4 Vision (about 2023–24). — [OpenAI case study](https://openai.com/index/healthify/)

**India — Ultrahuman (Bengaluru)**
- **Jade**, announced 2026-02-27 with Ring PRO, is billed as a "real-time biointelligence AI." It reads data across Ring, Blood Vision, Home and the M1 CGM, can start guided breathwork, and can trigger AFib detection. It is rolling out to all users, including owners of older rings; Ring PRO itself is not sold in the US because of the Oura patent dispute. — [Fitt Insider press release](https://insider.fitt.co/press-release/ultrahuman-unveils-ring-pro-with-category-defining-15-day-battery-and-jade-worlds-first-real-time-biointelligence-ai/); [Gadgets & Wearables 2026-03-17](https://gadgetsandwearables.com/2026/03/17/ultrahuman-jade-ai/)

**India — Cult.fit**
- The only concrete recent AI item found is an AI customer-support agent built with vendor NuPlay; the vendor reports 95% resolution. — [NuPlay case study](https://www.nuplay.ai/customer-stories/how-cult-fit-delivered-smarter-support-for-a-seamless-customer-experience)
- Historical: Cult gyms launched an "AI trainer" / Smart Workout Plan when the company opened its own gyms, which is older and not 2025-era. — [Inc42](https://inc42.com/buzz/fitness-startup-cult-fit-opens-own-gyms-with-ai-trainer-eyes-franchise-model/)

**India — Fittr**
- Sources describe only generic "AI-powered tools" alongside a smart ring and scale. No named AI coach and no 2025–26 AI launch was found. — [BioSpectrum India](https://biospectrumindia.com/features/85/21051/startupoftheday-145-fittr.html)

**LatAm / global B2B — Wellhub (ex-Gympass, Brazil-founded)**
- **Wellhub AI (beta)** is a chat-based wellness coach built on behavioral science. It builds weekly wellness routines, finds gyms and studios near home or work, and sets goals with plans (page updated 2025-12-05). — [Wellhub blog](https://wellhub.com/en-us/blog/product-releases/try-wellhub-ai-beta/); [Athletech News](https://athletechnews.com/wellhub-ai-personalized-wellness-routines/)
- An independent review calls it helpful but "not autonomous"; it does not program workouts itself. — [agent-finder review](https://agent-finder.co/reviews/wellhub)

**Europe — Freeletics (Germany)**
- **Coach+**, a conversational AI pilot inside the Coach tab, answers questions on exercises, nutrition and injuries. The workout-generation algorithm dates to 2020. AI is included in the subscription, at about $34.99–$79.99 for Training Coach plans on the US App Store (per a competitor's Oct 2026 review). — [Freeletics blog](https://www.freeletics.com/en/blog/posts/freeletics-coach-plus/); [BusinessWire 2020](https://www.businesswire.com/news/home/20201118005804/en/); [SensAI review (competitor)](https://www.sensai.fit/blog/freeletics-review)

### Inferences
- In China, monetization is shifting from "content membership" to a **separate premium AI tier** (Keep's ¥88/month is about 7x its regular VIP). In Japan, asken does the same at a much lower price (¥980 Premium Plus), metering AI by consultation count (10 vs 90 per month). Metered AI quotas look like an emerging pricing pattern in Asia.
- Chinese hardware makers mostly use outside models (DeepSeek, Pangu, iFlytek, Ant 阿福), while vertical apps (Keep, Boohee) promote in-house or fine-tuned models, partly for regulatory filing (备案) and branding.
- Voice is the common AI interface across regions: Keep's voice running, asken's 話して記録, Healthify's Ria Voice, Huawei's wrist 小艺.

### Gaps
- **Not found or not verified:** SOELU, LEAN BODY, Tanita, NTT/LINE health AI (Japan); Fittime, 小红书 AI fitness tools, Douyin AI coaches, any confirmed Doubao, Qwen or DeepSeek integration in a vertical fitness app (China); StepSetGo; Smart Fit Brazil's app AI; Gymondo; Kinastic; Vingroup/Grab health. Searches returned nothing usable, so absence of evidence should not be read as absence of features.
- asken's AI dietitian's underlying LLM vendor is not disclosed in the sources found. Calomeal's vendor is also unknown.
- Keepace.ai's details (base model, parameters) come only from an AI-compiled SMZDM post.
- Ria's India pricing for the AI plan was not found.

## Q2. Local user reception: recurring praise and complaints

### Takeaway
Reception centers on **price and paywalls more than AI quality**. Chinese users attack Keep's membership tiering and the move of formerly free features behind paywalls. Japanese users like asken's habit-forming logging but say numeric nutrition targets cause stress. Healthify's negative reviews are about refunds, billing and human-coach quality, not Ria. Little organic review data specifically about the AI was found.
(KR 요약: AI 성능보다 요금·유료화 불만이 지배적; 일본은 기록 습관 형성 호평·수치 스트레스 불만; 인도는 환불·결제 불만)

### Cited Findings
- **Keep (China):** A Zhihu user called the tiered membership greedy, roughly "吃相太难看了…正准备寻找替代软件" ("ugly money-grab… looking for a replacement app"). Another Zhihu answer (Oct 2026) promoted a free alternative as "比keep强百倍" ("a hundred times better than Keep"). — [SMZDM compilation](https://post.smzdm.com/p/ad7mo9qn/)
- **Keep (China), praise:** A user was delighted when the body-age test put them 3 years younger, "开心了一整晚" ("happy all night"). The reviewer says the AI suits beginners who fear wrong form or can't plan their own training. — [SMZDM](https://post.smzdm.com/p/ad7mo9qn/)
- **Keep (China):** 应用宝 (Tencent app store) reviews include complaints that features that were once free now cost money. — [应用宝 Keep reviews](https://sj.qq.com/appdetail/com.gotokeep.keep/review) (summarized via search; the page was not fully fetched)
- **asken (Japan):** Store ratings are reportedly 4.4 (App Store) and 4.3 (Google Play), but the review site みん評 averages 2.90 across 56 reviews. Praise: logging is fun and keeps users going. Complaints: cutting calories becomes the goal itself, and quantified nutrients make users fixate. — [みん評](https://minhyo.jp/asken); [subsc-life-note review](https://subsc-life-note.com/asken/)
- **HealthifyMe (India/global):** Trustpilot and PissedConsumer complaints focus on refunds refused or stalled past undisclosed windows, cancellations after auto-debit, coaches changing without continuity, and one claim that diet plans looked "copied from ChatGPT". PissedConsumer averages 1.3 across 50 reviews. — [Trustpilot](https://www.trustpilot.com/review/www.healthifyme.com); [PissedConsumer](https://healthifyme.pissedconsumer.com/review.html); [Voxya](https://voxya.com/consumer-complaints/healthifyme-is-not-cancelling-my-subscription-/235395)
- **Wellhub AI:** A reviewer found it helpful for habits and gym finding, but it does not program workouts. — [agent-finder](https://agent-finder.co/reviews/wellhub)

### Inferences
- In every region, users judge AI fitness features mostly through **pricing fairness**. Moving existing features behind a new AI paywall (Keep) produces the loudest backlash.
- For human-plus-AI hybrids (Healthify), complaints that AI-made plans are generic or "ChatGPT-copied" hurt trust in the paid human coaching too.

### Gaps
- Organic 小红书, 微博 and 知乎 threads specifically about Kaka's accuracy were not retrieved directly; Chinese sentiment comes mainly from one AI-compiled SMZDM post.
- No Indian Play Store or Reddit reviews specifically about Ria's accuracy were found.
- No Japanese reviews of Calomeal's AI chat or FiNC's AI coach were found. No Huawei or Xiaomi AI health reviews were found.

## Q3. Business data tied to AI (Keep, Healthify, asken)

### Takeaway
Keep reached its first annual adjusted profit in 2025 while revenue, MAU and subscribers fell. Its AI shows engagement, not yet revenue: 1.3M users with AI plans and 69% next-day retention on one feature. asken's cumulative members grew from 12M to 13M in six months in 2025. Healthify has 45M+ registered users but only "a few million" MAU, and no Ria usage numbers have been disclosed recently.
(KR 요약: Keep은 흑자 전환했지만 매출·구독자는 감소, AI는 참여 지표만 공개; asken 누적 1,300만; Healthify는 등록 4,500만+·월활성 수백만)

### Cited Findings
- **Keep FY2025:** revenue RMB 1.637B (−20.7% YoY); first adjusted net profit since listing, RMB 25.22M (vs −RMB 470M in 2024); gross margin 52.2%; average MAU about 21.8M; average monthly subscribing members 2,742K (vs 3,162K in 2024); penetration 12.6% (vs 10.6%). — [HKEX FY2025 announcement](https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0325/2026032500119.pdf); [Gelonghui](https://m.gelonghui.com/news/5194269) (Gelonghui gives both 2.70M and 2.74M subscribers)
- **Keep AI metrics:** Kaka generated personalized plans for 1.3M+ users by end-2025 (Yicai: 1.32M). Kaka's data-analysis feature has 69% next-day retention. Core AI DAU passed 150K by end-July 2025. — [Gelonghui](https://m.gelonghui.com/news/5194269); [Yicai](https://www.yicai.com/news/103058619.html); [Keep 2025 interim PR](https://www.prnewswire.com/news-releases/keep-inc-announces-2025-interim-results-302537682.html)
- **Keep H1 2025:** revenue RMB 821.8M (−20.8% YoY), which Keep attributed to its strategic transformation with an all-out focus on AI. — [PR Newswire interim](https://www.prnewswire.com/news-releases/keep-inc-announces-2025-interim-results-302537682.html)
- **Keep H1 2026 (secondary):** average MAU fell from about 22.5M to 18.58M; Keep says it is deliberately filtering out low-intent users. Online membership and paid content revenue was RMB 247M (−26.9%), while own-brand products rose 21.7% to RMB 483M. Voice-pacing calls exceeded 21M, and daily token calls rose from 8.4B (Mar) to 18.5B (Jul). — [SMZDM (AI-compiled; primary would be the HKEX 2026 interim)](https://post.smzdm.com/p/ad7mo9qn/); HKEX interim filing exists but was not fetched: [HKEX 2026-08-24](https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0824/2026082400211.pdf)
- **Founder framing:** Wang Ning said profitability was "no accident" and that AI could unlock 10x growth. — [Pandaily](https://pandaily.com/keep-founder-wang-ning-profitability-no-accident-ai-poised-to-unlock-10x-growth)
- **asken:** cumulative members passed 12M (Apr 2025) and 13M (Oct 2025), a gain of more than 1M in about 6 months, attributed alongside AI features such as 話して記録. About 70% of users are women, mainly in their 20s–30s. asken claims No.1 in Japan's "Nutrition & Diet" genre for 2025 downloads, revenue and active users. — [PR TIMES 2025-10-20](https://prtimes.jp/main/html/rd/p/000000212.000058653.html); [asken news](https://www.asken.inc/news/20251020-1300); [PR TIMES 2025 No.1](https://prtimes.jp/main/html/rd/p/000000222.000058653.html)
- **Healthify:** 45M+ registered users and "a few million" monthly actives (Dec 2025). — [TechCrunch](https://techcrunch.com/2025/12/02/healthify-upgrades-its-ai-assistant-ria-with-real-time-conversation-capabilities)
- **Healthify (historical):** before GPT-4V, Snap was used for only about 10–20% of logging; after the upgrade, users tracked food 50% more often with Snap. — [OpenAI case study](https://openai.com/index/healthify/)
- **Boohee:** about 1M AI model calls per day (company site). — [ai.boohee.com](https://ai.boohee.com/solution/diet/)
- **Wellhub:** payouts to gyms doubled in 2025 (no AI-attributed metric). — [Wellhub press release](https://wellhub.com/en-us/blog/press-releases/wellhub-is-driving-a-new-era-of-fitness/)

### Inferences
- Keep's AI pivot so far coincides with **shrinking subscription revenue and MAU**. Profit came mainly from cost cuts and hardware/consumer products, not AI subscriptions. The Aug 2026 Super AI tier is the first direct attempt to charge for AI, and its results are unknown.
- asken's growth suggests that **lowering logging friction** (photo, voice) drives acquisition in Japan's nutrition-first market.

### Gaps
- No revenue figure has been disclosed for Keep's Super AI membership, asken Premium Plus or Healthify's US AI plan.
- asken's paid-subscriber count was not found; only cumulative registrations are public.
- A third-party claim that Ria resolves 77% of queries autonomously is unverified and excluded. Wikipedia's claim of a Healthify–Berry Street merger (Aug 2026) could not be confirmed.

## Q4. Distinctive regional patterns

### Takeaway
- **China:** state-filed in-house vertical LLMs, agentic plans, AI as a separate premium tier, and hardware makers routing health data to outside LLM agents (DeepSeek, Ant 阿福).
- **Japan:** nutrition-AI dominance with character-led AI dietitians (asken's 未来さん) and celebrity-trainer AI personas (Calomeal × 竹脇まりな).
- **India:** multilingual, code-mixed voice and camera AI on OpenAI, and wearable-centric AI (Ultrahuman Jade).
- **Europe/LatAm locals:** chat coaches folded into existing subscriptions or B2B benefits (Freeletics Coach+, Wellhub AI).

### Cited Findings
- China's in-house model plus regulatory filing: Keepace.ai. — [SMZDM](https://post.smzdm.com/p/ad7mo9qn/)
- China's domain fine-tuned model: Boohee's "通用大模型基座 + 饮食垂直领域微调" (general LLM base + diet-domain fine-tuning). — [ai.boohee.com](https://ai.boohee.com/solution/diet/)
- China's hardware makers call outside LLMs: Huawei (DeepSeek, Pangu, iFlytek 晓医) and Xiaomi (Ant 阿福). — [China Fund News](https://www.chnfund.com/article/AR51f4e29e-1754-3461-8a93-3a17e7e42b7e); [ITBear](https://www.itbear.com.cn/html/2026-01/1097069.html)
- China and the GLP-1 link: Boohee's integrated weight-loss model and maxbud. — [cfbond](https://www.cfbond.com/2025/03/05/991079745.html?id=15656)
- Japan's AI persona approach: たけまりチャットbot. — [Calomeal 2026-05-20](https://www.calomeal.com/pressrelease/20260520.html)
- Japan's metered AI consultations: asken Premium Plus (90 per month). — [Mynavi](https://news.mynavi.jp/article/20260730-4756493/)
- India's multilingual code-mixing (14 Indian languages, Hinglish). — [TechCrunch](https://techcrunch.com/2025/12/02/healthify-upgrades-its-ai-assistant-ria-with-real-time-conversation-capabilities)

### Inferences
- **Workout-logging-centric AI** (strength-set logging and progression), which is GritSet's domain, is notably absent from the Asian leaders found here. Chinese AI centers on running, voice and plans; Japanese AI on diet; Indian AI on diet and wearables. Keep's Kaka is the closest analogue, and its users' main complaint is the paywall.
- The cross-region lesson for a free, ad-free logging app: **putting existing features behind a new AI paywall** is the clearest trigger for negative reviews (Keep).

### Gaps
- Whether Chinese "AIGC content generation" (AI-generated workout videos and courses) is widespread could not be confirmed with sources in this pass.
- No Middle East or Southeast Asian (Vingroup, Grab) fitness-AI examples were found.

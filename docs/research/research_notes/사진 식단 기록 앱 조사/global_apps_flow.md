# Global photo-based calorie/macro tracking apps: product flow and UI (state as of 2025-2026)

Research date: 2026-11-19. Apps covered: Cal AI, MyFitnessPal (Meal Scan), Lose It! (Snap It), SnapCalorie, Foodvisor, MacroFactor (MacroFactor AI), Cronometer (Photo Logging), Fitia, plus MyNetDiary / FatSecret / Diet AI from one hands-on comparison.

Source-quality note for the report writer: many 2026 search hits are SEO/competitor blogs (Nutrola, NutriScan, calorie-trackers.com). They are used below only where flagged. Primary sources used: MacroFactor help center and blog, Cronometer blog, Lose It! press release, App Store listings (Cal AI, SnapCalorie), MyFitnessPal blog (via search snippet; direct fetch returned 403). Two official help pages (MyFitnessPal blog, Cronometer Zendesk) could not be fetched directly (HTTP 403), so their content comes from search-result summaries.

## 1. Exact step-by-step flow per app (capture/upload -> recognition -> result -> correction -> save)

### Takeaway
Every app follows the same skeleton: "+" button -> pick photo mode -> shoot or upload -> AI returns a list of detected foods with portions -> user reviews/edits -> one confirm tap to log. The fastest documented path is about 4 taps (+, mode, shutter, log); none of the apps logs without a review screen in between.

### Cited Findings
**MacroFactor (MacroFactor AI) - official help article**
- Flow: tap "+" -> tap "AI" (can be added to favorites via Shortcuts & Toolbar settings) -> on the AI Food Log tab choose an input method -> app analyzes and opens the "Plate" view -> review/edit entries -> tap "Log Foods". — [MacroFactor Help: AI food logging](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)
- Three input methods: "Photo" (take new photo), "Photo & Text" (photo plus description, recommended for complex meals), "Upload" (existing photo from library). — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)
- One photo can capture several packaged/branded products at once; they are matched against MacroFactor's database instead of scanning each barcode. — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)

**Cronometer (Photo Logging) - official blog, published 8 Sep 2025**
- Flow: tap the plus button at the bottom -> select "Photo Log" -> snap or upload a photo -> review scanned results and adjust -> add to Diary. — [Cronometer blog: Photo Logging a meal](https://cronometer.com/blog/?p=57763)
- Photos uploaded later use the image's timestamp so the entry is logged at the correct time in the Diary. — [Cronometer blog](https://cronometer.com/blog/?p=57763)
- Timeline: announced in a September 2025 press release as a Gold feature; Cronometer's update blog describes a beta followed by a February 2026 release (per search summary of the pages; not fetched directly). — [Cronometer press release via finanzen.net](https://www.finanzen.net/nachricht/aktien/cronometer-launches-premium-photo-logging-fast-verified-nutrition-tracking-for-real-life-14808068); [Cronometer updates blog](https://cronometer.com/blog/cronometer-updates-whats-new-improved)

**MyFitnessPal (Meal Scan)**
- Official blog flow (via search summary; direct fetch 403): open the logging screen and tap "Scan a Meal" -> capture the full meal with the camera before eating -> confirm meal items from the scan results, or use search to fill gaps -> check selections, adjust serving sizes if necessary -> log. — [MyFitnessPal blog: Meal Scan](https://blog.myfitnesspal.com/meal-scan/)
- A repost of an MFP update says you can snap a photo and upload it to Meal Scan later. Third-party guides only describe live camera capture. Treat upload support as partly verified. — [recime.app repost](https://www.recime.app/blog/?p=14402)
- Hands-on test (article dated Dec 30, 2024 / May 21, 2025): Meal Scan returned many suggestions, some correct and many wrong; the user manually selects from the suggestions and edits portions. — [FeastGood: Testing Meal Scan Accuracy for 6 apps](https://feastgood.com/?p=43194)

**Cal AI**
- App Store description flow: (1) answer lifestyle questions to build a plan, (2) snap a photo of your meal, (3) get your nutritional breakdown; "food scanning results require a subscription". — [App Store: Cal AI](https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616)
- Hands-on review (2026): tap the "+" icon at bottom right -> "Scan Food" -> take meal photo -> AI returns calories and macros -> optional "Fix Results". — [FeastGood: Cal AI review](https://feastgood.com/?p=44585)
- Camera screen has three modes named Scan Food, Barcode, Food Label; a teardown notes these "could be more clearly differentiated". Voice input is also listed as a logging option. — [ScreensDesign: Cal AI showcase](https://screensdesign.com/showcase/cal-ai-calorie-tracker)
- Cal AI's own blog (as quoted by a teardown) says an estimate returns in under 15 seconds. — [RaftLabs teardown](https://www.raftlabs.com/blog/cal-ai-product-teardown)
- Onboarding before first scan is long: a quiz-style flow listed as 28 steps, ending in a paywall with a 3-day trial. — [ScreensDesign](https://screensdesign.com/showcase/cal-ai-calorie-tracker)

**Lose It! (Snap It)**
- Company press release (22 Apr 2025): member takes a photo; the latest model "identifies all the foods in one snapshot" and matches them to items the member logs often; it shares food-matching technology with "Say It" voice logging. Marketed sequence: "Snap It!, Say It!, Scan It!, and Log It!". — [Lose It! press release, Newswire](https://www.newswire.com/news/lose-it-finds-ai-powered-logging-boosts-weight-loss-success-and-22557702)

**SnapCalorie**
- App Store listing: photo of meal -> AI identifies food and estimates portions; also voice logging ("Two eggs, tablespoon of butter..."), nutrition-label photo scanning; user can edit predictions. — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307)

**Foodvisor**
- Offers two capture modes: live "hover to identify" over the plate, or photo analysis (hands-on test, 2024/2025). — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- App Store wording: "Take a photo of your meal: AI identifies everything instantly." — [App Store: Foodvisor](https://apps.apple.com/au/app/id1064020872)

**Fitia**
- Feature page: "Snap a photo and let AI instantly detect calories and macros"; photo logging is a Premium feature, text logging is the free option. — [Fitia features](https://fitia.app/features/)

### Inferences
- Minimum tap count (derived from documented button sequences, not stated by vendors): MacroFactor = +, AI, Photo, shutter, Log Foods (5); Cronometer = +, Photo Log, shutter, add to Diary (4); Cal AI = +, Scan Food, shutter, done (about 4).
- All apps treat the AI output as a draft on a review screen, never as an auto-saved entry.

### Gaps
- No official step list found for Lose It! Snap It or Foodvisor (help-center searches returned nothing relevant).
- Exact button label that finalizes a Cal AI scan (e.g. "Done") was not confirmed by any fetched source.
- Bitesnap: no current (2025-2026) information found; not researched further.

## 2. How users correct results

### Takeaway
Two correction paradigms exist: (a) structured editing of a list of database-matched items (MacroFactor, Cronometer, MyFitnessPal, SnapCalorie) and (b) free-text "tell the AI what is wrong" re-prompting (Cal AI "Fix Results"). Cronometer adds a notable third pattern: proactive "Ingredient Suggestions" for hidden items like oil or butter.

### Cited Findings
- MacroFactor: every food on the Plate has an in-context editor; change serving unit and amount; expand a meal to edit individual ingredients; a recipe can be broken into ingredients via "Expand Ingredients" or swipe left -> "Explode". — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)
- MacroFactor: missing items can be added by scanning, searching, or running AI again. — [MacroFactor blog: AI food logging](https://macrofactor.com/ai-food-logging/)
- MacroFactor example: a fried egg on toast was logged as one recipe that expands into bread, eggs, seasonings; rice in an orange-chicken meal was underestimated and corrected by the user. — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)
- Cronometer: a swap button on the right of each ingredient shows alternatives when the app is unsure (e.g. bread type); serving size editable per ingredient; "Ingredient Suggestions" (butter on toast, cooking oil, condiments) are added with a plus button and then sized; "Search For More" opens the barcode scanner for packaged items. — [Cronometer blog](https://cronometer.com/blog/?p=57763)
- MyFitnessPal: confirm items from scan results, use search to fill gaps, adjust serving sizes. — [MyFitnessPal blog](https://blog.myfitnesspal.com/meal-scan/)
- MyFitnessPal (Passio guide): when the first result is close, pick a suggested alternative before saving; portion size must be checked by the member. — [Passio: Guide to MyFitnessPal Meal Scan](https://www.passio.ai/blog/essential-guide-to-myfitnesspal-meal-scan)
- Cal AI: "Fix Results" lets the user correct the AI's identification, after which calories and macros are recalculated (example: it assumed oatmeal instead of couscous). The reviewer found it easy to steer. — [FeastGood Cal AI review](https://feastgood.com/?p=44585)
- Cal AI: users can also edit ingredients; a teardown notes fixing a misidentified item takes several steps and "could be streamlined". — [ScreensDesign](https://screensdesign.com/showcase/cal-ai-calorie-tracker)
- Cal AI negative reports: a Google Play reviewer said "Fix Results" does not work (edits unchanged or odd numbers); another said that by the time macros were fixed they could have searched the food in MyFitnessPal. — [grand-screen: Cal AI reviews](https://grand-screen.com/apps/cal-ai-food-calorie-tracker/reviews/)
- Cal AI: changing calories does not update macros and changing one macro does not update the others (reviewer complaint). — [FeastGood Cal AI review](https://feastgood.com/?p=44585)
- SnapCalorie: predictions are editable and "the AI learns from corrections"; portions editable in grams, ounces, cups, tbsp and other units. — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307); [FeastGood 6-app test](https://feastgood.com/?p=43194)
- Foodvisor: manual search and portion editing, described as time-consuming (2024/2025 test). — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- MyNetDiary: search and add missed foods, dismiss incorrect suggestions, edit amounts. — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- Diet AI (cautionary example): complex meal logged as a single "serving", individual ingredients not editable, adjustments only in 0.5-serving steps. — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- Reference for the "Fix Result" pattern in a competitor (Nutrola, not Cal AI): button sits next to "Done" on the result screen; a text box asks what should change; tapping "Update" re-runs the analysis server-side and updates calories, macros, ingredients; values can also be tapped and edited by hand. — [Nutrola help: Fix Result](https://nutrola.app/en/help/fix-result-ai-correction)

### Inferences
- The free-text re-prompt pattern is only as good as the model; the user reviews above show it can fail silently, so a manual numeric override alongside it appears necessary.
- Keeping macros and calories mathematically consistent after a manual edit is a known pain point (Cal AI complaint).

### Gaps
- Could not confirm from a primary source whether Cal AI's "Fix Results" is a free-text box, structured options, or both.
- No documentation found on how Lose It! Snap It corrections work.
- Cronometer page does not state how to remove a detected item.

## 3. Can users add a text note/description with the photo?

### Takeaway
Yes in MacroFactor, as an explicit "Photo & Text" mode chosen before analysis. Other apps offer text or voice description as a separate logging mode rather than as a caption on the photo, or as a post-hoc fix.

### Cited Findings
- MacroFactor: "Photo & Text" option takes a photo plus a description; the company recommends it for complex meals and says it improves accuracy. — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)
- MacroFactor photo tips: good lighting, top-down shot, do not stack or hide food, include a fist or common object for scale, include a food scale showing total weight. — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)
- Cal AI: a separate "Describe" option where you type what you ate; for dishes with hidden ingredients the app offers manual describe entry and barcode scanning. — [FeastGood Cal AI review](https://feastgood.com/?p=44585); [RaftLabs teardown](https://www.raftlabs.com/blog/cal-ai-product-teardown)
- SnapCalorie: voice logging is a separate mode; the listing says you can call out kitchen-scale weights by voice. — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307)
- Lose It!: "Say It" voice description is a separate mode sharing the same food-matching technology as Snap It. — [Lose It! press release](https://www.newswire.com/news/lose-it-finds-ai-powered-logging-boosts-weight-loss-success-and-22557702)
- Cronometer: the Photo Logging article does not mention any text description input. — [Cronometer blog](https://cronometer.com/blog/?p=57763)

### Inferences
- A pre-analysis caption field (MacroFactor style) is the only documented way to inject "cooked in oil, 200 g rice" context in a single pass; Cal AI-style apps handle the same need after the fact through Fix Results.

### Gaps
- Whether SnapCalorie allows a text/voice note attached to a specific photo (older versions were reported to) was not confirmed in current sources.
- Whether MyFitnessPal Meal Scan accepts any text context: not found.

## 4. What the result screen shows

### Takeaway
Results are either an itemized list of database foods with editable portions (MacroFactor, Cronometer, MyFitnessPal, SnapCalorie) or a single meal card with total calories and macros (Cal AI). A health score is documented only for Cal AI, and only as a daily 10-point score on the dashboard.

### Cited Findings
- MacroFactor: "Plate" view listing foods with AI-estimated serving sizes; meals expandable into ingredients; branded items matched to database products. — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)
- MacroFactor disclaimer wording: "AI is not perfect and can make mistakes"; recommends reviewing every AI result before logging because the AI may lack context such as hidden sauces. — [MacroFactor blog](https://macrofactor.com/ai-food-logging/)
- Cronometer: list of identified ingredients, each reviewable, with swap alternatives and a separate "Ingredient Suggestions" block; the feature is described as an advanced search engine for meals, i.e. matches come from its curated database. — [Cronometer blog](https://cronometer.com/blog/?p=57763)
- Cal AI: result shows calculated calories and macros. — [FeastGood Cal AI review](https://feastgood.com/?p=44585)
- Cal AI: a 10-point health score for the day is shown on the dashboard by swiping. — [FeastGood Cal AI review](https://feastgood.com/?p=44585)
- Cal AI vendor claim: 90% accuracy on visible foods; not independently validated. — [RaftLabs teardown](https://www.raftlabs.com/blog/cal-ai-product-teardown)
- Independent accuracy (as reported by a teardown citing Healio, Aug 2026): an NIH-affiliated study led by Aaron Hengist tested 102 meals across four apps; Cal AI underestimated by an average of 345 kcal per meal and all four apps underestimated fat by about 30 g. Secondary citation; original study not fetched. — [RaftLabs teardown](https://www.raftlabs.com/blog/cal-ai-product-teardown)
- MyFitnessPal and Foodvisor: suggested portions were generic, not derived from the photo, according to a hands-on tester (2024/2025). — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- SnapCalorie hands-on numbers: simple meal estimated 437 kcal / 8 g fat / 43 g carbs / 44 g protein vs actual 440 / 12 / 47 / 38. — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- SnapCalorie tracks 100+ nutrients and claims a database of "500k+ foods verified against USDA data". — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307)
- FatSecret: scan returns database suggestions only, with no portion estimate; suggestions were far off in the test. — [FeastGood 6-app test](https://feastgood.com/?p=43194)

### Inferences
- No fetched source shows any app displaying a numeric confidence value on the result. Uncertainty is communicated through alternatives (swap lists), suggestions, and disclaimer copy.

### Gaps
- Exact layout of Cal AI's result screen (per-ingredient list, servings stepper, per-meal health score) could not be verified from any fetched source.
- Whether any app labels results with the word "estimate" on the result screen itself: not verified.

## 5. Home screen summary of the day's intake

### Takeaway
Cal AI's dashboard pattern is: calories and macros at the top, swipeable pages for secondary metrics, and a "recently logged" list beneath. Detailed home-screen layouts for the other apps were not found in fetched sources.

### Cited Findings
- Cal AI: calories and macros at the top; swiping shows additional metrics (fiber, sodium per one teardown) and a 10-point daily health score; the next swipe shows steps vs goal, calories burned, water; below are recently logged foods and drinks and exercise synced from Apple Health. — [FeastGood Cal AI review](https://feastgood.com/?p=44585); [ScreensDesign](https://screensdesign.com/showcase/cal-ai-calorie-tracker)
- Cal AI: a "Milestones" tab acts as a trophy room with animated badges for streaks and actions; a "Streak Restore" in-app purchase is sold at $0.99. — [ScreensDesign](https://screensdesign.com/showcase/cal-ai-calorie-tracker); [App Store: Cal AI](https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616)
- Cal AI onboarding asks whether to add exercise calories back and whether to roll over leftover calories to the next day. — [FeastGood Cal AI review](https://feastgood.com/?p=44585)
- SnapCalorie lists a "visual meal timeline" as a feature. — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307)

### Inferences
- None beyond the cited findings.

### Gaps
- Not verified: whether Cal AI's top block is a "calories left" ring with three macro rings, and whether the recent list shows photo thumbnails (widely shown in marketing screenshots, but no fetched text source states it).
- No sourced home-screen descriptions for MyFitnessPal, Lose It!, MacroFactor, Cronometer, Foodvisor, or Fitia in this research pass.

## 6. Photo storage and meal grouping

### Takeaway
Publicly documented detail is thin. Cal AI's log is described as a list of recently logged items, SnapCalorie advertises a visual meal timeline, and Cronometer logs into its Diary using the photo timestamp. Whether photos are retained is not stated by MacroFactor or Cronometer.

### Cited Findings
- Cronometer: uploaded photos use the image timestamp to place the entry at the right time in the Diary. — [Cronometer blog](https://cronometer.com/blog/?p=57763)
- Cronometer: detected foods can be logged to the diary or saved as recipes or meals (per search summary of the help article; the article itself returned 403). — [Cronometer support: Mobile Photo Logging](https://support.cronometer.com/hc/en-us/articles/39013533811092-Mobile-Photo-Logging)
- Cal AI: dashboard shows a list of recently logged foods and drinks; past foods can be saved for quick re-logging (tap the icon beside a past food, name it, save). — [FeastGood Cal AI review](https://feastgood.com/?p=44585)
- SnapCalorie: "visual meal timeline". — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307)
- MacroFactor help and blog pages do not state whether photos are stored. — [MacroFactor Help](https://help.macrofactorapp.com/en/articles/258-ai-food-logging)

### Inferences
- AI-first apps (Cal AI, SnapCalorie) are described with time-ordered lists/timelines, while database-first trackers log into their existing diary structures. The breakfast/lunch/dinner grouping of the latter is general product knowledge, not verified in this pass.

### Gaps
- Photo retention policy (stored on device, on server, or discarded) was not found for any app.
- Explicit confirmation of meal-slot selection during photo logging in MyFitnessPal, Lose It!, and Cronometer: not found.

## 7. Pricing and paywall for the photo feature

### Takeaway
Photo logging is paywalled almost everywhere. Lose It! (company statement, April 2025) and MyNetDiary (3 free scans) and FatSecret (free) are the documented exceptions. Prices reported by third parties conflict heavily, so only store listings and company releases should be trusted.

### Cited Findings
- Cal AI: "food scanning results require a subscription" (App Store description). In-app purchases listed: Unlimited $29.99, $19.99, $9.99, $5.99, $2.99, and Streak Restore $0.99, without durations. Rating 4.8 from 376K ratings. — [App Store: Cal AI](https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616)
- Cal AI plans per a 2026 hands-on review: $3.49 weekly, $9.99 monthly, $19.99 quarterly, $49.99 annually, $59.99/year family; 3-day free trial; no free version. — [FeastGood Cal AI review](https://feastgood.com/?p=44585); other third-party figures conflict, e.g. about $29.99/year and $3.99/week — [eesel.ai](https://www.eesel.ai/blog/cal-ai-pricing), [Nutrola](https://nutrola.app/en/blog/why-is-cal-ai-so-expensive)
- Cal AI paywall appears after onboarding and the personalized plan: 3-day free trial converting to yearly, with a timeline of when the charge happens. — [ScreensDesign](https://screensdesign.com/showcase/cal-ai-calorie-tracker)
- MyFitnessPal: Meal Scan is Premium only. — [MyFitnessPal blog](https://blog.myfitnesspal.com/meal-scan/)
- MyFitnessPal tiers per a February 2026 press release (search summary; page fetch failed): Free, Premium $79.99/year, Premium+ $99.99/year. An older hands-on test cites $19.99/month. — [MyFitnessPal 2026 Winter Release](https://markets.financialcontent.com/woonsocketcall/article/gnwcq-2026-2-24-myfitnesspal-debuts-its-2026-winter-release); [FeastGood 6-app test](https://feastgood.com/?p=43194)
- Lose It!: company press release (Apr 2025) says Snap It and Say It are available to free members to try before buying Premium. Several 2026 third-party reviews list Snap It as Premium-only. Conflict unresolved. — [Lose It! press release](https://www.newswire.com/news/lose-it-finds-ai-powered-logging-boosts-weight-loss-success-and-22557702); contradicted by [calorie-trackers.com review](https://calorie-trackers.com/reviews/lose-it/)
- SnapCalorie: App Store lists "SnapCalorie Premium" annual $149.00 and monthly $19.99 plus other unlabeled tiers from $9.99 to $99.99; free limits not specified. An older test cites a 2-week trial and $69.50/year. — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307); [FeastGood 6-app test](https://feastgood.com/?p=43194)
- Cronometer: Photo Logging is exclusive to Cronometer Gold. — [Cronometer blog](https://cronometer.com/blog/?p=57763)
- Fitia: photo logging is Premium; third-party figures cite $19.99/month and $59.99/year. — [Fitia features](https://fitia.app/features/); [NutriScan](https://nutriscan.app/blog/posts/is-fitia-free-pricing-premium-cost-6656b5340a)
- Foodvisor: one tester paid $21.00 for 3 months with no trial (2024/2025); a 2026 competitor blog cites $14.99/month or $83.99/year. Unverified. — [FeastGood 6-app test](https://feastgood.com/?p=43194); [NutriScan](https://nutriscan.app/blog/posts/foodvisor-worth-it-2026-review-73e3363135)
- MyNetDiary: scan works for three meals on the free plan; premium $6.50/month (2024/2025 test). — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- FatSecret: AI scan is free (2024/2025 test). — [FeastGood 6-app test](https://feastgood.com/?p=43194)
- MacroFactor: pricing for AI not stated on the AI pages; the blog only mentions a free trial of the subscription app. — [MacroFactor blog](https://macrofactor.com/ai-food-logging/)

### Inferences
- MacroFactor has no free tier in general, so its AI logging is effectively subscription-only; this is not stated on the AI pages themselves.

### Gaps
- Current Cronometer Gold price: third-party figures conflict ($49 to $59.99/year); not verified.
- Free-scan-per-day quotas: none documented for the major apps except MyNetDiary's three free meals.
- Current Lose It! free vs Premium status for Snap It needs an in-app check.

## 8. Publicly known underlying tech

### Takeaway
Two architectures are publicly described. LLM-vision-centric: Cal AI (Anthropic and OpenAI models plus RAG) and MacroFactor (multiple LLM prompts that decompose the meal, then query its own food database). Classic computer vision or licensed SDK: MyFitnessPal (built with Passio), SnapCalorie (own model trained on weighed dishes plus LiDAR depth). Database lookup after recognition is the common denominator in the database-first apps.

### Cited Findings
- Cal AI uses image and language models from Anthropic and OpenAI with RAG to improve accuracy, and is trained on open-source food calorie and image databases; founder Zach Yadegari said different models are better with different foods. Originally reported by TechCrunch (2025); retrieved here through syndicated copies. — [TechCrunch (syndicated)](https://blog.kowatek.com/?p=104277); [TechCrunch original](https://techcrunch.com/?p=2979629)
- Cal AI's blog says the app combines the phone's depth sensor with an AI model trained on food images; Cal AI has not published its architecture, training data size, or backend. — [RaftLabs teardown](https://www.raftlabs.com/blog/cal-ai-product-teardown)
- Cal AI was acquired by MyFitnessPal: deal closed December 2025, announced March 2026 (TechCrunch, 2 Mar 2026, as cited); MyFitnessPal reported 15M+ downloads and $30M+ annual revenue for the app, unaudited. Cal AI continues to operate as its own app. — [RaftLabs teardown](https://www.raftlabs.com/blog/cal-ai-product-teardown)
- MacroFactor: several LLM prompts work together to break a meal into ingredients and recipes, then query MacroFactor's database for real foods; results are not generated entirely by LLMs; no model names given; feature is a Beta with a next generation in development (article updated 8 Apr 2025). — [MacroFactor blog](https://macrofactor.com/ai-food-logging/)
- MyFitnessPal Meal Scan is "built with Passio"; Passio does not claim an exact weight from the photo. — [Passio guide](https://www.passio.ai/blog/essential-guide-to-myfitnesspal-meal-scan)
- SnapCalorie: on iPhone Pro models LiDAR depth sensors "measure exact food volume"; on other phones portion is estimated from the image; cites its Nutrition5k research ("5,000 unique dishes where every ingredient was weighed"). Developer: Perception Labs, Inc. — [App Store: SnapCalorie](https://apps.apple.com/us/app/snapcalorie-ai-calorie-counter/id1574239307)
- SnapCalorie developer-stated error: about +/-80 kcal per 500 kcal dish on iPhone Pro vs +/-130 on a regular iPhone, vs +/-265 for humans eyeballing (developer claims via third-party summary). — [Nutrola comparison](https://nutrola.app/en/blog/cal-ai-vs-snap-calorie-which-is-better-2026)
- Lose It!: "visual recognition combined with advanced artificial intelligence", matching against a database of over 63 million food items and the member's frequently logged foods; the core Snap It technology has existed for several years and the 2025 change is a newer model. — [Lose It! press release](https://www.newswire.com/news/lose-it-finds-ai-powered-logging-boosts-weight-loss-success-and-22557702)
- Cronometer: an AI estimates portions; matches come from its curated sources (NCCDB, CFCD named on the page); no model named. — [Cronometer blog](https://cronometer.com/blog/?p=57763)

### Inferences
- "LLM decomposes, database supplies the numbers" (MacroFactor, Cronometer) trades flexibility for verifiable nutrition data; "LLM generates the numbers" (Cal AI style) is faster to build and handles arbitrary dishes but showed large underestimation in the cited independent test.
- Depth sensing is a real differentiator only on LiDAR iPhones; on other devices all apps rely on visual portion guesses, which is why scale-reference tips (fist, food scale in frame) appear in MacroFactor's guidance.

### Gaps
- Specific model versions (e.g. GPT-4o, Gemini, Claude versions) are not publicly named by any of these apps in the sources found.
- Foodvisor's and Fitia's current model stacks: no reliable source found.
- Whether Cal AI really uses depth-sensor data in production could not be independently verified; the claim originates from the company's own blog.

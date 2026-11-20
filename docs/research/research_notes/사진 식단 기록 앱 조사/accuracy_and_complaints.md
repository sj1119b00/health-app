# Accuracy of photo-based calorie/macro estimation (vision LLMs and consumer apps) and resulting user complaints

Research date: 2026-11-19. Verification labels used below:
- **[fetched]** = I opened the source page and read the numbers there.
- **[snippet]** = number comes from a search-result summary only; the primary page could not be opened (HTTP 429/403/paywall). Treat as unverified until re-checked.

## Published studies/benchmarks (2023–2026) measuring vision-LLM error on calories and macros

### Takeaway
With a photo alone, current general-purpose vision LLMs are typically off by roughly 25–50% per meal on calories (MAPE), with macros worse (about 30–70%, and over 100% in bad cases); fat and protein are usually the worst, carbs the most stable. Errors grow with portion size (large portions are underestimated), and single misidentifications produce extreme outliers.

### Cited Findings
- Fridolfsson et al. (2025), 52 standardized food photos, tested Sept 2024, models ChatGPT-4o / Claude 3.5 Sonnet / Gemini 1.5 Pro. MAPE (%): weight 36.3 / 37.3 / 65.0; energy 35.8 / 35.8 / 64.2; carbohydrate 47.9 / 72.8 / 66.1; protein 60.7 / 61.7 / 109.9; fat 51.8 / 41.7 / 89.6. [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- Same study, mean bias (AI minus reference) for energy: ChatGPT −10.0 kcal, Claude −18.9 kcal, Gemini +65.0 kcal; ChatGPT and Claude mean biases were not statistically significant, i.e. errors are large but roughly centred. Correlation with reference for energy: r = 0.73 / 0.78 / 0.63. [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- Same study, portion-size bias: regression slopes of error on reference value were −0.23 to −0.50 across models/nutrients (energy: ChatGPT −0.45, Claude −0.34, Gemini −0.41) — every model underestimates more as portions grow; MAPE for small portions was about 20–30 percentage points lower than for large portions. Example: a large lentil curry estimated at 255 g vs 480 g actual. [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- Same study, outliers from misidentification: scrambled eggs read as pasta gave a 1788% carbohydrate overestimate (Claude); falafel read as meatballs gave a 360% protein overestimate (Gemini). [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- Same study, authors' conclusion: ChatGPT and Claude reached accuracy "comparable with traditional self-reported dietary assessment methods" but are "not yet suitable for precise dietary assessment in clinical or athletic populations." The photos included a 24.3 cm plate, fork and knife, but the prompt did not state their dimensions. [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- Practitioner reading of that study (Biolayne): photo AI tracking is "convenient, but not accurate"; protein error exceeded 60% for all models; should not be relied on for precise calorie or protein targets, especially with larger portions. [fetched] — [Biolayne REPS issue 44](https://biolayne.com/reps/issue-44/can-we-use-ai-to-accurately-track-calories-with-a-picture/)
- ACETADA benchmark (arXiv 2507.07048), 806 real-world "before-meal" images from 152 adults, dietitian-verified, 8 models. Image-only baseline MAE / MAPE: 
  - GPT-4.1: kcal 170.0 / 23.3%; protein 14.3 g / 33.0%; carbs 22.9 g / 39.3%; fat 7.6 g / 32.2%; portion 315.8 g / 40.6%
  - GPT-4o: kcal 165.8 / 24.5%; protein 12.7 g / 31.2%; carbs 23.4 g / 42.1%; fat 7.5 g / 37.7%; portion 260.0 g / 33.4%
  - Claude 3.7 Sonnet: kcal 181.7 / 23.9%; protein 15.4 g / 36.0%; carbs 25.0 g / 37.2%; fat 7.8 g / 41.9%; portion 329.9 g / 42.8%
  - Gemini 2.5 Pro: kcal 211.0 / 34.1%; protein 12.5 g / 39.7%; carbs 28.5 g / 50.2%; fat 10.8 g / 54.0%; portion 188.1 g / 25.8%
  - Open-weight models were far worse (e.g. LLaMA-3.2-Vision kcal MAPE 66.2%, fat MAPE 201.0%; Janus-Pro kcal MAPE 86.3%). [fetched] — [arXiv 2507.07048v2](https://arxiv.org/html/2507.07048v2)
- Same benchmark: fat had the highest relative error among nutrients (roughly 42–49% MAPE averaged across prompt variants); portion weight had the largest absolute error. [fetched] — [arXiv 2507.07048v2](https://arxiv.org/html/2507.07048v2)
- bioRxiv 2026 benchmark of ten vision-language models on 3,229 images: best calorie result Gemini 3.0 Flash (CCC 0.767, MAE 80.7 kcal); GPT-4o on Nutrition5k MAE 82.7 kcal, MAPE 46.7%. [snippet] — [bioRxiv 2026.07.26.740845](https://www.biorxiv.org/content/10.64898/2026.07.26.740845v1.full)
- Scientific Reports 2026 ("Model architecture dominates nutritional estimation accuracy in vision-language systems"): GPT-5-chat ranked first; GPT-4o at sMAPE 48.9%, MAE 42.3 kcal, RMSLE 0.614; Gemini 2.0 Flash fifth. [snippet] — [Scientific Reports s41598-026-58755-w](https://www.nature.com/articles/s41598-026-58755-w)
- Virginia Tech thesis, zero-shot evaluation of eight multimodal LLMs on Nutrition5k and MetaFood3D: GPT-4o had the lowest overall MAPE; calorie error about 51% image-only. [snippet] — [VTechWorks](https://vtechworks.lib.vt.edu/items/b67c2a61-f283-41ba-9602-9798306b9529)
- Pre-LLM context: a systematic review of AI image-based dietary assessment reported average relative calorie errors vs ground truth ranging from 0.10% to 38.3%, with smaller errors on single/simple foods. [snippet] — [PMC10836267](https://pmc.ncbi.nlm.nih.gov/articles/PMC10836267/)

### Inferences
- A realistic planning number for "send one photo to a ChatGPT-family model" is a per-meal calorie error of about ±25–35% on ordinary plated meals and worse (around 45–50%) on harder datasets such as Nutrition5k; macros should be assumed at least as bad as calories. The spread between studies (23% vs 36% vs 47–51% calorie MAPE for GPT-4o-class models) reflects dataset difficulty, not disagreement about the model.
- Because mean bias for ChatGPT/Claude was near zero in the plated-meal study while MAPE was ~36%, daily or weekly totals will be noticeably more accurate than any single meal — but the portion-size slope means large meals are systematically low, so this averaging does not fully cancel.
- Which macro is "worst" depends on the dataset: protein in the plated-meal study (60%+), fat in the real-world ACETADA set and in the NIH app test. Carbs are the most consistently estimated in two of the three sources.

### Gaps
- The two newest benchmarks (bioRxiv ten-model, Scientific Reports) could not be opened; their per-macro tables, Claude numbers and prompt-strategy results are unverified.
- No fetched study reported results for GPT-5-family models on calories with full tables; the only fetched GPT-5.x data is the carbohydrate variability study below.
- MAPE figures are not comparable across studies (different reference data, meal types, prompts).

## Independent tests of consumer apps (Cal AI, MyFitnessPal Meal Scan, SnapCalorie, Lose It, Foodvisor)

### Takeaway
The strongest independent test (NIH metabolic-kitchen meals, conference-stage, July 2026) found all four photo apps undercounted by 250–345 kcal per meal, about a third, driven mostly by fat (~30 g low). Vendor accuracy claims (Cal AI "about 80–90%", SnapCalorie "~15% error") are not independently verified, and most web "accuracy rankings" are published by competing apps.

### Cited Findings
- NIH/NIDDK test presented at NUTRITION 2026 (American Society for Nutrition, July 25–28): 102 standardized meal photos from a controlled feeding study, ingredients weighed to 0.1 g; apps MyFitnessPal, Lose It!, Cal AI, Appediet. All four underestimated calories by an average of 250–345 kcal per meal and fat by about 30 g; carbohydrates were estimated more consistently than other macros; apps struggled more with ketogenic (high-fat) meals. [fetched] — [Medical Xpress](https://medicalxpress.com/news/2026-07-photo-based-calorie-tracking-apps.html)
- Same test, researcher statement (Aaron Hengist, NIDDK): "These apps tend to underestimate calories, especially from fats"; users who do not adjust portions or enter amounts should take results "with a grain of salt." MyFitnessPal and Lose It! were more accurate on higher-calorie than lower-calorie meals. [fetched] — [Medical Xpress](https://medicalxpress.com/news/2026-07-photo-based-calorie-tracking-apps.html)
- Secondary coverage attributes the largest average miss to Cal AI: −345 kcal (95% CI 296 to 392). Per-app figures were not in the press article I read. [snippet] — [drkumardiscovery](https://drkumardiscovery.com/news/ai-photo-calorie-apps-undercounted-meals-250-345-calories-nih/); see also [Epocrates](https://www.epocrates.com/online/article/ai-calorie-counting-apps-miss-a-third-of-meal-calories)
- Cal AI's own FAQ says it is "about 80% accurate" without defining the measure; older posts reportedly claimed 90% on visible foods. SnapCalorie claims about 15% mean calorie error. Neither is independently verified. [snippet] — [calorix.ai comparison](https://calorix.ai/compare/photo-calorie-counter-apps/)
- A review described as dietitian-reviewed states the margin of error on complex meals can be 30–50% or more. [snippet] — [aumiqx Cal AI review](https://aumiqx.com/ai-tools/cal-ai-app-review-nutrition-tracker-2026/)
- Competitor-run 20-meal test (not independent): Callie 13% average error vs Cal AI 17%. [snippet] — [Callie blog](https://www.mycallie.app/en/blog/why-ai-calorie-apps-underestimate)
- Conflicting third-party rankings: one audit lists Cal AI at ±5.8%, another says Cal AI's validation MAPE fell well outside its marketing claims. Both are review sites of unknown methodology. [snippet] — [nutrient-metrics audit](https://nutrient-metrics.com/en/guides/ai-photo-calorie-field-accuracy-audit-2026/); contradicted by [clinicalnutritionreport ranking](https://clinicalnutritionreport.com/rankings/best-ai-photo-calorie-tracker-2026/)
- 2024 Nutrients study of seven AI food-image apps vs food records: MyFitnessPal and Fastic had the highest food-identification accuracy (97% and 92%), yet the authors concluded automatic energy estimates were inaccurate. Korean galbi example: reference 1820 kJ; MyFitnessPal and Foodvisor underestimated by about 61% and 65%. [snippet] — [Nutrients 16(15):2573](https://www.mdpi.com/2072-6643/16/15/2573)
- MacroFactor's photo logging runs on Gemini 2.5 Flash (vendor case study, promotional). [snippet] — [Google Cloud customer story](https://cloud.google.com/customers/macrofactor)

### Inferences
- Dedicated photo apps do not beat general LLMs by an obvious margin in independent testing: a ~⅓ undercount on real cooked meals is in the same range as the 25–50% MAPE seen for raw vision LLMs.
- Identifying the food correctly (92–97%) is not the bottleneck; quantity and invisible fat are. A product that identifies well can still be 60% low on calories.
- The direction of error in real meals is downward (undercount), which matters for a weight-loss user: the app will tell them they ate less than they did.

### Gaps
- The NIH result is a conference presentation; no peer-reviewed paper found. Per-app numbers come only from secondary coverage.
- No independent journalist/dietitian/YouTuber test with a stated method and weighed reference was found and opened; I found no reliable independent accuracy data for SnapCalorie, Lose It Snap It, or Foodvisor's current versions.
- The Nutrients 2024 paper was blocked (HTTP 403); its numbers are from the search summary.

## Failure modes

### Takeaway
The dominant errors are quantity (portion/weight, especially large or occluded portions) and invisible energy (fat, oil, sauces); misidentification is rarer but produces the most extreme single errors. Evidence specific to Korean/Asian mixed dishes with LLMs is thin, but the available data points all go in the direction of large underestimates.

### Cited Findings
- Portion: all three LLMs underestimated progressively as portion size increased (slopes −0.23 to −0.50); the authors link this partly to occlusion — vegetables placed in front hid starch and protein in larger portions. [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- Portion weight is the largest absolute error source in real-world photos: image-only portion MAE 188–330 g (MAPE 26–43%) for the four closed models. [fetched] — [arXiv 2507.07048v2](https://arxiv.org/html/2507.07048v2)
- Hidden fat: NIH test found fat undercounted by ~30 g per meal and attributed the calorie undercount mainly to fat; high-fat (ketogenic) meals were worst. [fetched] — [Medical Xpress](https://medicalxpress.com/news/2026-07-photo-based-calorie-tracking-apps.html)
- Misidentification: in the 13-photo carbohydrate study, identification errors occurred in 8 of 13 images; Claude called a Bakewell tart "Linzer torte" in 100% of queries; three models called crema catalana "creme brulee" in 100% of queries; Gemini 3.1 Pro added non-existent deli meat to a cheese sandwich in 17.4% of queries. [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- Mixed/complex dish: paella was the worst case in that study — Gemini 2.5 Pro's carbohydrate estimates for one photo ranged from 55 g to 484 g. [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- Model self-reported confidence is useless as a filter: correlation between stated confidence and accuracy was r = −0.01 (Claude Sonnet 4.6), −0.17 (GPT-5.4), −0.11 and −0.14 (Gemini 3.1 Pro, 2.5 Pro); mean stated confidence 0.78–0.91. [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- Korean/Asian food: in the 2024 app comparison, Korean galbi (1820 kJ reference) was underestimated ~61% (MyFitnessPal) and ~65% (Foodvisor); manual logging also underestimated Asian diets (mean −1520 kJ). [snippet] — [Nutrients 16(15):2573](https://www.mdpi.com/2072-6643/16/15/2573)
- Korean food, camera angle (human estimators, not AI): portion-estimation accuracy for traditional Korean foods depended on angle — kimchi best at 45° (52.4% accurate), beverages best at 70° (73.2%). [snippet] — [Nutrition Research and Practice 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12340097)
- App-store review example of misidentification: a Cal AI reviewer reports the app labels any meat as chicken. [snippet] — [App Store reviews, Cal AI](https://apps.apple.com/ro/app/cal-ai-calorie-tracker/id6480417616?see-all=reviews&platform=iphone)

### Inferences
- For Korean meals (stews, bibimbap, rice + several shared side dishes), three independently documented failure modes stack: mixed dish with hidden ingredients, oil/sesame-oil/sauce energy that is not visible, and unknown share eaten from communal dishes. Expect errors at the high end of the reported ranges; this is inference, not measured.
- A model that is very consistent can still be consistently wrong (see cheese sandwich example in the variance section), so low variance must not be presented as accuracy.

### Gaps
- No study found that tests vision LLMs on Korean dishes (bibimbap, jjigae, banchan tables) against weighed ground truth.
- No quantitative data found specifically for drinks, packaged foods photographed without a label, or multi-dish shared tables with LLMs.
- No study found that isolates the calorie error caused by cooking oil alone.

## Techniques that improve accuracy

### Takeaway
The measured wins come from giving the model information the photo cannot contain: food names and context cut calorie MAE by roughly 10–40 kcal for top models, and known mass cuts calorie MAPE from ~51% to ~29%. Prompt tricks (chain-of-thought, persona, scale hints) help modestly and inconsistently; a second camera angle gives only a few points.

### Cited Findings
- Adding metadata in the prompt (food item names, meal time, venue type from GPS) reduced calorie MAE for the closed models: GPT-4.1 −16.8 kcal (best: timestamp + food names), GPT-4o −11.6 kcal (GPS + food), Claude 3.7 Sonnet −27.9 kcal, Gemini 2.5 Pro −41.4 kcal (both GPS + timestamp + food). Weaker models gained far more (Janus-Pro −246.5 kcal). [fetched] — [arXiv 2507.07048v2](https://arxiv.org/html/2507.07048v2)
- Metadata is not uniformly helpful: GPT-4o carbohydrate MAE got 1.0 g worse with its best-calorie scheme; Gemma3 fat MAE got 1.12 g worse. [fetched] — [arXiv 2507.07048v2](https://arxiv.org/html/2507.07048v2)
- Prompt "reasoning modifiers" combined with metadata, averaged across models (calorie MAE reduction): Expert Persona −75.4 kcal, Multimodal CoT −64.5, Chain-of-Thought −51.1, Scale-Hint −40.5, Few-Shot −21.3; calorie MAPE reductions 4.3–10.4 percentage points. Side effects: Multimodal CoT slightly worsened protein MAE (+0.25 g); Scale-Hint slightly worsened carb MAPE (+0.48 points). [fetched] — [arXiv 2507.07048v2](https://arxiv.org/html/2507.07048v2)
- Supplying mass: GPT-4o calorie MAPE improved from about 51% (image only) to as low as 29% when per-ingredient mass was provided; total mass was the most useful cue; a second image view gave smaller gains of roughly 3–7 percentage points. [snippet] — [VTechWorks thesis](https://vtechworks.lib.vt.edu/items/b67c2a61-f283-41ba-9602-9798306b9529)
- Two-step "nutritionist-inspired" prompting (first decompose what is on the plate, then translate to nutrients) is reported to substantially improve reliability of macro estimates on a Nutrition5k subset; no figures seen. [snippet] — [Mahidol repository](https://repository.li.mahidol.ac.th/items/c8b949e2-aa56-4be1-a5d3-fb3912894b40/full)
- Reference object present but unexplained does not solve portion error: the 52-photo study had a plate, fork and knife of fixed size in every image and still saw ~36% weight MAPE; the authors note the prompt omitted the dimensions, "possibly limiting accuracy." [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- A 2025–2026 poster photographed meals beside a U.S. quarter as scale reference for ChatGPT (GPT-5.2), Gemini and Claude; reported no statistically significant mean difference from reference but wide limits of agreement. [snippet] — [Cureus poster](https://www.cureus.com/posters/3217-validity-and-reliability-of-photo-based-ai-estimates-of-meal-calories-and-macronutrients)
- Repeating the query and looking at the spread was the only reliable uncertainty signal in the repeated-run study; the author also recommends users check what the model identified before trusting the number. [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- NIH researchers' practical advice: results are more trustworthy when the user adjusts portions or enters amounts. [fetched] — [Medical Xpress](https://medicalxpress.com/news/2026-07-photo-based-calorie-tracking-apps.html)

### Inferences
- Highest-value design levers, in order of evidence strength: (1) let the user type what the dish is / how much (text beside the photo); (2) show the itemized identification so the user can catch a wrong food before it counts, because identification errors cause the 300–1700% outliers; (3) make quantity editable per item, since portion is the largest error and mass information nearly halves calorie MAPE.
- If a reference object is used, the prompt should state its real size; an unexplained object in frame is not shown to help.
- Showing a range rather than a single number is consistent with the evidence (±25–35% typical error, uncalibrated model confidence) but I found no study measuring whether ranges reduce user error or complaints — the range should come from fixed rules or repeated runs, not from the model's own confidence.
- A specific prompt for hidden fat (ask or assume cooking oil/sauce) targets the documented direction of error (fat undercount ~30 g/meal); effect size is untested.

### Gaps
- No measured results found for: asking a clarifying question before estimating, database lookup after identification vs LLM-only numbers, structured JSON output, hand/chopstick/card reference objects with LLMs, or barcode fallback — these are common product practices without accuracy data in the sources I could open.
- Prompt-strategy results in the bioRxiv ten-model benchmark (its title names "prompt strategies") could not be retrieved.

## Variance: same photo, different numbers on repeated runs

### Takeaway
Yes — every tested model returns different numbers for the same photo even at the lowest randomness setting. Typical run-to-run spread is small for some models (about 2%) and material for others (about 8–11% median, with rare extreme outliers); GPT-5.4 was at 8.4%.

### Cited Findings
- 13 phone photos, more than 500 queries per photo per model, 26,904 queries total, lowest-randomness setting. Median coefficient of variation of carbohydrate estimates: Claude Sonnet 4.6 2.4%; GPT-5.4 8.4%; Gemini 3.1 Pro 10.3%; Gemini 2.5 Pro 11.0%. (Author's preprint, stated as being submitted for peer review; carbohydrates only.) [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- Worst case: one paella photo produced carbohydrate estimates from 55 g to 484 g from Gemini 2.5 Pro. [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- Consistent is not correct: for a cheese sandwich (reference 40 g carbs), Claude and both Gemini models converged on about 28 g (Claude CV 0.3% over 510 queries) — precisely 12 g low; GPT-5.4 averaged 74 g, 34 g high. All four models overestimated carbs on average in this set. [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- Poster with ChatGPT (GPT-5.2), Gemini and Claude: excellent within-model reliability (ICC 0.895–0.956) but wide limits of agreement and substantial per-meal variability; small sample. [snippet] — [Cureus poster](https://www.cureus.com/posters/3217-validity-and-reliability-of-photo-based-ai-estimates-of-meal-calories-and-macronutrients)
- The 52-photo study lists stochastic outputs (repeated prompts can return different answers) as a limitation; it ran each image once in a new chat. [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- User-visible consequence: a Cal AI reviewer complains that the "fix results" function "just re runs the prompt" and made the result worse. [snippet] — [App Store reviews, Cal AI](https://apps.apple.com/ro/app/cal-ai-calorie-tracker/id6480417616?see-all=reviews&platform=iphone)

### Inferences
- For a ChatGPT-family model, expect the same photo to move by roughly ±8% between runs, which is smaller than the accuracy error (25–35%) but large enough for users to notice if they rescan. Storing the first result and never silently re-estimating avoids the visible inconsistency.
- Re-running the model as the "correction" mechanism is a known source of complaints; corrections should be deterministic edits to the stored items.

### Gaps
- No repeated-run study found for calories (only carbohydrates) with GPT-family models.
- No documentation found on how commercial apps handle consistency (caching, seeds, averaging).

## Most common user complaints and praise

### Takeaway
For Cal AI — the best-documented case — complaints cluster on wrong food/portion, corrections that do not stick, and paywall/billing practices that led Apple to pull the app in April 2026. Evidence on praise and on other apps is weak in what I could retrieve.

### Cited Findings
- Accuracy complaints: misidentified foods and wrong portions are described as the most common complaint; one reviewer says any meat is labelled chicken. [snippet] — [App Store reviews, Cal AI](https://apps.apple.com/ro/app/cal-ai-calorie-tracker/id6480417616?see-all=reviews&platform=iphone)
- Editing complaints: corrections re-run the AI rather than letting the user fix values; the AI does not improve from corrections; photo estimates are "harder to fix before it counts." [snippet] — [eesel.ai Cal AI review](https://www.eesel.ai/blog/cal-ai)
- Paywall complaints: photo scanning requires a subscription; users cannot see the price until after download, a multi-step onboarding quiz and the paywall; reports of confusing billing, "fake discount pages" and refund difficulty. [snippet] — [eesel.ai Cal AI pricing](https://www.eesel.ai/blog/cal-ai-pricing)
- Apple removed Cal AI from the App Store in April 2026 because its paywall showed the weekly-equivalent price more prominently than the amount actually billed; it returned after fixing this. [snippet] — [TechCrunch](https://techcrunch.com/2026/04/21/apples-cal-ai-crackdown-signals-its-still-policing-the-app-store/)
- Praise (vendor-selected App Store quotes for MacroFactor): logging is quick; preferred over MyFitnessPal and Cronometer. [snippet] — [App Store, MacroFactor](https://apps.apple.com/us/app/macrofactor-macro-tracker/id1553503471)
- Reviewers agree Cal AI works better on simple, visible meals than on mixed or homemade dishes. [snippet] — [calorix.ai comparison](https://calorix.ai/compare/photo-calorie-counter-apps/)

### Inferences
- The complaint pattern maps directly onto the measured failure modes: wrong identification (outliers), wrong portion (main error), and no deterministic way to correct. An editable itemized list addresses two of the three.
- For this project the paywall complaints are not applicable in the same way, but the lesson that users punish estimates they cannot correct is.

### Gaps
- I did not retrieve primary Reddit threads (r/loseit, r/caloriecounting, r/MacroFactor) or Play Store reviews; the Reddit material found was secondhand in blog posts. Complaint frequencies are not quantified anywhere I could open.
- No reliable data found on speed complaints, or on reviews of MyFitnessPal Meal Scan, SnapCalorie, Lose It or Foodvisor specifically.
- Most review-site sources are competitors or affiliate sites; treat their characterisations as low-confidence.

## Regulatory / liability / medical-claim cautions

### Takeaway
The clearest documented risks are (a) using LLM estimates for medical dosing, which a diabetes technology body warns against, and (b) calorie tracking aggravating disordered eating in vulnerable users, where evidence is mixed. I found no primary source on App Store health-claim rules for calorie estimates.

### Cited Findings
- Insulin dosing: the repeated-run study concludes no tested model is safe for unsupervised insulin dosing and cites the Diabetes Technology Network UK position that generic LLMs must not be used as autonomous advisory calculators. On strong-reference images, GPT-5.4 produced a >2 U insulin error in 37% of queries; Gemini 2.5 Pro's worst query implied an 11.3 U overdose on a 34 g meal. [fetched] — [Diabettech](https://www.diabettech.com/i-asked-ai-to-count-my-carbs-27000-times)
- Clinical suitability: study authors state general-purpose LLMs are not yet suitable for precise dietary assessment in clinical or athletic populations. [fetched] — [PMC12513282](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/)
- Eating disorders, patient population: about 75% of participants with eating disorders used MyFitnessPal and 73% of those users perceived it as contributing to their disorder (self-perception, not causation). [snippet] — [Eating Behaviors 2017](https://www.sciencedirect.com/science/article/abs/pii/S1471015317301484)
- Eating disorders, students: among 493 college students, regular calorie tracking was associated with eating concern and dietary restraint (cross-sectional). [snippet] — [Eating Behaviors 2017, calorie counting and fitness tracking](https://www.sciencedirect.com/science/article/abs/pii/S1471015316303646)
- Counter-evidence: a randomized trial of 200 female college students found no increase in eating-disorder risk, anxiety, depression or body dissatisfaction after one month of tracking. [snippet] — [Examine study summary](https://examine.com/research-feed/study/0mymA0/)
- A 2024 longitudinal study found general disordered-eating symptoms increased after food tracking while some emotional and external eating decreased. [snippet] — [PMC11556259](https://pmc.ncbi.nlm.nih.gov/articles/PMC11556259/)
- Example disclaimer in the wild (MacroSnap AI App Store listing): AI-based calorie estimates may not be accurate and should not be relied upon for health purposes. [snippet] — [App Store, MacroSnap AI](https://apps.apple.com/us/app/-/id6744041621)
- Enforcement precedent is about pricing transparency, not accuracy: Apple's April 2026 Cal AI removal concerned paywall price display. [snippet] — [TechCrunch](https://techcrunch.com/2026/04/21/apples-cal-ai-crackdown-signals-its-still-policing-the-app-store/)

### Inferences
- Labelling output as a rough estimate, not for medical use (explicitly not for insulin or clinical diet management), matches both the measured error and what researchers and a clinical body say.
- Given mixed eating-disorder evidence concentrated in vulnerable groups, optional (not forced) food logging and avoiding guilt-framed messaging are low-cost precautions; this is a design inference, not a regulatory requirement I verified.

### Gaps
- No primary source retrieved for Apple App Review Guidelines or Google Play health-content policy as applied to AI calorie estimates; whether a disclaimer is required is unverified.
- No lawsuit or regulator action about photo-calorie inaccuracy was found.
- No Korea-specific regulation (e.g. food labelling or digital health rules) was researched.

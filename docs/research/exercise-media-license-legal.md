# Exercise Demonstration Media — License/Legal Angle (commercial in-app redistribution)

Scope: legal terms for bundling exercise demo media inside FitMate, a commercial Korean
fitness PWA published to Google Play + Apple App Store. Priority #1 = license that clearly
permits commercial store redistribution (and, ideally, offline bundling). Researched 2026-06.

## TL;DR ranking (license-first)

1. **ExerciseDB.io (one-time paid dataset)** — license EXPLICITLY allows commercial in-app use,
   self-hosting/CDN, and bundling GIFs offline. Cleanest "yes" in writing. Paid, one-time, perpetual.
2. **free-exercise-db (yuhonas, Unlicense)** — code+JSON public-domain, no attribution, 800+ exercises,
   fully offline-bundleable, free. CAVEAT: the **images' original provenance is unconfirmed**
   (maintainer never answered "where did the images come from" — issues #2 and #13 are unanswered).
   Legally the repo declares Unlicense over everything, but the upstream image source is a latent risk.
3. **GymVisual (N-CRFL, paid per-asset)** — license explicitly permits Android/iOS app embedding,
   perpetual + worldwide, no attribution. But per-asset pricing ($3–10) makes 500–800 exercises costly,
   and reselling/redistributing the raw files is forbidden (fine for in-app use).
4. **wger / Everkinetic (CC-BY-SA)** — free + offline, BUT **copyleft share-alike**: attribution required
   AND derivative works must be relicensed CC-BY-SA. Share-alike is a trap for a closed commercial app.

NONE of the clean-license sources give the full "figure + highlighted target muscle" Planfit look in one
asset under a safe commercial license. Recommended path: a movement-demo source (ExerciseDB or
free-exercise-db) + a separate MIT-licensed SVG muscle-map (react-native-body-highlighter) to recreate
the muscle-highlight overlay legally.

---

## Per-source license findings

### 1. free-exercise-db (yuhonas) — Unlicense (public domain)
- Media: static photos / 2D illustration frames (start+end position images), JSON metadata. Does NOT
  visually highlight worked muscles (muscle is text metadata only: `primaryMuscles`/`secondaryMuscles`).
- License: **The Unlicense** — public-domain-equivalent. "anyone is free to copy, modify, publish, use,
  compile, sell, or distribute this software... for any purpose, commercial or non-commercial." No
  attribution, no share-alike. This is the most permissive possible.
- Coverage: **800+ exercises**. Cost: **free**. Offline: fully downloadable + bundleable (raw JSON+images).
- LEGAL CAVEAT (the key finding for this angle): the repo *declares* Unlicense over the whole repo, but
  multiple users asked where the IMAGES came from and whether they are royalty-free — GitHub issues
  **#2 ("License of Images?")** and **#13 ("images has copyright?")** are both **unanswered by the
  maintainer**. So the JSON is unambiguously safe; the *image provenance* is asserted but not verified.
  For a store-published commercial app this is a residual (low–moderate) IP risk worth noting.

### 2. ExerciseDB.io — paid one-time dataset (perpetual license)
- Media: animated **GIFs** (movement demo). Has target body-part metadata; GIFs themselves do not draw a
  highlighted-muscle body map (still text/parts, not a Planfit-style colored anatomy figure).
- License (from official FAQ/EULA): "You can use the dataset **commercially** and display the exercise
  GIFs inside your app, platform, or product." "You can **host the JSON and GIF files yourself**, store
  them in your own database, serve them from your own CDN, or **bundle them in your app**." Prohibited:
  "You cannot resell, redistribute, or publish the raw dataset or GIF files as a standalone library or
  competing content package." No attribution required. One-time purchase, perpetual license.
- Coverage: full paid dataset ~**1,394 exercises** (also a free/RapidAPI tier ~1,500 but that tier is
  **non-commercial + attribution required**, so the FREE tier is NOT usable for FitMate). Cost: paid
  one-time (price on exercisedb.io; not disclosed in FAQ). Offline: explicitly bundleable.
- This is the cleanest explicit "yes, commercial app + offline bundle" license of all candidates.

### 3. GymVisual — Non-Exclusive Commercial Royalty-Free License (N-CRFL), paid per asset
- Media: high-quality **2D animated GIFs / illustrations** (8,000+ assets). Some assets show worked
  muscles, but as separate anatomy assets, not a single combined figure-per-exercise by default.
- License (N-CRFL): explicitly permits use in an "Android or iOS mobile application (apps)"; "granted in
  perpetuity and it is worldwide valid"; no attribution stated. Prohibited: "to resell or redistribute",
  "to use in products... destined for resale" as the media itself, "to make available on a website for
  download", "to assign rights to third parties". Copyright not transferred — "You may not claim that the
  Media is your own." In-app display/bundling is allowed; reselling the raw files is not.
- Coverage: 8,000+ assets. Cost: **paid per asset, ~$3–10 each** → expensive at 500–800 exercise scale.
  Offline: bundleable within the app (not as a downloadable library).

### 4. wger exercise database — AGPL-3.0 (code) + CC-BY-SA (data/images)
- Media: photos / illustrations + rich JSON; community-contributed, some video. Muscle info is metadata
  plus optional muscle overlay images.
- License: Application code **AGPL-3.0-or-later**; exercise/ingredient **data + images: Creative Commons
  (CC-BY-SA, see individual entries)** — versions vary per entry. Documentation CC-BY-SA-4.0.
- LEGAL CAVEAT: **CC-BY-SA is copyleft/share-alike** → (a) must give attribution, AND (b) any adapted
  media must be released under the same CC-BY-SA license. Bundling unmodified images is doable with
  attribution, but the share-alike obligation contaminates derivatives and is awkward for a closed
  commercial app. The AGPL only affects the server code, not the data, but is another reason not to fork
  the app itself. Per-entry license variance also means you must audit each image's license individually.
- Coverage: hundreds–~1000+ (community). Cost: free. Offline: downloadable.

### 5. Everkinetic (everkinetic/data) — CC-BY-SA 3.0 / 4.0
- Media: clean 2D exercise illustrations (start/end frames). Same copyleft profile as wger.
- License: **CC-BY-SA 3.0/4.0** — attribution + share-alike required. Same copyleft trap as wger; NOT a
  clean fit for closed commercial bundling. (This is also the upstream of several other "free" datasets.)
- Coverage: a few hundred. Cost: free. Offline: downloadable from the GitHub repo.

### 6. MuscleWiki — proprietary, API-only, NO offline use
- Media: 2000+ exercise **videos** + bodymap images (does show muscles). Closest to the Planfit look.
- License: paid API plans include commercial use, BUT terms **explicitly forbid offline storage**: "You
  may NOT download, export, copy, store, or otherwise retrieve MuscleWiki videos, thumbnails, or bodymap
  images for offline storage." Attribution "Powered by MuscleWiki" required. All content remains
  MuscleWiki's property. => Incompatible with a PWA/app that must bundle media offline; API-only +
  hotlink dependency + anti-scraping enforcement.

### Muscle-highlight overlay (to recreate the Planfit "highlighted muscle" look legally)
- **react-native-body-highlighter** (HichamELBSI) — **MIT license**, SVG-only front/back body with
  highlightable muscle groups. MIT permits commercial use + bundling, attribution only in source notices.
- **react-body-highlighter** (giavinh79) — React.js port, SVG polygons reused from the RN package; ~20
  distinct muscles/regions, anterior+posterior views, SVG data bundled.
- **body-highlighter** (lahaxearnaud) — framework-agnostic, zero-dep fork, works in vanilla/React/Vue/Svelte.
- These let you draw the highlighted-muscle body yourself from `primaryMuscles`/`secondaryMuscles`
  metadata (which both ExerciseDB and free-exercise-db provide), avoiding any need to license Planfit-style
  combined art.

## Recommendation (license-first)
- **Best:** ExerciseDB.io paid one-time dataset (explicit commercial + offline-bundle license, GIF demos,
  ~1,394 exercises) + MIT react-native-body-highlighter for the muscle overlay driven by its muscle
  metadata. Clean written commercial permission; no copyleft; offline-safe.
- **Free fallback:** free-exercise-db (Unlicense, 800+, offline, zero cost) + same MIT muscle-highlighter.
  Accept/mitigate the unverified image-provenance risk (issues #2/#13) — or regenerate/replace images.
- **Avoid for closed commercial bundling:** wger + Everkinetic (CC-BY-SA share-alike copyleft) and
  MuscleWiki (no offline storage permitted).

## Sources
- free-exercise-db repo (Unlicense, 800+): https://github.com/yuhonas/free-exercise-db
- free-exercise-db image-license question (unanswered): https://github.com/yuhonas/free-exercise-db/issues/2
- free-exercise-db "images has copyright?" (unanswered): https://github.com/yuhonas/free-exercise-db/issues/13
- ExerciseDB.io FAQ/license (commercial + offline bundle): https://exercisedb.io/faq
- ExerciseDB-api repo LICENSE: https://github.com/ExerciseDB/exercisedb-api/blob/main/LICENSE
- GymVisual N-CRFL license (app embedding, perpetual): https://gymvisual.com/content/9-license
- wger repo (AGPL code + CC-BY-SA data): https://github.com/wger-project/wger
- Everkinetic data LICENSE (CC-BY-SA): https://github.com/everkinetic/data/blob/develop/LICENSE.md
- MuscleWiki API terms (no offline storage): https://musclewiki.com/api-terms
- react-native-body-highlighter (MIT SVG muscle map): https://github.com/HichamELBSI/react-native-body-highlighter
- react-body-highlighter (React port): https://github.com/giavinh79/react-body-highlighter

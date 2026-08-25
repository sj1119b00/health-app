# Exercise Demonstration Media — Verified Synthesis (commercial in-app redistribution)

Scope: best LEGAL source(s) of exercise demonstration media for FitMate, a commercial Korean
fitness PWA published to Google Play + Apple App Store. Media must visually demonstrate the
movement (GIF/video/multi-frame) and ideally highlight worked muscles (the "Planfit look").
This file synthesizes 22 claims that survived 3-vote adversarial verification (2026-06).

Companion file: `exercise-media-license-legal.md` (earlier per-source license writeup, includes
ExerciseDB.io paid dataset + GymVisual which were not part of the verified-claim set).

## Executive summary

No single free-and-commercially-clean source provides the full Planfit look ("figure performing
the movement + highlighted target muscle") in one asset. The realistic legal path is a
**movement-demo source + a separate MIT-licensed SVG muscle-map overlay** driven by per-exercise
primary/secondary muscle metadata. The strongest verified building block for the muscle-highlight
half is an MIT-licensed SVG body-highlighter (react-body-highlighter / react-native-body-highlighter /
lahaxearnaud body-highlighter / react-native-body-muscles-highlighter) — all MIT, commercially
bundleable, offline, zero/low deps, anterior+posterior, ~16-30 muscle groups, but NONE animate
movement. For the movement half, the candidates carry serious caveats: **free-exercise-db** (yuhonas,
873 exercises, static photos) is labelled Unlicense but the IMAGES' provenance is disclaimed by the
maintainer and a third party traced them to bodybuilding.com — so commercial bundling is legally
risky, NOT clean. **ExerciseDB-api** server code is AGPL-3.0 (network copyleft, hostile to a closed
app) and its GIFs do not draw a highlighted-muscle figure. **MuscleWiki** is the closest to the
Planfit look (multi-angle videos + bodymap muscle images) but is paid API-only and its terms
EXPLICITLY FORBID offline bundling — disqualifying for a PWA + store app whose priority is offline.

Ranked recommendation: **(Best)** a licensed movement-demo dataset that explicitly permits
commercial offline bundling (per the companion file, ExerciseDB.io's paid one-time dataset is the
cleanest written "yes"; not part of this verified set) **plus** an MIT SVG body-highlighter for the
muscle overlay. **(Free fallback)** free-exercise-db photos + MIT body-highlighter, ONLY after
mitigating the unverified image-provenance risk (replace/regenerate images, or self-shoot). Avoid
MuscleWiki for offline bundling and avoid forking exercisedb-api into a closed product (AGPL).

## Findings by source

### A. free-exercise-db (yuhonas) — movement-demo candidate, HIGH legal risk
- Coverage: 873 distinct exercises (programmatically counted from dist/exercises.json; repo says
  "800+"), exceeds the 500-800+ target. [high]
- Media: static instructional JPGs (2 per exercise, start/end), NOT GIF/video/animation; does NOT
  highlight muscles on a body diagram. Muscle info is TEXT only (`primaryMuscles`/`secondaryMuscles`,
  17-value controlled enum) — usable to drive an external muscle-map. [high]
- License REALITY: the Unlicense covers the derived DATA only. The maintainer explicitly disclaims
  knowledge of where the IMAGES came from or whether they are royalty-free ("usage would be at your
  own risk"). A third party (skyerus) and upstream issue #305 traced the images to bodybuilding.com,
  whose ToS forbids reproduction/distribution; upstream CONTRIBUTING.md advises against commercial
  use. => The blanket "Unlicense = clean for commercial bundling" claim was REFUTED. Commercial
  in-app bundling of the images is legally risky. [high]
- Cost: free. Offline: fully downloadable/bundleable. [high]

### B. ExerciseDB-api (exercisedb/exercisedb-api) — movement-demo candidate, AGPL on code
- Media: GIF movement demos; provides `targetMuscles` + `secondaryMuscles` + `bodyParts` TEXT
  metadata (enough to drive a body-highlighter overlay), but the GIFs themselves do NOT render a
  colored highlighted-muscle anatomy figure. [high]
- License: the REPOSITORY SERVER CODE is AGPL-3.0 — strong network copyleft; self-hosting a modified
  fork in a closed commercial PWA/app would trigger Section 13 source-disclosure. Serious obstacle.
  (Distinct question from the media-asset license; treat the code license as a red flag for forking.) [high]
- Coverage: the "11,000+ exercises / 5,000+ GIFs / 15,000+ videos" figure was REFUTED (not supported).
  Treat coverage as unverified here. [refuted]

### C. MuscleWiki API — closest to Planfit look, but NO offline bundling
- Media: high-quality multi-angle videos (front/side, male/female) PLUS "Bodymap images" that
  visualize worked muscles in ULTRA/MEGA tiers — i.e. movement + muscle-highlight, the Planfit look. [high]
- Access/cost: API-only (REST/JSON, X-API-Key). Free BASIC tier = 500 calls/mo via Playground only;
  direct programmatic API needs paid TESTING ($10/mo) or higher; ULTRA $79/mo, MEGA $199/mo. Over
  quota = HTTP 429. [high]
- License KILLER: terms EXPLICITLY PROHIBIT downloading/exporting/storing videos, thumbnails, or
  bodymap images for offline/CDN/cloud storage; media is streaming-only with short caching limits.
  Incompatible with the project's offline-bundle priority. The "all paid plans grant clear in-app
  redistribution/bundling rights" claim was REFUTED. [high]

### D. Muscle-highlight overlay libraries (the "highlighted muscle" half) — all MIT, clean
All four render 2D SVG anterior/posterior body figures that highlight muscles by name/intensity/color
(the Planfit muscle-overlay look), are MIT-licensed (commercial bundling allowed, only obligation =
keep the copyright/permission notice, no copyleft), and do NOT animate movement (must pair with a
movement-demo source). [high]
- react-body-highlighter (giavinh79) — React, SVG, anterior/posterior via `type` prop, MIT (v2.0.5).
- react-native-body-highlighter (HichamELBSI) — RN/Expo, male/female + front/back, ~30 muscles, MIT (v3.2.0).
- react-native-body-muscles-highlighter (AbdullahZaher) — RN/Expo fork, intensity/color, ~24 muscles, MIT.
- body-highlighter (lahaxearnaud) — framework-agnostic, renders to DOM, ZERO runtime deps, 19 muscle
  slugs, anterior/posterior, MIT — best fit for a web PWA, offline-bundleable, no API/hotlink. [high]
- MuscleMap (melihcolpan) — MIT, but SwiftUI/native-Apple-only (iOS17+/macOS14+); CANNOT run in the
  PWA/web build (could only serve a native iOS build's muscle layer). [high]
- DUE-DILIGENCE FLAG: these libs' MIT license covers the CODE; the provenance of the bundled SVG
  muscle ART is not documented in the repos — a minor flag, but the SVG paths trace through a common
  fork lineage (giavinh79 -> RN ports) under MIT.

## Direct answer: is there one source with the full Planfit look under a usable commercial license?
No clean one. MuscleWiki is the only verified source that bundles movement video + muscle-highlight
imagery, but its terms forbid offline bundling (and it is paid API-only), so it fails the project's
offline priority. Therefore muscle-highlighting must be added separately: pair a movement-demo source
with an MIT SVG body-highlighter (for a PWA, lahaxearnaud/body-highlighter — framework-agnostic, zero
runtime deps, offline) driven by the dataset's `primaryMuscles`/`secondaryMuscles` text metadata.

## Ranked recommendation
1. BEST: a movement-demo dataset whose license EXPLICITLY permits commercial offline in-app bundling
   (see companion file: ExerciseDB.io paid one-time perpetual dataset — cleanest written permission;
   not in this verified set, validate the EULA at purchase) + MIT `body-highlighter` (lahaxearnaud)
   or `react-native-body-highlighter` for the muscle overlay from muscle metadata. No copyleft,
   offline-safe.
2. FREE FALLBACK: free-exercise-db (873 exercises, free, offline) + same MIT body-highlighter — but
   only after mitigating image provenance (replace/regenerate/self-shoot the photos); do NOT ship the
   bundled images as-is for a commercial store app.
3. AVOID for this project: MuscleWiki (no offline bundling permitted; paid API-only), and forking
   exercisedb-api server code into a closed app (AGPL-3.0 network copyleft).

## Caveats / time-sensitivity
- free-exercise-db image provenance is the central risk: asserted Unlicense vs. third-party tracing to
  bodybuilding.com (upstream issue #305 still open). Get cleared media before commercial release.
- MuscleWiki pricing/terms and any paid-dataset EULA can change; re-verify the exact license text at
  acquisition time.
- The MIT body-highlighter libs ship muscle ART whose original provenance is undocumented (low risk,
  common fork lineage) — record the MIT notice in app credits.

## Sources
- free-exercise-db (873 exercises, Unlicense on data, muscle metadata): https://github.com/yuhonas/free-exercise-db
- free-exercise-db image-license disclaimer/risk: https://github.com/yuhonas/free-exercise-db/issues/2 ; upstream https://github.com/wrkout/exercises.json/issues/305
- exercisedb-api (AGPL-3.0 code, target/secondary muscle metadata, GIFs): https://github.com/exercisedb/exercisedb-api
- MuscleWiki API (videos + bodymap, no offline storage, pricing): https://api.musclewiki.com/ ; terms https://musclewiki.com/api-terms
- react-body-highlighter (MIT, React SVG): https://github.com/giavinh79/react-body-highlighter
- react-native-body-highlighter (MIT, RN SVG): https://github.com/HichamELBSI/react-native-body-highlighter
- react-native-body-muscles-highlighter (MIT, RN SVG): https://github.com/AbdullahZaher/react-native-body-muscles-highlighter
- body-highlighter (MIT, framework-agnostic, zero-dep): https://github.com/lahaxearnaud/body-highlighter
- MuscleMap (MIT, SwiftUI-only): https://github.com/melihcolpan/MuscleMap

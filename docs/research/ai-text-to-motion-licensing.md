# AI Text-to-Motion Models for Exercise GIFs — Licensing Verdict (academic/technical angle)

Date: 2026-06-15
Scope: Can 2024-2026 text-to-motion diffusion models (MDM, MoMask, T2M-GPT, MotionGPT) generate
gym-exercise animations that a COMMERCIAL fitness app can legally ship to Google Play / App Store?

## BLUNT VERDICT (this angle)

NO. Not legally, not for free. The model *code* is permissively licensed (MIT), but every
mainstream text-to-motion model is trained on **HumanML3D**, which is **derived from AMASS**, and
the outputs use the **SMPL/SMPL-X** body model. **All three of those are non-commercial-research-only.**
AMASS's license explicitly forbids using the data "to train methods/algorithms/neural networks/etc.
for commercial use of any kind" AND forbids "incorporation in a commercial product."

That means: even though you can download MDM/MoMask, run them for free, and get a moving 3D figure,
the **generated motion is a derived artifact of non-commercial training data and a non-commercial
body model.** Shipping it in a paid/store-published app is a license violation, not a gray area.
The model authors themselves disclaim this — see the MDM README caveat quoted below.

This is the decisive finding for the whole research question: the "free AI generate-a-3D-exercise-GIF"
path collapses on training-data and body-model licensing, independent of technical quality.

## THE LICENSING CHAIN (the part that actually decides it)

1. **AMASS dataset** (mocap → SMPL params; the source of nearly all motion training data)
   - License (amass.is.tue.mpg.de/license.html), quoted verbatim:
     - Grants "a single-user, non-exclusive, non-transferable, free of charge right" to
       "use the Dataset for the sole purpose of performing **non-commercial** scientific research,
       non-commercial education, or non-commercial artistic projects."
     - "This license also **prohibits the use of the Dataset to train methods/algorithms/neural
       networks/etc. for commercial use of any kind.**"
     - "Any other use, in particular any use for commercial purposes, is prohibited. This includes,
       without limitation, **incorporation in a commercial product, use in a commercial service**,
       or production of other artefacts for commercial purposes."
     - Commercial licensing only via ps-license@tue.mpg.de (paid, case-by-case).

2. **HumanML3D** (the standard text-to-motion training set; what MDM/MoMask/T2M-GPT/MotionGPT learn from)
   - Built FROM AMASS. The repo cannot even redistribute the data: "Due to the distribution policy
     of AMASS dataset, we are not allowed to distribute the data directly" — only scripts to rebuild
     from AMASS. So HumanML3D inherits AMASS's non-commercial chain by construction.

3. **SMPL / SMPL-X body model** (the output format AND the mesh you'd render to make the GIF)
   - SMPL-X Model License (smpl-x.is.tue.mpg.de/modellicense.html): "non-commercial scientific
     research, non-commercial education, or non-commercial artistic projects. Any other use, in
     particular any use for commercial... purposes is prohibited, including incorporation in a
     commercial product, use in a commercial service."
   - Commercial license is sold separately through Meshcapade (paid). (Note: the *SMPL-X "Body"
     sample template* is CC-BY-4.0, but the parametric MODEL needed to pose generated motion is not.)

4. **The model code itself is a red herring.** momask-codes and motion-diffusion-model are both
   **MIT**. But MIT covers the source, not the trained weights or outputs. MDM's own README states:
   > "Note that our code depends on other libraries, including SMPL, SMPL-X, PyTorch3D, and uses
   > datasets which each have their own respective licenses that must also be followed."
   Translation from the authors: the permissive code license does NOT clear you to ship outputs.

## DOES IT EVEN WORK TECHNICALLY (secondary — licensing already kills it)

- Quality: SOTA on HumanML3D is strong on locomotion/gestures (MoMask FID ~0.045). But gym lifts
  (barbell path, scapular retraction, precise ROM, holding/contacting an implement) are
  out-of-distribution — HumanML3D is everyday/locomotion motion, not weight-training. Expect
  floaty, anatomically-loose reps and no barbell/dumbbell/machine props.
- Output is SMPL parameters / BVH — a naked parametric body. To get a GIF you still must render in
  Blender/Three.js, add equipment, and clean up. So "an AI coding assistant writes code and gets
  GIFs" is false: you need a GPU ML pipeline PLUS a 3D render pipeline PLUS manual cleanup.
- Muscle highlighting: none. These models output a body skeleton/mesh, not muscle activation; you'd
  bolt on a separate (also-licensed) anatomy model.
- 800-exercise coverage: not achievable accurately from text prompts; prompts like "barbell hip
  thrust" are not reliably in-distribution.

## BOTTOM LINE FOR THE ORIGINAL QUESTION

Free + commercially-licensable + accurate + ~800-coverage via AI text-to-motion = NOT achievable.
The blocker is legal (AMASS/HumanML3D/SMPL non-commercial), and it is unambiguous, not interpretive.
The only "free" honest path elsewhere is Mixamo-style ready rigs (separate angle) — and even Mixamo
has limited true gym coverage and its own redistribution caveats.

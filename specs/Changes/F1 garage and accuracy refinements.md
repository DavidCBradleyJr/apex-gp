---
type: change
status: partially_implemented_review_pending
created: 2026-11-17
updated: 2026-11-18
affected_requirements: [AGP-004, AGP-011, AGP-012, AGP-013, AGP-015]
reviewed_without_behavior_change: [AGP-014]
source_head: 4b5b9c86a85c4ac604bc19e4750e1b085bcc922c
source_baseline: not_accepted
---
# F1 garage and accuracy refinements

## Audi installation and D: storage, 2026-11-17

Current local installation is Audi446b /manifestc83e /catalog039c /engine52a5 /cache14,13GLBs/82,218,840bytes. Only Audi GLB bytes change; five exact-model declarations identify seven reviewed paint-only leaves for generic ghost hiding. Original body/wheels, other cars, Ferrari POV/driver/profile and McLaren presentation remain exact. [Installation](../../assets/f1-2026/audi-rings-installation/installation.json), [recipe/limits](../../assets/f1-2026/audi-rings-installation/README.md), dedicated Audi source/UV/binding and recovered173 ledger tests,266 actual quality2 actor/garage checks and five actual-render ghost/player pairs pass. Sampled visual review sees complete rings and clean ghost/garage behavior, with old source glyph shadows and other accuracy limits retained. Further cache14 matrices/checkpoint are separate recorded evidence.

All project/model/evidence/task-browser files were moved to `D:/OrcaWorkspaces/apex-gp/oscar` or task-specific D: directories after full file/hash verification. C: compatibility junctions retain the active Orca/Git/frozen paths; old C: data copies were removed, recovering about4.2GB. Task TEMP/TMP use D:. Older sections below are dated historical stages, including then-uninstalled Cadillac/Audi verdicts. No complete accurate car/interior or reviewed source baseline is accepted.


## Outcome and scope

The Oscar working tree provides a functional garage/podium selection flow for eleven actual 2026 teams plus the original Apex option. Bounded installed corrections cover the Ferrari POV cleanup path, neutral shared-glove geometry, shared-cockpit color handling/mirrors, Ferrari/McLaren material response, Ferrari nose livery in exterior and POV (including its rear-seam correction), Red Bull top-nose legibility, the McLaren front F-sensor/local cap/top-nose legibility and DEWALT/by-Cisco artwork, complete McLaren dry wheels with DD9 junction repair and qualified cockpit/compound presentation, player-facing AERO wording, compositor quality resizing and cache versions. These changes do **not** complete accurate cars and interiors for eleven teams. Only Ferrari has a separate installed POV trial; the other ten use the shared provisional cockpit.

This note reconciles this C checkout only. Canonical [spec instructions](D:/Projects/apex-gp/specs/AGENTS.md), [Home](D:/Projects/apex-gp/specs/Home.md), [review queue](<D:/Projects/apex-gp/specs/Review queue.md>) and [Presentation and audio](<D:/Projects/apex-gp/specs/Requirements/Presentation and audio.md>) were read. D belongs to another active scenery thread; no D spec/source baseline was edited, copied wholesale or accepted. Stable requirement IDs are retained as references; this focused note does not silently replace their canonical contracts.

The [package qualification](../../assets/f1-2026/QUALIFICATION.md) distinguishes runtime integrity from visual accuracy. Historical production/generation ledgers remain missing; the pinned-runtime package fallback checks retained bytes and reproducibility, not recovery of original provenance or correctness of every car.

Earlier cache11 installation was [McLaren complete wheels and reviewed presentation](../../assets/f1-2026/mclaren-wheel-installation/README.md): McLaren `39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a`, engine `c3b548668833a451b6a00e5722e86c16b2dd246de5f1e93e8b2a496a88a5ca46`, catalog `4b9e9d2e`, manifest `bad6447d`, cache `team-garage-11`, 13 GLBs / 76,639,260 bytes. The [checkpoint](../../assets/f1-2026/mclaren-wheel-installation/checkpoint.json) and [freeze receipt](../../assets/f1-2026/mclaren-wheel-installation/freeze-receipt.json) record its then-current copies and evidence. Every other car/POV/driver/profile remains exact to the preceding manifest. Fresh cache-11 podium, twelve-choice cockpit and nose/camera/swap matrices pass. This supersedes the prototype/corner integration holds for the stated bounded scope.

The user-approved [existing Tripo wheel export](../../assets/f1-2026/tripo-wheel-export/README.md) is now preserved as standalone source5aa3d1ea (47,656 triangles /74 parts), with a byte-identical download receipt and four isolated native views. No generation was submitted and the observed Studio balance stayed22,005. It is not installed: lettering, control-map identity, rear hardware, physical registration, live-LCD integration and driver clearance remain unqualified. This source acquisition adds no runtime behavior or accepted interior requirement.

The [narrow LCD-profile capability](../../tools/lib/f1-reviewed-pov-profile.md) permits only the declared original Ferrari driver to frozen V4 transition with LCD X=−.04105. Fixed before/after profile identities, source/target byte checks and snapshot pins reject undeclared or self-repinned drift. All camera, mirror, other LCD and profile fields remain exact. Its earlier [support checkpoint](../../assets/f1-2026/evidence/rb-edge-install-2026-11-17/profile-support.json) records the then-uninstalled capability. After Claude's bounded adoption verdict, the [current installation](../../assets/f1-2026/wheel-refinement/geometry-pilot/v4/INSTALLATION.md) adds the exact snapshots/declaration and driver8ae, with then-cache `team-garage-7`. [Wheel checkpoint](../../assets/f1-2026/evidence/wheel-v4-install-2026-11-17/checkpoint.json) and [actual-game integration](../../assets/f1-2026/evidence/ferrari-wheel-v4-installed-integration/README.md) cover the adopted state. Original44cc remains preserved. The 41 profile checks and actual original/reviewed ledger routes pass; full wheel/anatomy accuracy remains unqualified.

## Requirement deltas and installed behavior

| ID | Local change or reconciliation | Evidence and limits |
| --- | --- | --- |
| AGP-004 | Garage confirmation commits the chosen team and persists it in the existing settings flow. Previewing alone is separate from confirmation. | [Garage Chrome receipt](../../assets/f1-2026/evidence/podium-refinement-2026-11-17/podium-results.json), [UI runner](../../test/podium-chrome-test.mjs). Stored Ferrari confirmation is recorded; corrupt-settings coverage remains the wider settings contract. |
| AGP-011 | Shared cockpit paint values convert sRGB to linear before brightness scaling; suit/glove palette conversion is consistent with r147. LOW mirrors receive an initial image and bounded 1 Hz refresh at 320×64; higher qualities retain their existing cadence. | [Cockpit scene fixture](../../test/cockpit-presentation.html), [installed-correction evidence](../../assets/f1-2026/evidence/installed-corrections/README.md). Pixel variance is a mirror-content gate, not proof of exact mirror shape, image coverage or sustained GPU performance. |
| AGP-012 | The garage exposes actual team models, inspectable views, dragging/keyboard rotation, a lit podium/rise reveal, loading/error status, retry and confirmation. Async tokens discard stale loads; close/destroy stop frames and free resources. Required game-model readiness still gates progression. | [Showroom implementation](../../vendor/car-showroom.js), [garage receipt](../../assets/f1-2026/evidence/podium-refinement-2026-11-17/podium-results.json). The receipt covers 12 choices, failure/retry, confirmation/persistence, closed rendering, mobile overflow and reduced motion. It does not establish model accuracy or sustained FPS. |
| AGP-012/013 | Ferrari-to-other-team cleanup uses Three r147's singular `stopAllAction()` and uncaches the driver root, fixing the nonexistent `stopAllActions()` call. | [Actual-mixer cleanup test](../../test/pov-release-test.js), [initial independent review](../../assets/f1-2026/reviews/claude-2026-11-16.md). Cleanup during/after loading and repeated release are covered; this is not driver-art acceptance. |
| AGP-013 | Non-Ferrari shared hands select a localized neutral dorsal-relief derivative; Ferrari retains its own installed driver/texture behavior. Topology, UVs, palms/fingers and outside-mask source coordinates are preserved. | [Neutral manifest](../../assets/f1-2026/neutral-gloves/manifest.json), [test](../../test/neutral-gloves-test.js), [scene fixture](../../test/cockpit-presentation.html). About 95% of masked relief is reduced; retained cuff/source details, mirrored geometry and procedural sleeve articulation remain limitations. This is not a new accurate team driver or anatomy qualification. |
| AGP-011/012/013 | Bounded Ferrari/McLaren v3 exterior material corrections preserve their geometry/pivots/albedo. Ferrari's top-nose vector layer is installed on both the exterior and separate POV car, addressing the outside/inside livery inconsistency. | [Material installation](../../assets/f1-2026/evidence/material-pilot/installation.json), [material comparison](../../assets/f1-2026/evidence/material-pilot/chrome-comparison-v3.json), [POV consistency checkpoint](../../assets/f1-2026/evidence/pov-consistency-checkpoint-2026-11-17.json), [POV installed Chrome](../../assets/f1-2026/evidence/ferrari-pov-nose-livery/installed/chrome-installed-results.json). Geometry, masking, finite probes and rendering checks do not qualify the entire Ferrari body, marks, wheel or driver. |
| AGP-011/012/013 | The later bounded installation adds Red Bull's padded 2048px top-nose layer and removes Ferrari's artificial rear white closing stroke in exterior and POV. Geometry and other artwork remain preserved. | [RB/edge-stage checkpoint](../../assets/f1-2026/evidence/rb-edge-install-2026-11-17/checkpoint.json), [RB scope](../../assets/f1-2026/redbull-refinement/INSTALLATION.md), [Ferrari edge scope](../../assets/f1-2026/decal-edge-refinement/README.md). Alpha padding changes invisible RGB only; Ferrari additionally changes exactly1,112 visibleRGB texels at the rear stroke. Approximate numbers, shape and full livery remain unqualified. |
| AGP-011/013/015 | Wheel/dashboard/HUD/help/rig display wording uses AERO; cache tags are now `team-garage-11`. Internal `drs*` state and simplified drag-reduction behavior remain. | [Current checkpoint](../../assets/f1-2026/mclaren-wheel-installation/checkpoint.json), [index](../../src/index.html), [play](../../src/play.html), [engine](../../src/game.js). This is terminology/cache consistency, not implementation of a fully correct 2026 active-aero/overtake/energy model. |
| AGP-011/013/015 | Ferrari wheel-face/selectors8ae and paired LCD X profile are installed after bounded review; original non-wheel driver/rig/clip remain exact. | [Installation](../../assets/f1-2026/wheel-refinement/geometry-pilot/v4/INSTALLATION.md), [integration regression](../../assets/f1-2026/evidence/ferrari-wheel-v4-installed-integration/README.md). Five poses compare729,090skin and17,630grip vertices against a separate original; exact matches, live displays, camera modes, errors/readiness/stale handling and nine late-geometry disposals pass. Same-loader preservation evidence is not independent anatomy or continuous-clearance proof. |
| AGP-011/012/013 | McLaren front sensor/cap and nose legibility84fe remain carried into the current 13-mesh wheel successor; the original bounded stage had 8 meshes, exact26-face removal and three static carBody parts. | [Installation](../../assets/f1-2026/mclaren-nose-refinement/INSTALLATION.md), [original-stage checkpoint](../../assets/f1-2026/evidence/mclaren-art-v3-install-2026-11-17/checkpoint.json), [dedicated test](../../test/mclaren-sensor-nose-test.mjs). Original71ec/intermediatecc/reviewed84 ledger paths, fresh12-choice matrices, actual draw-pass hiding and three added-geometry disposals pass. Dimensions/mount, missing marks, native seams, aft needle, surrounding body/tyres and full accuracy remain unqualified. |
| AGP-011/012/013 | McLaren DEWALT/by-Cisco artwork50 remains carried into the current wheel successor; its original installation was texture-only over84fe. | [Installation](../../assets/f1-2026/mclaren-nose-refinement/artwork-v3-installation/INSTALLATION.md), [original-stage checkpoint](../../assets/f1-2026/evidence/mclaren-art-v3-install-2026-11-17/checkpoint.json), [pixel/delta test](../../test/mclaren-art-v3-test.mjs). Exactly5934 opaque RGBA texels change, zero alpha/outside changes; original geometry/UV/nodes/materials/scalars and full84BIN exact. Original71ec/cc/84/50 ledger paths and fresh12-choice matrices/render/swap checks pass. Print dimensions, variants, placement, inherited gaps and full car accuracy remain unqualified. |
| AGP-011/012/013 | Complete McLaren dry tyre/rim assemblies and DD9 repaired junction are installed. Qualified dry cockpit views use source fronts plus an inferred 320-triangle suspension profile; wet restores shared proxies and original suspension. | [Installation](../../assets/f1-2026/mclaren-wheel-installation/README.md), [checkpoint](../../assets/f1-2026/mclaren-wheel-installation/checkpoint.json), [code review](../../assets/f1-2026/reviews/codex-installed-wheel-code-2026-11-17.md). Exact cut-join and finite game-pose checks pass. Prior wheel/corner holds are superseded for this scope; physical CAD, continuous clearance, wet exterior tread and all-team fit remain unqualified. |
| AGP-011/013 | Player and AI wheel print colours use their own simulation compound and owned material clones. A separately sampled non-mip mask is shared/ref-counted; final release disposes it. Ghosts keep the existing translucent material. | [Staged lifecycle](../../assets/f1-2026/mclaren-wheel-installation/staging-report.json), [23-case policy test](../../test/f1-wheel-presentation-test.mjs), [installed wheel receipt](../../assets/f1-2026/mclaren-wheel-installation/evidence/installed-wheels/receipt.json). Original PBR/albedo sampling and other car data remain preserved; this is not a measured rubber/material acceptance. |
| AGP-011 | Compositor physical dimensions synchronize independently of the canvas-resize condition, with Three-compatible floor rounding. | [Quality correction](../../assets/f1-2026/mclaren-wheel-installation/engine-reviewed.json), [three-case DPI/viewport receipt](../../assets/f1-2026/mclaren-wheel-installation/evidence/postfx-resize/receipt.json). Low-to-High quality, DPI 2 and narrow viewport pass; sustained performance is not established. |

AGP-014 was read for context. No new engine voices, audio timbre contract, sample processing or hardware listening acceptance is introduced by this work. Renaming visible AERO text does not assert that the existing internal aero/audio event behavior was replaced. Existing audio verification must not be inferred from visual/package tests.

Earlier checkpoints retain historical driver/cache/inventory versions. The [previous artwork checkpoint](../../assets/f1-2026/evidence/mclaren-art-v3-install-2026-11-17/checkpoint.json) records Ferrari exterior `1ed4b841d0ec2347b939a087552034a028159c310813f8cd28fe507fcc732717`, POV car `2572406aad273faa46ea31fb48422806f36e11941fbc1192a4b03c3ba4205d4c`, adopted driver `8ae51049b2710ad1eb41bc7a4c5dca3b880573a701650dd88fa98113d9c66d70`, Red Bull exterior `19532a5ce4ffd19c4040ac33fd55b1b06f5a8aec59692821a3cd1d0185090281` and then-McLaren `50cdd1c7872fb4110ac66737522f4a287872f6ef296b1b851dc211e0e90227c2`, manifest a8b90cfc / catalog 68e5307b. These are dated evidence pins; that dated McLaren396/c3/cache11 stage is recorded above and in the new checkpoint. No source baseline or complete-car acceptance follows from either record.

## Acceptance examples

1. Given twelve garage choices, when any model finishes loading, its preview is inspectable and confirmation becomes available. Given a failed model request, confirmation remains disabled with a visible error; retry can recover. Rapid team changes must not attach an obsolete result.
2. Given a confirmed team, closing the garage commits/persists that selection; browsing or canceling does not constitute another confirmation. Closing stops the preview loop, reduced motion avoids continuous animation, and mobile layout has no horizontal overflow.
3. Given an installed Ferrari POV, changing to another team releases the actual mixer and assets without a TypeError. Missing/invalid required car/POV assets retain explicit readiness/error handling.
4. Given cockpit mode, center and ±180° steering samples retain wheel/glove/sleeve parenting and live surfaces. LOW mirrors must contain rendered pixels after refresh. Sampling and attachment checks do not establish continuous collision clearance or anatomically plausible full-lock motion.
5. Given the installed Ferrari, the corrected nose layer is visible in both exterior and POV paths. Alpha-tested source-conforming geometry, finite clearance probes and readable limited marks are bounded evidence; full body/livery accuracy remains open.
6. Given player-facing aero text, the visible label is AERO while existing internal behavior remains explicitly described as simplified. A cache version change ensures the bounded release/copy changes are fetched; it does not improve model accuracy.
7. Given the qualified McLaren in dry cockpit mode, its actual front wheels render with inferred suspension. Wet or another team restores shared geometry. Player and AI print colour follows each car's compound; releasing one car retains the shared mask for surviving users, and the last release disposes it.

## Uninstalled studies and review holds

| Study | Current local evidence | Acceptance boundary |
| --- | --- | --- |
| Dedicated McLaren MCL40 structure | [README](../../assets/f1-2026/mclaren-interior/README.md), shell `97187dd0c194bbc4053d9be705a17323f29761e1d4b8cf01ea37b712ad8bc564`; [actual-game fitting report](../../assets/f1-2026/mclaren-interior/evidence/game-fit/game-preview-report.json), [pose comparison](../../assets/f1-2026/mclaren-interior/pose-comparison.html). | 29 parts/12,740 triangles remain uninstalled. The isolated game page uses generic shared wheel/neutral hands as fitting placeholders at proposed anchors. Dominant halo, pale/golden body, inherited blue wheel albedo, crossed full-lock sleeves, inactive mirror faces, missing complete forward exterior and unqualified fit remain. Wet tilted visor evidence cannot calibrate dimensions. |
| Common slick tyre v4 | [README](../../assets/f1-2026/tyre-refinement/README.md), [review receipt](../../assets/f1-2026/tyre-refinement/review-receipt.json), [native v4](../../assets/f1-2026/tyre-refinement/evidence/native-v4-report.json). | Uninstalled open-bore nominal front/rear pair. Native review accepts the bounded arc-separation correction only. Cross-section, fine rubber details, approximate P ZERO artwork, rims, all-car fit and full realism remain open. No whole-triangle deletion of a source tyre/rim is authorized by this study. |
| Ferrari engine-cover/HP panel | [README](../../assets/f1-2026/ferrari-cover-refinement/README.md), [HOLD report](../../assets/f1-2026/ferrari-cover-refinement/review-status.json), pilot `416e2e11aa69d0a1b9e271ad8135e2dc3043075d328eb733894fb900c8cdd89e`. | Frozen/uninstalled; rejected for installation. Actual side blur partly comes from unequal atlas density/default sampling. XY projection over the coarse wedge joins/stretches top HP footprints; geometry grooves, chart/keyline steps and blank missing marks remain. Bounded clean cover/fin retopology is recommended, with exact source preservation outside an explicitly defined replacement. |
| Ferrari dual-car cover retopology | [Original study](../../assets/f1-2026/ferrari-cover-retopo/README.md), [current V2 native review](../../assets/f1-2026/ferrari-cover-retopo/v2/root-native-review.md), exterior4d694095/POVde8d6c1f. | Uninstalled/HOLD after native QA. V2 carries current a9f nose bytes into both variants and removes an explicitly bounded set of outboard remnants. The separated HP core improves, while pointed outer remnants, angular joins, coarse airbox/camera and fin proportions remain. Forward cowl is a separate study. |
| McLaren nose artwork | [Feature hold](../../assets/f1-2026/mclaren-nose-refinement/evidence/FEATURE-HOLD.md), [primary registration](../../assets/f1-2026/mclaren-nose-refinement/evidence/primary-feature-registration.json). | Uninstalled trial. Multiple official views confirm a real F-shaped forward nose sensor occluding printed1 plus a separate aft needle. Its generated blade must not be deleted as a mistaken numeral. Exact3D registration and clean underlying nose remain unresolved. |
| Ferrari coherent forward cowl | [Frozen pilot](../../assets/f1-2026/ferrari-cowl-refinement/pilot-v1/README.md), [native HOLD](../../assets/f1-2026/ferrari-cowl-refinement/pilot-v1/root-native-review.md), [independent audit review](../../assets/f1-2026/cowl-package-contract-study/independent-review-2026-11-17.md). | Uninstalled exteriora8f99879/POVdc0b5250. Approved whole269/280 faces plus partial103/95 boundary parents; retained portions checked independently within Float32/arithmetic bounds, not exact geometry. All75 sampled poses have positive CPU model-space axis separation, minimum21.982mm. Native white ledge improves; angular outer joins, missing sponsor field and inferred shape remain a HOLD. Future body-retopology contract is only a study. |
| McLaren aft-needle proposal3416 | [Frozen proposal](../../assets/f1-2026/mclaren-nose-refinement/sensor-nose-v2-aft/pilot31/README.md), [native HOLD](../../assets/f1-2026/mclaren-nose-refinement/sensor-nose-v2-aft/pilot31/root-native-review.md). | Uninstalled. Exact31-face additional aft-needle scope over84fe gives a thinner dark needle. Nine-edge base remains nonplanar, with13 decal-edge occurrences below higher walls. Interior probes do not prove boundary clearance. Current artwork and front geometry remain preserved. |
| Ferrari cowl shape V2 and art | [Native shape HOLD](../../assets/f1-2026/evidence/next-pilots-native-2026-11-17/cowl-v2-review.md), [separate Peroni study](../../assets/f1-2026/ferrari-cowl-artwork-study/README.md). | Uninstalled. Raised-rear shape11df/c748 reduces worst reported bridge48.17to27.54mm; visible stairs/interfaces and a multi-valued rear-boundary projection need a3Dseam decision. Height-field limitation is not proof either wall should be deleted. Peroni art424e/3793 preservesV1geometry but car lockup/weight, shoulder marks and joins remain unqualified; not merged with shapeV2. |
| Mercedes W17 interior shell | [Primary study](../../assets/f1-2026/mercedes-interior-reference/README.md), [fitting pilot](../../assets/f1-2026/mercedes-interior-pilot/README.md), [native HOLD](../../assets/f1-2026/mercedes-interior-pilot/root-native-review.md). | Uninstalled aeadb411,34parts/9300triangles. Silver/dark/turquoise shell roles are explicit; dimensions/hidden surfaces are inferred. Generic wheel/driver, simple mirrors, broad halo sightline, source join, belts and full-lock sleeves remain provisional. Eleven actual-game views pass rendering checks, not complete interior accuracy. |
| Shared sleeves | [Frozen motion study](../../assets/f1-2026/sleeve-motion-pilot/README.md). | Uninstalled. Real triangle meshes separate in75 sampled angles for two fixtures while original endpoints/neutral geometry remain exact. Arm length still varies; the source cuffs are cloth anchors. A separate fixed-link/wrist-root fitting study is exploratory, with no anatomy or production adoption claim. |
| Ferrari upper-body V3 | [Current study](../../assets/f1-2026/ferrari-upper-body-v3-study/README.md), exterior29520e8a / POV73ff98ce. | Uninstalled/HOLD development. Rolled coaming, inner return and local tip/normal corrections carry earlier bounded artwork; complete joins, inferred dimensions, driver fit and runtime adoption remain unaccepted. |
| Cadillac launch-livery final2c5e | [Current candidate](../../assets/f1-2026/cadillac-launch-livery-study/README.md), [native review](../../assets/f1-2026/evidence/next-pilots-native-2026-11-17/cadillac-launch-livery-final/root-review.md). | Uninstalled. Bounded black right bodywork, crest and TWG artwork improve identity; source shape, other marks/materials, complete livery and dedicated interior remain unfinished. |
| New natural-hand work | [Thenar/palm rig study](../../assets/f1-2026/hand-thenar-palm-rig-study/README.md), [cuff-only working base](../../assets/f1-2026/hand-wrist-thumb-transition-study/README.md). | Uninstalled/HOLD. The cuff-only base resolves 460 static crossing identities without introducing pairs but leaves whole-hand defects; newer corrective shapes do not establish complete anatomy, thumb contact or motion clearance. |

The study table accepts no additional model for installation; bounded installed wheel V4 and the McLaren396 successor carrying the84 geometry/artwork50 are recorded separately above. Ferrari upper-body V3, Cadillac final2c5e and [new hand candidates](../../assets/f1-2026/hand-thenar-palm-rig-study/README.md) remain uninstalled. Reference hashes, vector provenance, byte preservation and rendering mechanics do not certify complete team geometry, material measurements, logos, controls, anatomy or performance. Original source assets and failed candidates remain preserved; no new paid model generation or credit spend is implied.

## Verification record and limits

The initial spec-only reconciliation read existing evidence. Subsequent RB/Ferrari and McLaren84/artwork installations retain their dated checks. Current McLaren396/c3/cache11 has fresh twelve-choice podium/cockpit and nose/camera/swap matrices, 11 wheel/quality cases, three DPI/viewport cases, staged AI/resource lifecycle checks and independent code review. Node package/model/material/profile/cleanup and simulation/race checks pass as recorded by the current installation. Earlier cache10 matrices and its quality-target failure remain archived; they are not substituted for the fresh cache11 receipts. Cover/cowl and hand evidence remains separate uninstalled pilot work. Receipt scope/date/inputs remain authoritative; earlier hashes must not be presented as current installed-byte evidence.

- Garage receipt: all eleven team GLBs plus Apex, visible failure/retry, confirmation/persistence, keyboard/front view, closed loop, mobile, reduced motion and zero captured JavaScript exceptions.
- Current installed package checkpoint: package reports PASS for eleven teams/thirteen files (76,639,260 bytes); exact presentation capability, mask composition, POV nose/assets and nested override fixtures are recorded. Original production source ledger and anatomical acceptance remain absent.
- Isolated McLaren fitting checks: actual r147 game main-render transforms at 0/±180° and +60° car yaw, cuff-target attachment and WebGL error 0. This is a preview-hook check, not physical fit.
- Frozen Ferrari cover: seven matched source/pilot camera views, visible HP region pixel content, exact source binary/mesh/material/node preservation and source-plane conformance pass. Root visual HOLD overrides any implication that these mechanical tests accept the art.
- Independent [initial review](../../assets/f1-2026/reviews/claude-2026-11-16.md) and [refinement review](../../assets/f1-2026/reviews/claude-refinement-2026-11-17.md) distinguish bounded corrected defects from the unmet full eleven-team realism objective.

## Local drift refresh

Executed against **C Oscar only** on 2026-11-17:

```text
node D:/Projects/apex-gp/tools/spec-sync.mjs --root C:/Users/dbrad/orca/workspaces/apex-gp/oscar
exit 0: Inventory refreshed: 2037 source file(s), 2037 pending review, 3 generated file(s) updated.

node D:/Projects/apex-gp/tools/spec-sync.mjs --root C:/Users/dbrad/orca/workspaces/apex-gp/oscar --check
--check exit 1: Spec review needed: 2037 changed source file(s); no reviewed baseline; inventory current.
```

Earlier refreshes had 577/587/588, 784, 812, 1221 and 1385 entries; the historical commands above recorded2037. After the actual complete-wheel installation and cache11 evidence, a new refresh recorded2388 source files/2388pending; its immediate check saw2390 and a stale inventory as two in-flight worker records arrived. Further tool refreshes update the generated [snapshot](../Codebase%20snapshot.md), [review queue](../Review%20queue.md) and `.spec-state.json`; those generated files retain their exact observed inventory and ongoing workers may make it stale. The initial local baseline is absent, so all eligible source entries appear Added/pending; these counts are not claims of regressions. Binary assets/vendor files are excluded from this text drift scan and require their separate package/asset checks. Curated spec files are also excluded from source fingerprints.

**No `--accept` ran, no D baseline changed, and no in-flight artwork was accepted.** This gate is unfinished local specification review, not a blocked product test. Completing review of the generated queue, reconciling affected canonical requirements through their owning thread and deliberately establishing a suitable local baseline remain pending. Full model/interior accuracy and held-pilot decisions remain separate product work.

## Recovery history and subsequent installation, 2026-11-17

After Orca restarted, the interrupted Ferrari POV native render was verified complete and was not repeated. Three stopped internal agents were replaced from their saved files. Dedicated Chrome9333 remained live; former HTTP8779 process11068 was gone and the port absent. Root restored one read-only loopback server using `.preview/review-server.mjs` in Orca terminal `term_b6959048-d540-4c6e-99c5-03efedaf0ef1`, then verified served engine13ba. The CLI path had appeared missing under the default sandbox but succeeded unchanged with approved escalation; no alternate Orca build was used.

The recovered [wheel integration proposal](../../assets/f1-2026/mclaren-wheel-integration-study/README.md) and [corner cleanup](../../assets/f1-2026/mclaren-wheel-corner-study/README.md) were frozen/uninstalled at engine13ba/cache9, 13 GLBs / 69,696,764 bytes. Those original holds and receipts remain historical. The later DD9 repair and [complete-wheel installation](../../assets/f1-2026/mclaren-wheel-installation/README.md) now implement the declared builder/runtime conditions and supersede those holds for bounded McLaren396/c3/cache11 adoption. The [Ferrari upper-body V3](../../assets/f1-2026/ferrari-upper-body-v3-study/README.md), its active [V4 inlet successor](../../assets/f1-2026/ferrari-upper-body-v4-study/README.md), [Cadillac final2c5e](../../assets/f1-2026/cadillac-launch-livery-study/README.md), earlier [Ferrari artwork](../../assets/f1-2026/ferrari-upper-body-art-study/README.md) and [newer natural-hand work](../../assets/f1-2026/hand-thenar-palm-rig-study/README.md) remain uninstalled. Their separate findings are reconciled in [qualification](../../assets/f1-2026/QUALIFICATION.md). A separate Cadillac installation is being staged for review without changing live files. No complete accurate car or reviewed source baseline is accepted; another local inventory refresh will be needed after active worker changes settle.


## Cadillac installation and next studies

[Cadillac2c5e](../../assets/f1-2026/cadillac-livery-installation/README.md) is now installed after independent ADOPT-BOUNDED review, replacing9c619 via the existing override with31inputs. Current manifest875abd54/catalog184abdaa/engine69c50dc5/cache13 contains13GLBs/79,307,016bytes. Other model/profile bytes remain exact. Dedicated source-affine105face/floor/decal tests, original9c ledger route,223actual high-quality actor/garage checks, fresh12choice matrices and64/64nose/swap/11McLaren wheel cases pass. Cache12ghost A/B identified filled paint supports; cache13 hides only the exact2c ghost leaves, preserving original body/wheels and normalplayer/AI. Root sampled visual and independent code reviews pass; full car accuracy stays open. [Current checkpoint](../../assets/f1-2026/cadillac-livery-installation/checkpoint.json), [immutable freeze](../../assets/f1-2026/cadillac-livery-installation/freeze-receipt.json) and historical snapshots retain those distinct phases.

The [Audi446 rings pilot](../../assets/f1-2026/audi-rings-livery-study/README.md) is frozen/uninstalled pending independent bounded review; official path, local cleanup and UV/material binding scope pass, while placement/finish/all-LOD/performance remain unqualified. Ferrari V5/V6 shape and new hand/driver integration remain active outside frozen artifacts. Earlier paragraphs describing Cadillac as uninstalled are dated pre-adoption history, superseded by this record. No local reviewed source baseline or complete accurate team car is accepted.


After the Cadillac/Audi records and cache13 verification, a local refresh recorded2631textfiles/2631pending. Its immediate check saw2635 and inventory drift while workers wrote new drafts; no reviewed baseline exists. This records the actual observation without accepting the in-flight art or inventing a clean source queue.


The cache14 checkpoint is now [frozen](../../assets/f1-2026/audi-rings-installation/freeze-receipt.json) at1fbcd588 (131files/7inputs), with14CPU checks,266Audi checks, five rendered ghost/player pairs, twelve-choice podium/cockpit, three Ferrari POV angles, three McLaren front cameras/swap/disposal and eleven wheel cases. The current runner corrections preserve exact supported identities and geometry/visibility checks; historical cache9/84 expectations are retained in diagnostics. The fresh local text inventory recorded2936entries/2936pending and an inventory-current read-only check; no baseline was accepted. [Cadillac4e62 nose study](../../assets/f1-2026/cadillac-nose-livery-study/README.md) is uninstalled/frozen for independent review; [native review](../../assets/f1-2026/evidence/next-pilots-native-2026-11-17/cadillac-nose-black11-v1/root-review.md) records the improvement and limits. [Ferrari ca295 native review](../../assets/f1-2026/evidence/next-pilots-native-2026-11-17/ferrari-upper-body-v7-lower-shell/root-review.md) holds installation pending a deeper red wrap and sponsor field. Right-hand artwork/relief and cuff work remain active. All task storage and Blender session temp are on D:.


## Cache 15 Cadillac central nose and decal validation

Cadillac?s February launch livery now has a dark central nose and a photo-traced white 11. The installed update covers selection, exterior cameras and AI. The number uses a cutout map in the main and shadow passes. All three of the car?s paint supports stay hidden in the cockpit and on ghosts. The original car body and wheels remain visible on the ghost. AGP-011 and AGP-013 continue to track dedicated cockpit fidelity. [Model and actual-game evidence](../../assets/f1-2026/cadillac-nose-installation/README.md).

The package recovers exact 9c619 and 2c5e Cadillac inputs and checks their geometry and pivots before installing the reviewed 4e62 derivative. Known source hashes allow the builder to read a missing mesh count from the corresponding GLB. The paint-support guard rejects multi-primitive meshes so the builder agrees with the renderer?s named-mesh contract. Audi?s recipe refers to identical cache 14 snapshots for the two advancing code inputs. The original cache 14 catalog replays exactly from those snapshots.

McLaren?s revised team shell reduces sampled halo coverage and raises the display in the matched preview. Generic sleeves obscure much of the display at lock, the inner rim clips the generic gloves, and the cowl color needs further work. Its preview records the fitted mirrors, source wheels and suspension. [McLaren sightline study](../../assets/f1-2026/mclaren-cockpit-sightline-study/README.md).

## Cache 16 Aston Martin AMR26 sidepods

The Aston entry on the local podium and in the game uses the Bahrain-test sidepod art. The dark fields and approximate Aramco lettering on both flanks are based on the actual test car. The five-mesh original geometry provides the exterior and wheel pivots. The upper wing, lettering beyond the sidepods and dedicated cockpit remain open. [Model scope and verification](../../assets/f1-2026/aston-sidepod-installation/README.md).

The packager validates the b8d3 source and the d7fb textured derivative. All 12 choices passed the garage and cockpit matrices, and Cadillac passed its 770 actor checks with the new cache. Both Aston studies replay from the exact preserved original without requiring the original vendor asset path. The separate [Mercedes sightline](../../assets/f1-2026/mercedes-cockpit-sightline-study/README.md) and [McLaren wheel](../../assets/f1-2026/mclaren-wheel-prototype/README.md) preview live mirrors and telemetry. The Ferrari cuff renders show the difference between closing the wider visible hem and shrinking a thin camera slit. [Ferrari matching measurements](../../assets/f1-2026/evidence/next-pilots-native-2026-11-17/hand-turn-cuff-diagnosis/README.md).

## Cache 17 Alpine launch sidepods

The local Alpine entry shows pink BWT and white MSC on both flanks in the garage and on track. The original model and wheel pivots support the new cloned body atlas. The cache-17 browser verified the exact model response, source wheels and active paint material. The preserved Alpine 4e8d and the archived cache 14–16 packages replay through the package builder. [Alpine artwork and runtime checks](../../assets/f1-2026/alpine-sidepod-livery-study/README.md).

The Mercedes W17 cowl matches the existing nose boundary and removes old graphics from the centered driver view. Aston Martin's modeled two-blade wing adds a sampled gap while keeping the sidepod work. Both prototypes still have unfinished joins. [Mercedes cowl](../../assets/f1-2026/mercedes-cockpit-cowl-join-study/README.md) · [Aston wing](../../assets/f1-2026/aston-two-blade-wing-study/README.md)

## Cache 18 Aston rear wing and Williams flank artwork

The local AMR26 has two separate static rear-wing blades, revised endplate seats, two pylons and the raised camera geometry. The FW48 has the February launch Atlassian, Komatsu and Barclays flank artwork. The garage and production player loaded their exact versioned GLBs. [Cache 18 installation and checks](../../assets/f1-2026/cache18-installation/README.md).

The Mercedes cowl has a color-matched finish and formed lower return at the original nose boundary. The McLaren route clears sleeve-to-cabin contacts at six matched intermediate poses while keeping the display clear in the game sweep. A W17 lower flange and McLaren intermediate contacts and rigid-glove transfer still need fit work. [Mercedes finish](../../assets/f1-2026/mercedes-cockpit-finish-study/README.md) · [McLaren cabin routing](../../assets/f1-2026/mclaren-cabin-routing-study/README.md)

## Cache 19 Aston rear flap motion

The upper rear wing splits into a moving center and two stationary tips with modeled bearing pins. The game turns the flap through 10° in 250 ms of render simulation time using the player or opponent's own AERO state. The saved-lap ghost uses the corner position because the saved trace has no AERO channel. The geometry, pivots and travel are game estimates. [Installation and evidence](../../assets/f1-2026/cache19-installation/README.md)

The dedicated W17 wheel reads the existing live gauge and clears the finished shell in 73 sampled poses. The MCL40 handoff keeps at least one articulated glove seated at 361 whole-degree samples with zero recorded hand-to-wheel or hand-to-hand crossings. Both cockpit previews still have sleeve fit issues, and the McLaren left and right routes have different clearance limits. [W17 wheel](../../assets/f1-2026/mercedes-w17-wheel-study/README.md) · [McLaren articulated handoff](../../assets/f1-2026/mclaren-grip-handoff-study/README.md)

## Cache 20 Aston endplate artwork

Dark teal upper endplate panels and both official Coinbase wordmarks are installed. The artwork uses 175 exact source triangles with a dedicated atlas. The 10° AERO motion, stationary tips and ghost material behavior pass in Chrome, along with all 12 podium and cockpit choices. Lower markings and rear-shell geometry remain open. [Installation and evidence](../../assets/f1-2026/cache20-installation/README.md)

## Cache 21 independent cockpit mirrors

The engine uses the real mesh center of each modeled mirror and separate rearward views. The view angles are game estimates. Shared and dedicated glass still use the same render-target layout. Low quality and cockpit switching refresh the correct views immediately. Chrome confirmed both rear markers and all 12 selections. [Mirror checks](../../assets/f1-2026/cache21-mirror-installation/README.md)


The uninstalled Mercedes assembly now loads the finished cowl, fitted wheel and clipped forward body as one GLB, with two mirror attachment roles, one live display role and a pinned hub. The game loader verified 48 independently drawn primitives. The coordinated sleeve prototypes clear the sampled pair contacts but still obscure additional parts of the display at some angles. [Static assembly](../../assets/f1-2026/mercedes-w17-cockpit-assembly/README.md) · [Coordinated sleeve study](../../assets/f1-2026/mercedes-w17-coordinated-sleeve-study/coordinated-fit-report.json)

## Cache 22 Haas launch side artwork

Haas has a clearer HAAS wordmark on both sidepods and improved GR engine-cover lettering from the documented launch views. The original mesh and wheel assemblies carry through. Both live side views and all team podium and cockpit choices passed. [Release and test evidence](../../assets/f1-2026/cache22-haas-installation/README.md)

## Cache 23 Mercedes W17 cockpit

Mercedes selection uses the fitted W17 shell, forward body and rigid steering wheel with live gauges and both live mirrors. The vehicle runs with the installed exterior road wheels and shared neutral gloves. The coordinated sleeve path clears both full locks and retains the existing cuff targets. The 721-pose fit, eight direct engine comparisons and actual selection and fallback checks passed. The display remains obstructed at some intermediate steering angles. [Installed cockpit](../../assets/f1-2026/mercedes-w17-game-fit/README.md)

## Cache 24 Racing Bulls sidepods and Mercedes loading

Both VCARB 03 VISA wordmarks read correctly on the original sidepods. The four white wheel covers and the source geometry remain exact. Mercedes remains driveable during an intentionally held cockpit request and returns to the normal fitted cockpit after loading. The team and camera lifecycle, both VCARB game side views and all 12 podium and cockpit choices passed. [Current release](../../assets/f1-2026/cache24-racing-bulls-installation/README.md)


## Cache 25 Audi sidepod lettering

The local Audi R26 uses readable Revolut lettering on both silver sidepods. The package carries forward the two upper-cover ring patches and original geometry, UVs, wheel pivots and alpha. Original and intermediate Audi source routes reproduce the same installed catalog. Left placement borrows the reading direction and slope from a later official studio car. Exact shape and later-livery matching remain open. [Installed Audi scope](../../assets/f1-2026/cache25-audi-revolut-installation/README.md)

The Racing Bulls compound preview applies new 2026 tyre lettering to four original wheel meshes. The browser confirmed red, yellow and white markings, wheel motion and independent player/AI compound tint. Some donor print remains on the right rear. McLaren's attached sleeve pilot clears the wheel, trim and LCD in 442 sampled late-turn poses, but the raised sleeves obscure part of the forward view and an earlier transition still clips the cabin. Both previews remain separate from the installed package. [Tyre preview](../../assets/f1-2026/racing-bulls-sidewall-study/README.md) ? [McLaren fitting](../../assets/f1-2026/mclaren-coupled-lock-study/README.md)


## Cache 26 Racing Bulls dry tyre sidewalls

The VCARB 03 now has distinct red, yellow and white 2026 dry-sidewall markings. The models retain the original wheels, covers and pivots. The normal game served the expected asset and verified separate Soft player and Medium AI materials, wheel motion and translucent ghost wheels. Both Racing Bulls side views still carry the cache 24 VISA artwork. Wheel-cover finish and wet tread remain open. [Installed update and matched captures](../../assets/f1-2026/cache26-racing-bulls-tyre-installation/README.md)


## Cache 27 Audi engine-fin artwork

Both R26 sides now show the BP Helios and lettering in place of the distorted original print. The previous Revolut and ring art and all geometry carry through. The installed quality-2 player, AI, garage and ghost suite passed. [Release and captures](../../assets/f1-2026/cache27-audi-bp-installation/README.md)

## Cache 28 Ferrari forward cowl

The SF-26 exterior and driver view carry the same white deck, thin red stripe and approximate Peroni design. Both exports install through a paired body-albedo override with their predecessors, restoring the same catalog from original and prior installed ledgers. The driver camera and controls and the installed nose layer are preserved. Three driver angles, an exterior shot, all 12 podium and cockpit choices, and five ghost cases passed. [Release and captures](../../assets/f1-2026/cache28-ferrari-forward-cowl-installation/README.md)

The separate McLaren low-flight preview keeps the forward view clear at both full locks in its sampled range. A more inward grip roll and earlier withdrawal reduce the near-neutral failures, with 20 remaining on the 121-sample comparison. [Motion and remaining contacts](../../assets/f1-2026/mclaren-low-flight-study/README.md)
The separate McLaren bilateral-grip fitting relieves the inner shoulder and wall and raises the steering hub. Both hands remain seated at 95 half-degree samples from −23.5° to +23.5° with no tested intersections and a clear LCD. Driver-eye captures confirm center and both endpoints. At ±24° the descending glove contacts the shell. The model remains a preview while the midrange handoff, reference wheel face and glove finishing are open. [Geometry, fit and driver-eye evidence](../../assets/f1-2026/mclaren-bilateral-grip-study/README.md)

The McLaren Baku wheel preview moves the colored controls onto broader wings around a smaller live display. The separate upper inner-wall fit resolves earlier wheel-to-wall crossings while preserving the outer shell and rails. Both hands stay seated at 260 sampled angles from −64.5° through +65°. The first failures are inter-sleeve contacts at −65° and +65.5°. Seven driver views passed in the game renderer. The fitted parts remain a preview while the regrasp and final grip and cuff detail are open. [Wheel, shell and driver-seat verification](../../assets/f1-2026/mclaren-baku-wheel-study/README.md)

The McLaren preview now uses a mirrored first release, opposite-rail catch and second withdrawal for both full locks. All 1,441 quarter-degree samples on the pinned Baku wheel and shell keep at least one glove seated, with zero checked intersections and a clear live display. The forearms retain their modeled link lengths. Native continuity checks cover 68 motion boundaries and the local renderer covers both locks and all main transitions. The highest arm and glove obstruction is 62 of 189 central track samples during the catch. The motion remains in preview pending runtime integration and glove finish. [Full-lock preview and evidence](../../assets/f1-2026/mclaren-steering-handoff-study/README.md)

## Cache 29 McLaren MCL40 cockpit

The animated garage now leads to the dedicated MCL40 cockpit when McLaren is confirmed and the driver camera is selected. The cockpit uses the Baku-reference steering wheel, live display, independent mirror views and articulated hands from the verified full-lock route. The dry and wet wheel branches keep their own suspension endpoints. A delayed or failed dedicated load falls back to the shared cockpit, and a new selection restores the fitted cockpit. All 12 podium and cockpit choices passed. Garment finish, exact controls, the driver-eye nose artwork and the visible front wing remain incomplete. [Installed McLaren captures and checks](../../assets/f1-2026/mclaren-cockpit-integration/README.md)

## Cache 30 McLaren cockpit nose and front wing

The driver view shows the existing exterior nose, number and decals, black forward F-sensor, front wing and source suspension. The clipped forward shape joins the fitted cowl while the installed wheel, mirrors and handoff carry through. Wet front tyres use the McLaren wheel pivots and fitted envelope. Both front tyres clear the new assembly in all dry and aligned-wet samples. The centered driver camera partly hides the new artwork behind the wheel and halo. Exact front-wing surfaces, wet tread and the pale aft needle remain open. [Installed forward context and clearance](../../assets/f1-2026/mclaren-forward-cockpit-study/README.md)


## Cache 31 Audi R26 cockpit

Selecting Audi now loads a fitted R26 driver view with the three-selector steering wheel, live display and mirrors, articulated red gloves, silver halo and padded tub. The cockpit carries forward the installed nose and front wing and reuses the original dry tyres. Wet proxies match Audi's front pivots. All 361 sampled steering positions cleared the tested surfaces. At both 128° turns, a sleeve covered one display sample. Both graphics settings and shared-cockpit fallback passed. Exact cabin dimensions, controls and garment details remain open. [Installed cockpit, reference images and checks](../../assets/f1-2026/audi-r26-cockpit-study/README.md)

## Cache 32 Red Bull RB22 cockpit

The normal garage selection now leads to the fitted RB22 cockpit with the Bahrain wheel controls, animated hands, live display and independent mirrors. The cabin retains the forward nose and wing artwork from the prior installed exterior and trims the original cockpit copy locally around both front tyre pivots. The wheel envelope clears the retained surfaces in 1,442 checked positions, and the 361-pose steering matrix reports no openings lost at the display. Exact dimensions, halo marks and tyre artwork remain open. [Installed Red Bull cockpit and checks](../../assets/f1-2026/redbull-rb22-cockpit-study/README.md)

## Cache 33 Cadillac MAC-26 cockpit

Selecting Cadillac from the podium now loads the MAC-26 cabin with three rotary selectors, stepped thumb controls, live dash and mirrors, and a silver-left and graphite-right surround. The forward body maintains its vertex-color finish, original texture and nose number. After trimming 218 cockpit-only wheel-near faces, front tyre geometry at Cadillac's pivots clears 1,442 comparison poses. Steering and display checks passed at 361 angles, and all 12 podium and cockpit choices passed. Exact dimensions, rear paddles, detailed control markings and tyre artwork remain open. [Installed Cadillac fitting and checks](../../assets/f1-2026/cadillac-mac26-cockpit-study/README.md)

## Cache 34 Aston Martin AMR26 cockpit

Aston Martin now loads the AMR26 cockpit from the animated podium. It has a 280 mm wheel, five rotary selectors, live dash and mirrors, a charcoal halo with a lime trace and teal shoulder surrounds. The wheel scale and arm routing work through all 361 checked steering positions without intersections. One edge ray to the display is blocked at +128°. The retained nose and wing use the installed body and texture, and the trimmed cockpit copy clears all 1,442 tyre samples. Original nose graphics, halo sponsor artwork and tyre details remain open. [Installed Aston Martin cockpit and verification](../../assets/f1-2026/aston-amr26-cockpit-study/README.md)

## Cache 35 Williams FW48 cockpit

Williams now has a dedicated cockpit based on the team's 2026 Bahrain onboard. The compact wheel has a live dash, simulated shift lights, visible color-matched controls and four inferred lower selectors. The shell has a dark halo, gold halo wraps, blue shoulder decks, and live rear-view mirrors. The 361 tested steering poses had no intersections. One display edge ray is blocked at +128°. The original forward body carries through with 842 tyre-envelope faces and a 34-face detached fragment removed from the cockpit copy. [Installed Williams cockpit and verification](../../assets/f1-2026/williams-fw48-cockpit-study/README.md)


## Caches 38–41 Haas, Alpine and Racing Bulls

The team garage now connects all eleven 2026 entries to dedicated cockpit assets. Haas uses the photographed VF-26 face and sculpted white and dark halo. Alpine has pink and blue bodywork and the five-selector 2026 A526 wheel. Racing Bulls has a VCARB 03 carbon wheel and white and blue cockpit shoulders. Each of the three has a live display, a 15-lamp simulated shift row and independent mirrors. Browser binding uses the model’s carbon texture when one is present, as on Racing Bulls.

The three exports cleared all nine native contact categories across 361 positions each. Their front tyres use the original pivots with the shared cockpit tyre geometry. Alpine’s cockpit copy removes two detached wheel pieces. Racing Bulls’ cockpit copy removes the 248 triangles of the two original mirror caps and upper stalks. Measured factory dimensions, exact tyre and exterior artwork, continuous clearance and detailed lower hardware remain open. [Haas evidence](../../assets/f1-2026/haas-vf26-cockpit-study/README.md) · [Alpine evidence](../../assets/f1-2026/alpine-a526-cockpit-study/README.md) · [Racing Bulls evidence](../../assets/f1-2026/racing-bulls-vcarb03-cockpit-study/README.md)

The final 12-choice cockpit and podium matrices passed, including exact model identity for all 11 teams. [Cockpit results](../../assets/f1-2026/evidence/cockpits-cache41/cockpit-results.json) · [Podium results](../../assets/f1-2026/evidence/cockpits-cache41/podium-results.json)

## Cache 43 Cadillac rear wing

Cadillac uses a February reference rear wing with a visible slot, bow-shaped mainplane, white CADILLAC flap, asymmetric IFS endplates and slim dark-red lenses. The existing AERO control rotates the inboard flap through a 10° game-fitted range. Player and AI model instances each follow their own race state. The ghost uses the corner setting. Aston Martin continues through its own pinned aero model.

The design replaces one detached 2,028-triangle source assembly. Native checks clear 41 sampled flap positions and 48 sampled rear-wheel rotations. Exact equality of the clipped forward region and a byte-identical cockpit rebuild support the updated exterior and cockpit metadata. The body geometry outside the wing, nose and flank art, and wheel assemblies match their previous source. The chassis dimensions, actual flap travel and aerodynamic response remain inferred. [Cadillac fitting and evidence](../../assets/f1-2026/cadillac-rear-wing-study/README.md)


## Cache 44 Mercedes W17 sidepods

The January W17 sidepod artwork now shows readable PETRONAS and TeamViewer on both flanks, with the turquoise pigment corrected along the existing shoulder ribbon. The original body and wheels retain their geometry and pivots. The dedicated cockpit assembly and wheel replay from the preserved stock exterior. The package accepts both the recovered stock ledger and the reviewed derivative. All 12 garage and driver-view choices pass. High-zoom text softness, remaining exterior artwork and production body dimensions are open. [Mercedes artwork and checks](../../assets/f1-2026/mercedes-sidepod-art-study/README.md)


## Cache 45 Mercedes W17 front wing

The early W17 has a separated front mainplane, a fixed middle element, and two moving upper flaps with a fixed bridge. The garage and driver view carry the same wing and the same capped cut to the donor forward body. Each active Mercedes instance uses its own AERO state. The player cockpit follows its exterior, and the ghost uses the corner position. The 10° motion is a game-fitted visual range. Both flaps cleared 41 sampled positions, and the newly installed model passed the quality-2 player, AI, cockpit and ghost exercise plus the 12-choice garage and driver-view matrices. [Mercedes fitting and verification](../../assets/f1-2026/mercedes-w17-front-wing-study/README.md)


## Cache 47 Haas VF-26 front wing and nose

The Haas exterior and driver view carry the early three-element wing and a shared No. 87 launch nose atlas. The fixed mainplane, high diveplanes and channelled footplates stay fixed while AERO moves the left and right sections of both adjustable elements through a 10° game-fitted range. The driver view follows the player, AI state is independent and the ghost uses corner mode. The wing is about 49 mm ahead of the conservative rigid tyre envelope at the closest sampled pose. The native fit, package source routes, quality-2 AERO and all 12 garage and cockpit choices passed. [Haas assets and checks](../../assets/f1-2026/haas-vf26-forward-aero-study/README.md)


## Cache 48 Red Bull RB22 front wing and exterior finish

Red Bull's early front wing has a fixed mainplane and four independently mounted sections across the two adjustable elements. The driver's model carries the same wing and the existing nose artwork. The exterior adds Oracle to both sidepods and a separate graphite tyre material with the rim rings retained. Existing AERO states drive the four sections through their fitted 10° range, with independent AI and a closed ghost. The wing clears the dry tyre envelope by at least 17.5 mm at the tested positions. The native fit, source-ledger replays, live AERO and all 12 garage and cockpit choices passed. [Red Bull evidence](../../assets/f1-2026/redbull-rb22-front-aero-study/README.md)


## Cache 50 Ferrari SF-26 front wing

The garage Ferrari and its dedicated driver view use a reference-led front wing with a fixed mainplane and four moving flap sections. Melbourne photos and the team’s FIA filing inform the three elements, splayed mounts and linked motion. The car keeps the existing forward cowl paint, nose decals and driver rig. The game uses a 10-degree visual travel range on the existing AERO state. The player and cockpit stay synchronized while each AI uses its own state and the ghost stays in corner position.

The replacement removes 6,218 matching detached faces per model. The review checks both original and intermediate ledger routes, paired adoption, exact retained face order, 41 sampled poses, seated bearings and zero visible nose-mask intersections. The minimum modeled tyre margin is 58.45 mm. Quality-2 AERO, the animated garage and all 12 driver-view choices passed. Exact flap dimensions, continuous clearance and details outside the front wing remain open. [Ferrari fit and evidence](../../assets/f1-2026/ferrari-sf26-front-aero-study/README.md)


## Cache 51 Ferrari SF-26 road wheels

The early SF-26 has dark recessed BBS rims, Pirelli’s 2026 chequered sidewalls and blue Cinturato wet markings with tread relief. The garage and gameplay use the matched wheel assemblies. The existing steer and spin nodes, pivots, front wing, driver and optics carry forward. Dry compound colors and wet textures follow simulated compound per car. Chassis response and compound handling stay as before.

Neutral and rear tests clear the retained body, and the wing has over 58 mm of modeled tyre clearance. Existing inboard front suspension contacts remain visible at extreme lock. Exact tyre cross sections, wet tread geometry, and hidden hardware remain approximate. [Road wheel references and verification](../../assets/f1-2026/ferrari-sf26-road-wheel-study/README.md)


## Cache 52 Ferrari SF-26 front suspension

The Ferrari exterior and driver view use narrow carbon continuations from nine original front suspension joints. The front wheels retain their source pivots and steering range. The AERO model, tyre compounds and dedicated cockpit carry forward.

The paired models reproduce from the scoped 0.510 m cuts and preserve the original binary prefixes. Each front wheel cleared unintended body and link contacts at 164 sampled poses. The axle-to-spindle seats stayed engaged. Matched before and after cockpit views show the silver fragments removed at full lock. The pickup and axle geometry remains a game-fit estimate based on early references. [Ferrari suspension evidence](../../assets/f1-2026/ferrari-sf26-front-suspension-study/README.md)


## Cache 53 McLaren MCL40 front wing

McLaren now has a paired early-season front wing with a fixed papaya-accented mainplane, two moving upper elements and separate fixed tips. The two pylons meet the lower element. ONEflight, Mastercard and Workday follow the photographed roles. The existing AERO state synchronizes the player and cockpit, with an independent state for each AI car and a closed ghost.

The native fit replaces 5,219 detached donor faces and tests 41 angles with at least 74.5 mm of conservative wheel clearance. The fitted cockpit profile, live optics, steering handoff, nose artwork and reviewed complete wheels stay in place. The technical test covers the known early variant and nominal game motion. Factory dimensions, small print and later-season hardware remain open. [McLaren front wing and evidence](../../assets/f1-2026/mclaren-mcl40-front-aero-study/README.md)

## Cache 54 Aston Martin AMR26 Melbourne front aero

The AMR26 garage, exterior and dedicated cockpit share the three-element Melbourne-style front wing. The nose pylons seat on the fixed second element, and the two inboard sections of the third element follow AERO. The native sweep cleared both modeled tyre envelopes by 144.68 mm over 41 sampled poses. The visual 10? travel is inferred. Paired model verification preserved the existing mechanical and cockpit assemblies and confirmed that the rear flap still runs with the new exterior. Browser checks cover the Aston Martin handoff, front and rear AERO, player and AI independence, the ghost and all 12 selections. This updates the local evidence for AGP-011, AGP-012 and AGP-013. [Aston Martin geometry, art and verification](../../assets/f1-2026/aston-amr26-front-aero-study/README.md)

## Cache 55 Aston Martin AMR26 Melbourne rear aero

Aston Martin?s garage and race exterior use the three-element Melbourne rear wing. The two center trailing elements rotate together in AERO on one lateral hinge. Fixed tips seat into the retained endplates. The inboard group cleared the retained assembly across 81 sampled poses, and both bearings stayed seated. The referenced dual-face paint aligns across the slot in Corner Mode. The paired cockpit, prior front aero and wheel handling remain verified in the same package. Browser checks cover live front and rear motion, independent opponents, closed ghost and all 12 selection routes. This adds local verification for AGP-011, AGP-012 and AGP-013. [AMR26 Melbourne rear scope and evidence](../../assets/f1-2026/aston-amr26-melbourne-rear-wing-study/README.md)

## Cache 56 Aston Martin AMR26 Melbourne body finish and rain lights

The AMR26 exterior and fitted cockpit use one matched body atlas with guarded paint and UV-gutter edits. Three rear lamps illuminate in wet running using one independently owned material per race instance. The fitted housings and lenses clear the rear wing at all 81 sampled positions. Dry running, player/AI isolation, ghost appearance, material release and the previous front and rear AERO behavior pass. Both local packages and the 12 garage and cockpit choices remain verified. This adds local evidence for AGP-011, AGP-012 and AGP-013. [Aston Martin finish and verification](../../assets/f1-2026/aston-amr26-melbourne-finish-study/README.md)

## Cache 57 Aston Martin AMR26 Melbourne No. 18 nose

The paired AMR26 models use one aligned No. 18 nose atlas and a charcoal wrap at the tip. Existing geometry, optics and both AERO mechanism descriptors carry forward. Native matched cameras and guarded texture edits support the new appearance. The inherited UV resolution limits the smallest text. [The fitted nose and evidence](../../assets/f1-2026/aston-amr26-melbourne-nose-study/README.md)

## Cache 58 Aston Martin AMR26 Melbourne wheels

Stroll?s race wheel covers and Pirelli?s 2026 sidewall design run in the garage, race exterior and fitted cockpit. All four compounds render. Both steering locks, ongoing AERO, separate AI tyres, the existing rear rain light behavior and all 12 garage and driver-view choices pass. The 996 sampled wheel positions preserve inherited inboard contacts and produce zero new intersections. Model dimensions, opposite-side details and wet tread relief remain fitted approximations. These updates add local evidence for AGP-011, AGP-012 and AGP-013. [Wheel scope and browser evidence](../../assets/f1-2026/aston-amr26-melbourne-road-wheel-study/README.md)


## Cache 59 Ferrari SF-26 Melbourne rear aero

Ferrari's exterior and dedicated cockpit use one three-element rear assembly and shared wing art. Two trailing elements follow the existing AERO state as a group, with independently simulated opponents and a closed saved-lap ghost. The fixed tips and twin pylons retain their seats during the fitted 10-degree travel. Each 81-position sweep cleared the retained body and tyre envelopes. The paired package, quality-2 AERO and four-compound regression pass. Exact profiles, lamp behavior and the lower rear assembly remain open. This updates local evidence for AGP-011, AGP-012 and AGP-013. [Ferrari fit and browser checks](../../assets/f1-2026/ferrari-sf26-melbourne-rear-wing-study/README.md)


## Cache 60 Ferrari SF-26 Melbourne flank paint

Both Ferrari models use signed Melbourne sidepod art for CEVA Logistics, Shell and Puma. The colour updates preserve the separate cowl atlases and nose/wing art. UV support checks protect both front suspension sections that share the atlas. The new stage updates AGP-011, AGP-012 and AGP-013 evidence and records the previous pair as an accepted input. The Tripo input image is available locally, with the generation and later dimensional review pending. [Sidepod scope and verification](../../assets/f1-2026/ferrari-sf26-melbourne-flanks-study/README.md) [Tripo reference and recorded prompt](../../assets/f1-2026/ferrari-sf26-tripo-reference/README.md)


## Cache 61 Ferrari SF-26 Melbourne engine-cover paint

Both Ferrari models carry Leclerc's red fin, No. 16, blue HP discs and outlined UniCredit. The targeted repaint retains the complete cache 60 flank delta and shared suspension sampling bounds. The shoulder print, detailed airbox and surface geometry remain open. This adds local evidence for AGP-011, AGP-012 and AGP-013. A second logo-free Tripo input is staged for Cadillac's February launch configuration. [Ferrari cover and validation](../../assets/f1-2026/ferrari-sf26-melbourne-cover-study/README.md) [Cadillac input and prompt](../../assets/f1-2026/cadillac-mac26-tripo-reference/README.md)

## Cache 62 Cadillac MAC-26 Melbourne front aero

Cadillac's exterior and fitted cockpit use the same three-element Melbourne front wing. Both builds replace the detached 3,807-triangle wing island and preserve all retained source surfaces. AERO moves four game-fitted sections through 10 degrees, with synchronized rear actuation in the exterior. All 41 sampled positions clear the body and the conservative wet-tyre envelope. The 12-option garage and cockpit matrices and the Cadillac garage-to-cockpit and race checks pass. The 23-GLB package adds local evidence for AGP-011, AGP-012 and AGP-013. The signed-in Chrome connection for the staged Tripo inputs remains unavailable. [Cadillac wing, references and verification](../../assets/f1-2026/cadillac-mac26-melbourne-front-wing-study/README.md)

## Cache 63 Cadillac MAC-26 Melbourne nose finish

The Melbourne No. 11 stack, dark top field, pale panel and black cap carry through to the garage and dedicated driver model. The new body atlas changes only sampled nose texels and empty padding. One paint support renders the six marks on the existing upper surface. The package pins this paired update and preserves the front and rear AERO geometry and the cockpit presentation, adding evidence for AGP-011, AGP-012 and AGP-013. [Nose, references and verification](../../assets/f1-2026/cadillac-mac26-melbourne-nose-study/README.md)

## Cache 64 Cadillac MAC-26 Melbourne road wheels

Cadillac uses silver-white annular covers and 2026 Pirelli markings with its original pivots. The paired cockpit renders the exterior front wheels for dry and wet running. The 996 sampled poses preserve the inherited exterior inboard contacts and produce zero fitted-cockpit contacts. The 23-GLB package adds visual and fit evidence for AGP-011, AGP-012 and AGP-013. [Wheels, references and verification](../../assets/f1-2026/cadillac-mac26-melbourne-road-wheel-study/README.md)

## Cache 65 Audi R26 Melbourne front aero

Audi’s exterior and fitted cockpit now use the Melbourne mainplane, paired inboard moving sections and two separate actuator housings. Both models replace the same detached 4,064-triangle wing. Revolut spans the two trailing profiles on each side, and Visit Qatar appears on the outboard endplates. The 41 sampled game-fit poses cleared the conservative wet-tyre envelope by at least 83.9 mm. The 23-GLB package adds visual and fit evidence for AGP-011, AGP-012 and AGP-013. [Wing geometry, references and tests](../../assets/f1-2026/audi-r26-melbourne-front-wing-study/README.md)

## Cache 66 Audi R26 Melbourne nose paint

The Audi exterior and fitted cockpit use Hülkenberg’s No. 27 artwork on a shared Titanium Grey nose atlas. The revised sponsor order follows the March photographs from adidas through the red Audi rings on the nose cap. The image replaces only the paired nose sampling region and unoccupied gutters. The installer verifies the geometry and binary payload outside the aligned atlas region. This adds visual evidence for AGP-011, AGP-012 and AGP-013. [Nose, sources and tests](../../assets/f1-2026/audi-r26-melbourne-nose-study/README.md)

## Cache 67 Audi R26 Melbourne rear aero

The exterior uses a fixed mainplane and one pivot for the two moving aft profiles. Plain carbon endplates curve inward to the retained lower shell and carry two vertical wet-weather lights. An oval third light seats on the existing tail. The 81 sampled positions cleared the body, fixed parts and tyre envelope. The existing cockpit keeps its cache 66 geometry and binds the updated exterior, adding local evidence for AGP-011, AGP-012 and AGP-013. [Wing, lights, sources and fit](../../assets/f1-2026/audi-r26-melbourne-rear-wing-study/README.md)

## Cache 68 Audi R26 Melbourne road wheels

The wheels use graphite rims with ten curved front spokes and eight straighter rear spokes, along with the 2026 Pirelli markings and wet tread. The fitted cockpit draws the same front wheels in dry and wet conditions. The 996 sampled positions preserve the inherited inboard axle and floor contacts. The new package adds visual and fit evidence for AGP-011, AGP-012 and AGP-013. [Wheels, reference views and fit](../../assets/f1-2026/audi-r26-melbourne-road-wheel-study/README.md)

## Cache 69 Audi R26 Melbourne flank artwork

Both Audi models share the same body atlas with the three flank marks and Lava Red tint. The exact retained model payload preserves the wing and wheel assemblies, the fitted cockpit and the previous paint supports. The installer verifies the cache 68 predecessors and rejects half-pairs or an old cockpit-to-exterior binding. This adds local visual and package evidence for AGP-011, AGP-012 and AGP-013. [Artwork, references and verification](../../assets/f1-2026/audi-r26-melbourne-flank-study/README.md)

## Cache 70 Audi R26 Melbourne cockpit trim

The fitted Audi uses the Melbourne inner Revolut fascia and crown artwork, formed mirror stays and cases, a graphite wheel brow and charcoal gloves. The driver camera, mirror glass, active front wing and earlier nose and flank artwork keep their source data. The exact-profile comparison checks both independent mirrors and confirms zero additional obstruction at the sampled rays. This adds cockpit and package evidence for AGP-011, AGP-012 and AGP-013. [Cockpit trim, references and verification](../../assets/f1-2026/audi-r26-melbourne-cockpit-finish-study/README.md)

## Cache 71 Audi R26 exterior halo and coaming lettering

The Audi exterior adds a single reviewed paint support for the seven Melbourne outer halo and mirror marks. The fitted cockpit adds the two World of Hyatt coaming marks while retaining the complete cache 70 binary payload. The source guard preserves the earlier artwork, protected forward body and original mesh surfaces. Both installed files are bound to their exact predecessors and the same saved driver profile. This adds visual and package evidence for AGP-011, AGP-012 and AGP-013. [Matched views and evidence](../../assets/f1-2026/audi-r26-melbourne-outer-halo-study/README.md)

## Cache 72 Cadillac MAC-26 Melbourne flank artwork

The paired Cadillac models share a corrected body atlas. The exterior carries the two Cadillac scripts and Claro marks, both Core Scientific marks, and the left crest and TWG. The fitted cockpit carries the portion of that artwork supported by the original forward body. The build binds both exact predecessor hashes and retains the existing aero, road-wheel and driver geometry and profile. This adds local package and visual evidence for AGP-011, AGP-012 and AGP-013. [References and verification](../../assets/f1-2026/cadillac-mac26-melbourne-flank-study/README.md)

## Cache 73 Cadillac MAC-26 Melbourne right-side paint

The existing right TWG paint support gains the Melbourne silver sweep, the separate shoulder ribbon, diagonal TWG and stepped check graphics. The package retains the exact base body atlas, other paint supports, aero and wheel nodes, and fitted cockpit. This adds local visual and package evidence for AGP-011, AGP-012 and AGP-013. [References and verification](../../assets/f1-2026/cadillac-mac26-melbourne-right-side-study/README.md)

## Cache 74 Cadillac MAC-26 Melbourne fitted cockpit

The fitted remodel uses the raised pale halo, tapering center fairing, contrasting mirror cases and paired stays photographed at Melbourne. The two Telcel marks, TWG shoulders and monochrome Jim Beam and IFS follow the documented placement. The package keeps the exact exterior, driver profile, wheel, deck and shoulder geometry and mirror glass. The staged browser checked live mirror content and zero new driver-eye obstructions. Nine sampled steering angles cleared the wheel and driver mesh against the updated cabin hardware. This adds local fitting and visual evidence for AGP-011, AGP-012 and AGP-013. [References and verification](../../assets/f1-2026/cadillac-mac26-melbourne-cockpit-finish-study/README.md)

## Cache 75 Cadillac MAC-26 Bahrain wheel face

The fitted Cadillac wheel uses the photographed recessed selector panel, a 14-position PU scale, satin carbon, a thin display surround, and 16 RPM-driven lenses. The upper control markings map onto the existing grip geometry. Existing hands, steering transforms, display and mirror optics, and exterior keep their installed fit. The 361-pose native check passed the new hardware and display ray tests. This adds local fitting and visual evidence for AGP-011, AGP-012 and AGP-013. [Wheel source and verification](../../assets/f1-2026/cadillac-mac26-bahrain-wheel-finish-study/README.md)

## Cache 76 Williams FW48 Melbourne front wing

The paired exterior and fitted cockpit use the Melbourne three-profile wing, raised diveplanes and arched footplates. The build preserves both source binary prefixes and the retained triangles, closes three cut seams, and checks the exterior-to-cockpit binding. The quality-2 runtime verified synchronized driver and exterior AERO, closure under braking, independent AI AERO and a closed ghost. The 41-angle clearance check uses sampled game poses. The engineering dimensions and real flap linkage remain unverified. This adds model, runtime and fit evidence for AGP-011, AGP-012 and AGP-013. [References and verification](../../assets/f1-2026/williams-fw48-melbourne-front-wing-study/README.md)

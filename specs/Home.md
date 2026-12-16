---
type: index
status: draft
created: 2026-11-17
updated: 2026-11-18
reviewed_source_baseline: not_established
---
# Oscar checkout specifications

This is the local specification workspace for physical `D:/OrcaWorkspaces/apex-gp/oscar`; the historical C: address is a directory junction to D:. Project assets/evidence, QA browser profiles and task TEMP/TMP live on D:. Canonical requirement IDs and workflow remain in [D:/Projects/apex-gp/specs/Home.md](D:/Projects/apex-gp/specs/Home.md). That checkout belongs to a separate active track/scenery thread. Its source baseline and curated requirements were read as reference and were not edited or accepted by this reconciliation.

Cache 18 installs the Aston rear-wing geometry and Williams flank livery. The local package keeps the 11 actual team choices and the Apex entry. Team-specific cabin fit remains in progress. [Current installation](../assets/f1-2026/cache18-installation/README.md).

The cache 76 package contains all 11 team-specific driver views and the animated garage with 12 choices, including Apex. Williams uses the Melbourne front wing on its exterior and cockpit models. Audi uses its Melbourne No. 27 nose, flank and halo artwork, front and rear aero, wet-weather lights, road wheels and revised cockpit trim. Cadillac uses its Melbourne body and cabin refinements with a Bahrain-reference steering wheel face. [Current package and verification](../assets/f1-2026/QUALIFICATION.md)

Cache 17 added Alpine's launch sidepod art to the local package. The actual podium and exterior player use its exact versioned model. The separately tested Aston wing, Mercedes cowl and McLaren driver fit studies remain under development. [Alpine installation](../assets/f1-2026/alpine-sidepod-livery-study/README.md).

Cache 16 added Aston Martin's Bahrain sidepod livery to the 11-team package. The package contains 13 GLBs and 86,243,384 bytes. All 12 podium and cockpit choices passed. Mercedes cockpit sightline, McLaren wheel and Ferrari cuffs remain separate fitting studies. [Aston checkpoint](../assets/f1-2026/aston-sidepod-installation/README.md).

Cache 15 packaged 11 team exteriors and Ferrari?s dedicated cockpit parts, totaling 82,554,756 bytes. The new Cadillac February launch nose uses model 4e62 with manifest a914, catalog 2812 and engine 52a5. The package recovers both the original and preceding Cadillac sources. The new number participates in player and AI shadows and all three Cadillac paint supports stay hidden on ghosts. Ferrari?s body and hand studies and McLaren?s dedicated cockpit remain under development. [Cadillac checkpoint](../assets/f1-2026/cadillac-nose-installation/README.md).

- [F1 garage and accuracy refinements](Changes/F1%20garage%20and%20accuracy%20refinements.md): focused installed-behavior record, evidence and limits, plus explicitly uninstalled art studies.
- [Generated local code inventory](Codebase%20snapshot.md).
- [Generated local review queue](Review%20queue.md).
- [Canonical workflow](D:/Projects/apex-gp/specs/AGENTS.md) and [Presentation and audio requirements](<D:/Projects/apex-gp/specs/Requirements/Presentation and audio.md>).

The local inventory refresh after the cache 15 work observed 3,085 eligible text files and 3,085 pending. Its check reported the inventory current without a reviewed baseline. Later pilot changes can make that inventory stale.

Use the existing canonical tool with an explicit local root; do not invoke it against its default D checkout:

```powershell
node D:/Projects/apex-gp/tools/spec-sync.mjs --root D:/OrcaWorkspaces/apex-gp/oscar
node D:/Projects/apex-gp/tools/spec-sync.mjs --root D:/OrcaWorkspaces/apex-gp/oscar --check
```

Only the tool writes `Codebase snapshot.md`, `Review queue.md` and `.spec-state.json`. No `--accept` was run. Completing curated review and deliberately accepting an appropriate local source baseline remain future work; a clean source queue would still not certify model realism, native/browser art acceptance or hardware performance.

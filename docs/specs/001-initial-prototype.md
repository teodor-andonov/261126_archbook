# 001 — Initial integrated prototype

An agreed development increment with stages and verifiable acceptance. This is a retrospective migration of the original brief, not a newly authorised implementation plan.

Status: Superseded

## Objective

Build a local-first browser-only PWA demonstrating a complete computational design-to-presentation workflow within independent project folders. Validate the general architecture through a synthetic study and ultimately a representative Arena façade workflow, preserving breadth while limiting depth.

## Scope

- Project discovery, stable identities, commands/context, modular tools, dockable workspace.
- Rhino input, SMLib and Replicad models, dependencies, common records, selection, parameters, assignments, precise conversion and CAD outputs.
- Saved views, analytical graphics/annotations, linked page composition and image/PDF outputs.
- Agent access to project sources, computation, inspection and rendering; distribution and practical verification.
- Original non-goals: direct CAD authoring, Python/build123d execution, visual computational graph, universal conversion/topology naming, persistent result cache/revision system, precise drafting/sections, comprehensive multi-page documents, AI/MCP, coordination platform, cloud/multiuser backend and plugin marketplace.

The [original brief](../archive/261126_prototype-01-brief.md) preserves the full requirements, examples, risk register and original unchecked acceptance checklist. The [original definition](../archive/261126_application-definition.md) preserves the workshop context.

## Definition

- The original five increments were foundations, integrated modelling, views/pages, independent execution, and real workflow/release.
- SMLib primary and Replicad secondary; Rhino .3dm reference; precise exchange required; no display mesh substitute. Three.js visualisation, readable model/view/page sources, browser workers and explicit outputs.
- Current intended architecture is in [ARCHITECTURE](../ARCHITECTURE.md). Do not treat the original independent runtime, separate dependency rebuild or original panel labels as current requirements.
- Later approved changes: single-instance panels and updated editor names; autosave; Rebuild includes dependencies and Build All; file request host replaces standalone runtime; unique PWA installation identity.
- Verification originally included unit/contract, native geometry fidelity and browser integration tests, clean agent workflow, visual inspection, deployment and real Arena inputs.

## Stage 01 — Foundations

Status: Complete
Depends on: None

### Work

Independent project discovery, descriptors/IDs, file adapter, command/context infrastructure and dockable workspace.

### References

- [Original brief](../archive/261126_prototype-01-brief.md)
- `src/core/commands.js`, `src/tools/project/`, `src/app/docking/`

### Acceptance

- [x] Project discovery, nested model relocation and ambiguous/missing references covered by automated tests.
- [x] Synthetic folder creation, shared context, ten panels and core workspace interaction exercised in recorded Chromium verification.

### Result

Core functionality established; full tool/data-type registration and original generic popup-per-panel acceptance are not established. Those aspects are carried into the evaluation rather than treated as verified.

## Stage 02 — Integrated modelling

Status: Blocked
Depends on: Stage 01

### Work

Both model engines and Rhino reference ingestion, common records and precise downstream computation, selection/assignments, dependencies and CAD export.

### References

- [Original brief](../archive/261126_prototype-01-brief.md)
- `src/tools/model/`, `tests/cad-exchange.test.js`, `tests/model-runtime.test.js`

### Acceptance

- [x] Both engines and synthetic dependent model workflow exercised; runtime tests cover reuse, cancellation and dependency order/failures.
- [x] Representative trimmed reference companion survives STEP and supported Rhino BRep export with valid topology/metadata.
- [ ] Direct precise source 3DM to SMLib conversion verified.
- [ ] General conversion/capability matrix and representative real input fidelity established.

### Result

Synthetic workflow works with declared STEP companions; direct precise 3DM conversion absent. 3DM exporter limited to reviewed planar and nonperiodic NURBS cases; unsupported geometry produces diagnostics. USD-BRep deferred. Assignment persistence supported; broader reconciliation, selection and reference handling remain prototype-depth.

## Stage 03 — Views and pages

Status: Blocked
Depends on: Stage 02

### Work

Saved live model views, graphics/analysis/annotations, editable linked pages and presentation export.

### References

- `src/app/scene.js`, `src/app/view-panel.js`, `src/app/page-panel.js`, `src/app/presentation.js`
- [Original local verification](../archive/261126_implementation-verification.md)

### Acceptance

- [x] Saved camera/annotation edits, page edits and CAD/presentation output exercised in recorded browser tests.
- [x] Editable linked views and pages in synthetic fixture; actual exported sheet visually inspected.
- [ ] Full original annotation/graphics breadth and alignment capabilities demonstrated.
- [ ] Agent authors a new view and page from scratch and reopens them in the PWA as originally specified.

### Result

Integrated synthetic design-to-sheet capability. Basic labels, points, lines/arrows and Inspector properties; page grid snapping. Drag handles, leaders, curves and alignment guides not delivered. Current evidence does not establish full original view/page acceptance. Stage work proceeded with the limited conversion route despite incomplete Stage 02 acceptance.

## Stage 04 — Agent execution and file workflow

Status: Complete
Depends on: Stage 03

### Work

Original independent runtime proof followed by replacement with the open-PWA file request mechanism.

### References

- [Original local verification](../archive/261126_implementation-verification.md)
- [Current request verification](../archive/261130_file-agent-workflow.md)
- [D011 — File requests replace independent runtime](../DECISIONS.md#d011--file-requests-replace-independent-runtime)

### Acceptance

- [x] Original standalone build/query/render batch verified historically outside checkout; subsequently retired.
- [x] Replacement project skill, source reload, native-folder request processing, ordered batch, stale export failure, deduplication and reopen/offline behaviour verified as recorded on 30 November.
- [x] Agent requests produce structured results and CAD/presentation outputs through the shared browser runtime.

### Result

The old standalone runtime was deliberately removed; current accepted operation is file editing and queued commands with the project open in Archbook. Source changes can occur when closed; pending requests run on reopen. Full newly authored view/page round trip remains unverified (Stage 03).

## Stage 05 — Real workflow and release

Status: Blocked
Depends on: Stage 04

### Work

Representative real Arena inputs, integration/performance evaluation and deployment.

### References

- [Original brief](../archive/261126_prototype-01-brief.md)
- [Dependency reference](../archive/261130_dependencies.md)

### Acceptance

- [x] Static PWA deployed and offline startup verified in recorded browser checks.
- [x] Latest pre-migration Pages workflow [passed](https://github.com/teodor-andonov/261126_archbook/actions/runs/46416786100) at commit 2f88bf22 (30 November 2026).
- [ ] Representative authorised Arena geometry and full design-to-presentation workflow evaluated.
- [ ] Full installed-app launch and all original panel acceptance interactions independently verified.

### Result

Public synthetic Canopy Study demonstrates integrated operation. Real Arena adoption not established; no confidential inputs supplied or used in this review.

## Evaluation

Prototype 01 is a concluded experimental cycle, not a fully accepted release against its original brief. Its remaining criteria are historical evidence and potential input to a future spec, not an active backlog. Status Superseded is used because the standard reserves Completed for fully verified agreed acceptance; no replacement development increment is active yet.

### Verified evidence (recorded, not newly executed in this documentation migration)

- Original Windows local review: Archbook 0.1.0, Node 26.13.1, Vite 8.3.8, Chromium 158.0.8127.88; 12 Node tests ~3.3 s, build ~7 s, browser workflow ~16 s and original independent runtime batch ~6.8 s.
- 30 November file-agent update: 15 Node tests passed; production build contained app, demo and notices. Chrome 158.0.8127.89 on Windows: Chromium suite 27.7 s, native-folder check 34.4 s. Offline batch 10.5 s produced STEP/sidecars, 3DM, view PNG, page PNG and PDF.
- Native-folder check verified external source reload, skill upgrade preserving customised guidance, unbuilt export rejection, no replay across two tabs and request completion on reopening. Workspace capture and exported sheet visually inspected in the recorded run.
- Current source tree and successful latest Pages run confirm the PWA request architecture and removal of CLI/runtime packaging. These records do not imply new browser execution by this documentation review.

### Lessons and limitations

- A broad integrated workflow is viable. Source/runtime/output separation, model identities and common records remain useful.
- Exact geometry exchange remains a critical adoption risk; synthetic STEP companion success is not general 3DM input or output coverage.
- Common execution and file requests simplify agent distribution but require a trusted open project workspace; build state is workspace-local.
- Intended modularity is only partly reflected in source organisation; central orchestration/panel wiring remain substantial. No refactoring is authorised by this review.
- Original separate Rebuild with Dependencies, independent runtime and panel naming were superseded by subsequent agreed changes.
- The original per-panel popup requirement was revised; the [archived feedback](../archive/261130_user-prompts.md) also requested popup-to-dock opening, which the current implementation does not provide. Leave the precise future interaction unresolved.
- Outstanding acceptance: real Arena workflow, direct precise Rhino input, broader CAD exchange, complete graphics/layout depth, new agent-authored view/page round trip, installed-app launch/full original docking acceptance and performance on real models.

The next increment must be explicitly defined and agreed with dev-spec; none is activated by this migration.

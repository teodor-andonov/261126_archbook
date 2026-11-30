# Archbook 01 implementation and verification

> Archived source document. Retained as historical evidence; see [current architecture](../ARCHITECTURE.md) and [Prototype 01 evaluation](../specs/001-initial-prototype.md) for reconciliation. Operational and dependency references are retained as of their recorded revision.

This is a record of the original local prototype. See the [README](../../README.md) for current commands and deployment.

The review target is the locally packaged browser application and its independent runtime, exercised by a small synthetic canopy study. The workshop [Application Definition](261126_application-definition.md) and [prototype brief](261126_prototype-01-brief.md) remain historical source documents. The agreed prototype uses exact STEP with a JSON sidecar and browser-generated 3DM with attributes. Real Arena work, USD-BRep and hosted publication are later cycles.

## Implementation

1. Use the previously initialized project discovery module through browser and Node filesystem adapters. Create and refresh projects, address resources by stable IDs, and route operations through commands and one workspace context.
2. Adapt Modular Studio's split/stack tree and gap targeting to ten Archbook panels, with docked Open and centred Popup commands for each.
3. Evaluate trusted multi-module model packages in workers. Keep native shapes in their worker, transfer presentation data, track source and input builds, and route STEP and 3DM exports through a retained current result.
4. Share the 3DM writer. Both engines feed exact STEP plus the common object record to a browser-side OpenCascade to rhino3dm bridge. Read the 3DM reference through rhino3dm and use its declared precise STEP companion as mechanical input. Preserve the curved face and opening.
5. Render saved views and linked pages with shared browser code, including headless rendering in the independent runtime. Package the static app, fixture, review guide and independent versioned runtime locally.

## Checkpoints

- Node discovery tests cover relocation, duplicate IDs and missing descriptors.
- The synthetic geometry exercise checks both engine exports and real 3DM topology and metadata. The shared converter supports the reviewed geometry cases and surfaces unsupported shapes rather than substituting meshes.
- The browser integration exercise uses Chromium filesystem handles on a disposable origin-private project so it can automate the workflow. The native OS picker requires a hand-operated acceptance check. The UI integration run builds both engines, exports both CAD formats and a linked sheet, verifies 3DM trim loops and checks offline app startup.
- The independent runtime check extracts the release outside the development checkout and executes a fresh build/query/render batch.

See the [review guide](261130_review-guide.md) for operations and supported scope.

## Review status against the brief

The local build exercises the complete synthetic design-to-sheet workflow. The following brief items still have implementation or acceptance work.

| Area | Review status |
|---|---|
| Rhino input and exchange | The browser reads and previews supported 3DM objects. Exact downstream modelling uses a declared STEP companion. Importing a new Rhino model currently requires placing its files and writing its descriptor. Direct conversion from the source 3DM into SMLib is still absent. Browser 3DM export is verified for the synthetic planar and nonperiodic NURBS cases. |
| Editors and Inspector | Text Editor opens one syntax-highlighted file and validates JSON during autosave. JavaScript diagnostics surface during rebuild. Inspector edits model assignments, view and annotation properties, and page and element properties. Authored edits autosave with retry and reload for failed writes or disk conflicts. |
| View and page authoring | View Editor saves camera motion and supports canvas placement and selection of labels, points, lines and arrows. Inspector edits annotation coordinates, colour and text. Filters, analysis and highlights use JSON fields. Annotation drag handles, leaders and curves are deferred. Page movement and resizing snap to a grid. Alignment guides and alignment to other elements are deferred. |
| Agent and browser acceptance | Verified independent setup, build, query and rendering with the bundled fixture. Authoring a new view and page from agent-edited project files and reopening them in the PWA still needs an end-to-end acceptance run. The native OS picker, installed-app launch and all ten panels' docking interactions still need hands-on verification. |
| Agreed deferrals | Arena project development, USD-BRep and hosted deployment belong to later cycles. |

## Workspace update verification

- Windows local release verification used Archbook 0.1.0, Node 26.13.1, Vite 8.3.8 and Chromium 158.0.8127.88. The 12 Node tests took about 3.3 seconds and the production build took about 7 seconds.
- The Chromium workflow on a 1440 × 900 desktop viewport took about 16 seconds. It covered both Commands surfaces, group actions, drag and keyboard reordering, theme and layout persistence, source conflicts and JSON validation, camera and annotation edits, page edits, CAD and presentation exports, and offline startup. Reviewed captures are in `output/playwright/`.
- The packaged runtime was extracted outside the checkout. A batch rebuilt the clearance model with its upstream inputs, inspected Canopy, ran Build All and exported the overview PNG and sheet PDF in about 6.8 seconds. Runtime tests also covered cancellation, missing inputs, cycles and batch failure.
- The Chromium workflow used origin-private filesystem handles in place of the desktop folder picker. Native picker and installed-app launch remain manual checks.

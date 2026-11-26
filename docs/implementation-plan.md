# Archbook 01 implementation and verification

This is a record of the original local prototype. See the [README](../README.md) for current commands and deployment.

The review target is the locally packaged browser application and its independent runtime, exercised by a small synthetic canopy study. The workshop [Application Definition](archbook-application-definition.md) and [prototype brief](archbook-01-prototype-brief.md) remain historical source documents. The agreed prototype uses exact STEP with a JSON sidecar and browser-generated 3DM with attributes. Real Arena work, USD-BRep and hosted publication are later cycles.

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

See the [review guide](review-guide.md) for operations and supported scope.

## Review status against the brief

The local build exercises the complete synthetic design-to-sheet workflow. The following brief items still have implementation or acceptance work.

| Area | Review status |
|---|---|
| Rhino input and exchange | The browser reads and previews supported 3DM objects. Exact downstream modelling uses a declared STEP companion. Importing a new Rhino model currently requires placing its files and writing its descriptor. Direct conversion from the source 3DM into SMLib is still absent. Browser 3DM export is verified for the synthetic planar and nonperiodic NURBS cases. |
| Editor and Inspector | The Editor opens and saves multiple syntax-highlighted files. JSON is checked on save and JavaScript errors surface during rebuild. Inline diagnostics are absent. Inspector supports model objects and assignments, page and page-element editing, and basic file/folder inspection. Editing view resources and view annotations in Inspector is still missing. |
| View and page authoring | Saved cameras, analytical colours, labels, primitives and linked page exports work. Filters, highlights and detailed annotation editing still rely on JSON fields. On-canvas placement/editing and leader/curve authoring are incomplete. Page movement and resizing snap to a grid. Alignment guides and alignment to other elements are absent. |
| Agent and browser acceptance | Verified independent setup, build, query and rendering with the bundled fixture. Authoring a new view and page from agent-edited project files and reopening them in the PWA still needs an end-to-end acceptance run. The native OS picker, installed-app launch and all ten panels' docking interactions still need hands-on verification. |
| Agreed deferrals | Arena project development, USD-BRep and hosted deployment belong to later cycles. |

# Archbook 01 implementation plan

The first release should demonstrate a designer and an agent editing the same architectural project, rebuilding a computational model, and producing a linked presentation sheet. The [application definition](archbook-application-definition.md) specifies what should endure across releases. The [prototype brief](archbook-01-prototype-brief.md) specifies the initial Chromium, engine and output requirements.

## What to carry forward

- Keep the application and architectural projects independently usable. Discover resources from the real filesystem. Resolve model, view and page references by stable IDs. Resolve source imports by declared file paths. Move a package without reassigning its ID and duplicate it with a fresh ID.
- Treat code, input geometry, parameters, assignments, views and pages as authored source. Native geometry, previews and selection are runtime state. Write deliverables only through explicit exports.
- Give each workspace one context and invoke the same commands from panels, shortcuts and independent code where applicable. Keep state ownership with the responsible tool. Use Arena's small adapter, typed records and revision checks as references. Use Archbook's filesystem discovery and unified Rebuild contract. [Arena adapter](https://github.com/teodor-andonov/261008-1029_arena-app-python/blob/main/docs/notes/261111-1301_model-interface.md)
- Keep the saved View independent of the Viewer camera and temporary overrides. Render pages from live View references. Use the same rendering code in the PWA and automated Chromium so agents can inspect the result they actually produced.

## Implementation sequence

| Increment | Deliverable and acceptance |
|---|---|
| 01 · Foundations | Complete project create/open/refresh on Node and Chromium using a small shared filesystem contract. Discover nested models, saved views and pages, and surface duplicate or broken references. Create the project guidance and skill skeleton. Add command registration, workspace context and the panel host. Exercise docked opening, tab groups, resizing, maximisation and temporary popup behaviour, including the Commands panel. |
| 02 · Modelling | Open a synthetic Rhino reference and build a dependent SMLib study plus a Replicad model. Show models together, inspect geometry and nongeometric records, navigate provenance, save an assignment and rebuild it by stable object ID. Verify dependency order, cancellation, stale results, preview-only reuse and explicit per-engine exports. |
| 03 · Views and pages | Save and reopen a multi-model view with a typed colour rule, legend, object labels and diagram lines. Compose a fixed-size page with two linked views and text or graphics. Export PNG/PDF and inspect actual images against the saved definitions. |
| 04 · Agent runtime | Bootstrap a versioned runtime from a clean project with no development checkout. Build and query in one process, then author and export a saved view and a page in controlled Chromium. Refresh in the PWA and confirm equivalent sources and results. |
| 05 · Arena and release | Validate a bounded, authorised Arena façade subset through subdivision, manual classification, geometry checks and sheet export. Verify Chromium installation and offline application startup. Record versions, visual evidence, separate computation/tessellation/render timings and known limits. |

## Prove these during the foundations increment

1. **Trimmed Rhino to SMLib geometry.** Use a synthetic rational surface with an outer trim and an inner loop, plus a representative curve. Verify access to surfaces, trim curves and orientation in the actual pinned Rhino reader, then test native SMLib construction and a downstream operation such as intersection or subdivision. Compare boundaries, loop topology, orientation, units and measured deviation to the source. Record the tolerance and unsupported cases. Check licensing files and redistribution terms for the actual WASM/runtime artifacts before selecting a distributable bundle. [McNeel JavaScript API](https://mcneel.github.io/rhino3dm/javascript/api/index.html)
2. **Project code execution and distribution.** From a real Chromium folder grant, run a trusted two-module fixture with a relative import and an engine dependency in a worker. Run the same source via the independent runtime. Prove error attribution, cancellation and reload after edits. Test a versioned bundle in a clean directory. Browser folder grants and approval to execute project code are distinct. [File System Access specification](https://wicg.github.io/file-system-access/)
3. **Render reproducibility.** Render one saved view and one page in a controlled Chromium session using a test adapter. Compare output dimensions, camera framing, annotation anchors and font loading between interactive capture and headless export. Use this test when choosing the rendering boundary.

If precise trim conversion fails, capture the blocking API or geometry case and revisit the reader, converter or distribution deliverable before committing to the Arena workflow. If authorised Arena inputs are unavailable, report synthetic integration and leave the real-project acceptance gate open.

## First implementation slice

The repo starts with a dependency-free Node discovery command, a synthetic descriptor-only project and focused tests. Schema version 1 here covers descriptor identity and named model inputs. Engine loading, geometry, project creation and view/page schemas are outside this slice.

Next, exercise the same project discovery in the desktop Chromium folder picker with a real folder grant. Add project creation and reopen tests, including a dirty draft changed externally. Then route project operations through commands and register the Project Explorer and Commands panels as the first docking test. Test keyboard focus in both dock and popup before adding the other panel surfaces.

For build state, track source/input changes independently of preview settings. Accept a worker result only if it still matches the current build request and its source/input revisions. Retained results may stay visible when stale; require current results for export. Keep assignments model-owned and make missing or ambiguous IDs visible after regeneration.

JavaScript and plain web modules are the starting point. Vite, Three.js, rhino3dm, SMLib and Replicad enter as their first working slices need them. Choose exact dependency versions, units/tolerances for the geometry fixtures, and the runtime packaging mechanism from the feasibility results.

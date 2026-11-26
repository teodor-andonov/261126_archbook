# Archbook 01 implementation and verification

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

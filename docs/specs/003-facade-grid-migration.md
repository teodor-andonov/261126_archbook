# 003 — Facade grid migration

Status: Draft

## Objective

Migrate the first operation of an existing Grasshopper facade workflow into Archbook. Rebuild the facade grid from authored Rhino inputs in the local browser application, and make its cells and shared edges available for inspection and future detail modules.

## Scope

- Use Developer mode with a private project folder under `demos/`. Open it through the normal folder workflow. Keep its inputs, code, working notes, request files and outputs out of Git and the production release. Public regression fixtures are synthetic or use the existing public canopy demo.
- Reimplement `grid-facade.py` as a JavaScript computational module using SMLib WASM. Group the bases and guides by facade area, order division lines by authored sequence, order radial guides along the reference grid circle, and construct finite cutters before subdivision.
- Compute precise trimmed cell faces and shared boundary curves. Derive topology from the precise results and use tessellation for display.
- Detail modules, manual cell and edge assignments, graph interaction, and new publishing workflows are outside this cycle. Legacy metadata and addressing requirements remain an open decision below.

## Definition

- [Computational design](../ARCHITECTURE.md#computational-design) defines Model and Module boundaries. The static input Model and the facade grid Model have their own IDs. The latter declares the former as a named input. Within the facade grid Model, use relative JavaScript imports. The Model owns its authored parameter values. Module sections are an application affordance, with adoption in this increment subject to a demonstrated need.
- [Model contracts and execution](../ARCHITECTURE.md#model-contracts-and-execution) governs saved source, dependency-aware Rebuild, diagnostics and accepted results. Exercise the same operation through Parametric Models and file requests. Use a saved source edit to verify invalidation and recovery.
- [Geometry and interoperability](../ARCHITECTURE.md#geometry-and-interoperability), [D008](../DECISIONS.md#d008--native-geometry-is-not-display-geometry) and the [CAD modelling notes](../261130_cad-modelling.md) govern exact geometry and preview. The source is millimetres and Z-up for this migration. Treat the source file's 0.1 mm as the initial modelling tolerance for verification. Preview quality is independent.

### Agreed input contract

- Use Rhino layers for object types and input roles. Read authored properties from Rhino object User Text, including `facade-area` on bases and both guide families and `sequence` on division lines. Group by `facade-area` and order division lines by numeric sequence within each area. Guide User Text also carries `priority`. The legacy grid applies all effective cuts regardless of priority.
- Use one shared `grid-circle` for both areas. Treat the ordering convention below as a pending decision.
- Extrude radial guides in both directions along world Z and division lines in both directions along world Y. Start Stage 01 with the legacy long reach as a comparison. Try shorter finite extents from the guide and its area's base bounds along the extrusion axis, with clearance beyond the base. Use the shorter extents if they preserve the cut loci and resulting regions within the agreed tolerance. Leave the guide's authored extent in the other directions intact.

### Current evidence

- The initial export omitted User Text. The updated Rhino file includes `facade-area` on both bases and every guide and distinct numeric division sequences within each area. Archbook's existing Rhino reader already exposes object User Text and layer names in records. Exact geometry enters the model through a separate path.
- The file contains single-face B-reps, a closed grid circle, straight radial guides represented as lines and NURBS curves, and division guides represented as lines and polylines. The projected radial guides lie on rays through the circle centre, with both endpoints inside the circle. Each area has distinct azimuths. The guide segments themselves cannot be intersected with the circle to obtain their order.
- The Python component receives pre-grouped, pre-ordered, already-extruded cutters through Grasshopper tree inputs. It intersects finite cutters with the trimmed base, traces regions, and falls back to native splitting. It publishes cells and unique edges with positional U/V labels, directional adjacency, provenance-derived properties and corner or endpoint normals. Normal cells are quad meshes, edges are endpoint lines, and irregular cells can be closed curves.
- Archbook currently reads Rhino data for preview and uses GUID-keyed STEP companions for exact downstream shapes. The model loader supports relative modules and a flat parameter-control list. The worker strips preview parts from upstream records when passing inputs to a dependent Model.
- Synthetic runs using pinned SMLib WASM 0.6.2 split a planar sheet and the public curved, trimmed canopy fixture with extruded guides and preserved area. SMLib can round-trip a standalone exact edge through curve-aware STEP APIs. Archbook's current SMLib adapter tessellates shapes as surfaces, imports body STEP, and names combined export shapes as bodies. Standalone edge integration still needs verification at the application boundary. The existing Rhino result exporter handles B-reps.

### Decisions before activation

1. Confirm radial ordering. Proposed: project each guide onto the circle plane, extend its outward ray to the circle for ordering, and use the circle's authored seam and direction for both areas. Reject ambiguous rays or tied positions with source diagnostics. Extending the ray for ordering leaves the cutter's lateral extent unchanged.
2. Agree the first-cycle output contract. Proposed: exact trimmed faces and shared edge curves, stable model-local IDs for repeat builds of the same topology, area, source provenance, source priority where available, and bidirectional cell–edge references. Defer legacy U/V labels, directional side names, normals and development subsets unless required for this cycle.
3. Select a reference for one representative area. Proposed: compare cut locations, coverage, adjacency and counts with a saved Grasshopper grid. If a snapshot is unavailable, agree which authored guide locations and cells to spot-check.
4. Set the expected treatment of irregular faces and incomplete cuts after the comparison is chosen. The legacy script uses connected partial cuts, ignores dangling ends and warns about irregular cells.
5. After the geometry route is verified, decide whether this cycle also needs named mixed STEP export. Native edge preview and precise downstream exchange are the proposed boundary for the first cycle. Standalone curve export to Rhino requires separate work.

## Stage 01 — Verify the exact input and cut route

Status: Pending

Depends on: None

### Work

- Confirm a repeatable route for bringing in one representative trimmed base and the required guide forms. Start with the existing GUID-keyed STEP companion for the base. Test a narrow exact guide path for the line, straight NURBS, polyline and circle forms. Verify project units, orientation, trims and source identity before comparing results.
- Create finite cutters from representative guides using the agreed axes. Compare the proposed bounds-derived reach with the legacy long reach on representative inputs from both guide families. Intersect and split in SMLib. Report the curve, trim and topology cases that succeed and any errors that prevent the full project run.
- Verify that a cell face and one standalone exact edge can survive the evaluator's preview and dependency boundaries. Scope any shared adapter work to the confirmed geometry needs. Record which cases require application changes and which can stay in project code.

### References

- [Rhino input adapter](../../src/tools/model/rhino-source.js), [model runtime](../../src/tools/model/runtime.js), [engine adapters](../../src/tools/model/engines.js), [evaluator](../../src/tools/model/execute.js) and [CAD exchange test](../../tests/cad-exchange.test.js).

### Acceptance

- [ ] A representative base and guides retain their precise geometry and source IDs through import, or a reproducible compatibility blocker is captured for a spec decision before implementation continues.
- [ ] For each guide family, the chosen cutter reach agrees with the legacy long-reach result on cut locations and subdivision within the agreed tolerance. Record the lengths and comparison evidence.
- [ ] A curved trimmed fixture cut across an opening preserves coverage, trims and orientation within agreed tolerances. The check compares area and boundaries, and exercises more than one intersection segment.
- [ ] A representative standalone edge produces a visible line preview and retains precise curve geometry when consumed by a dependent Model, or the required adapter work is identified with a failing reproduction.

### Result

Pending. Record private fixture evidence inside the ignored project folder.

## Stage 02 — Rebuild and validate the facade grid

Status: Pending

Depends on: Stage 01

### Work

- Implement agreed source grouping, ordering and finite cutter construction in the project. Subdivide with the verified SMLib route. Build trimmed cell faces and one record for each shared or perimeter edge. Apply the agreed identity, metadata and adjacency contract.
- Exercise Rebuild in a locally opened private project, then invoke the corresponding file request and inspect the published records. Compare one agreed area against the Grasshopper baseline, allowing for the switch from quad meshes to trimmed exact faces. Record compute and tessellation times separately.
- Commit verified, generally applicable application changes and synthetic fixture coverage locally. Verify the production demo allowlist, distribution inventory and service-worker precache.

### References

- [Module loader](../../src/tools/model/load-source.js), [Parametric Models panel](../../src/app/panels.js), [file request operations](../../src/app/project-operations.js) and [production demo build](../../vite.config.js).

### Acceptance

- [ ] One rectangular synthetic base with one cut in each direction publishes four cells and twelve edge segments. Eight perimeter segments have one incident cell and four interior segments have two. References agree in both directions and shuffling input traversal preserves IDs and relationships.
- [ ] Invalid or ambiguous input produces an actionable area or source ID diagnostic. A corrected saved input rebuilds successfully. Failed or cancelled work preserves the last accepted runtime result according to the existing build contract.
- [ ] The private project rebuilds through Parametric Models and the file request path. A representative area matches the agreed topology, coverage and cut placement. Local browser captures show cell and edge inspection. Captures and per-area results stay with the project.
- [ ] Repository tests pass. Git history for the increment, the produced distribution and its service-worker precache exclude private files.

### Result

Pending.

## Evaluation

Pending. Activation requires agreement on the open design decisions, the verification boundaries and the staged specification.

# 003 — Facade grid migration

Status: Completed. The grid output contract was updated in [004](004-main-facade.md).

## Objective

Migrate the first operation of an existing Grasshopper facade workflow into Archbook. Rebuild the facade grid from authored Rhino inputs in the local browser application, and make its cells and shared edges available for inspection and future detail modules.

## Scope

- Use Developer mode with a private project folder under `demos/`. Open it through the normal folder workflow. Keep its inputs, code, working notes, request files and outputs out of Git and the production release. Public regression fixtures are synthetic or use the existing public canopy demo.
- Reimplement `grid-facade.py` as a JavaScript computational module using SMLib WASM. Group the bases and guides by facade area, order division lines by authored sequence, order radial guides along the reference grid circle, and construct finite cutters before subdivision.
- Compute precise trimmed cell faces and shared boundary curves. Derive topology from the precise results and use tessellation for display.
- Defer detail modules, manual cell and edge assignments or sublayer classifications, graph interaction, legacy U/V names, directional side slots, normals and new publishing workflows until needed.

## Definition

- [Computational design](../ARCHITECTURE.md#computational-design) defines Model and Module boundaries. The static input Model and the facade grid Model have their own IDs. The latter declares the former as a named input. Within the facade grid Model, use relative JavaScript imports. The Model owns its authored parameter values. Module sections are an application affordance, with adoption in this increment subject to a demonstrated need.
- [Model contracts and execution](../ARCHITECTURE.md#model-contracts-and-execution) governs saved source, dependency-aware Rebuild, diagnostics and accepted results. Exercise the same operation through Parametric Models and file requests. Use a saved source edit to verify invalidation and recovery.
- [Geometry and interoperability](../ARCHITECTURE.md#geometry-and-interoperability), [D008](../DECISIONS.md#d008--native-geometry-is-not-display-geometry) and the [CAD modelling notes](../261130_cad-modelling.md) govern exact geometry and preview. The source is millimetres and Z-up for this migration. Treat the source file's 0.1 mm as the initial modelling tolerance for verification. Preview quality is independent.

### Agreed input contract

- Use Rhino layers for object types and input roles. Read authored properties from Rhino object User Text, including `facade-area` on bases and both guide families and `sequence` on division lines. Group by `facade-area` and order division lines by numeric sequence within each area. Guide User Text also carries `priority`. The legacy grid applies all effective cuts regardless of priority.
- Use one shared `grid-circle` for both areas, with the circle's authored start and direction. Sort by the intersection of each outward radial ray with the circle in its plane. Use the ray for sorting and keep the original guide extent for cutting. Diagnose ambiguous rays or tied positions with source IDs.
- Extrude radial guides in both directions along world Z and division lines in both directions along world Y. Start Stage 01 with the legacy long reach as a comparison. Try shorter finite extents from the guide and its area's base bounds along the extrusion axis, with clearance beyond the base. Use the shorter extents if they preserve the cut loci and resulting regions within the agreed tolerance. Leave the guide's authored extent in the other directions intact.

### Current evidence

- The initial export omitted User Text. The updated Rhino file includes `facade-area` on both bases and every guide and distinct numeric division sequences within each area. Archbook's existing Rhino reader already exposes object User Text and layer names in records. Exact geometry enters the model through a separate path.
- The file contains single-face B-reps, a closed grid circle, straight radial guides represented as lines and NURBS curves, and division guides represented as lines and polylines. The projected radial guides lie on rays through the circle centre, with both endpoints inside the circle. Each area has distinct azimuths. The guide segments themselves cannot be intersected with the circle to obtain their order.
- The Python component receives pre-grouped, pre-ordered, already-extruded cutters through Grasshopper tree inputs. It intersects finite cutters with the trimmed base, traces regions, and falls back to native splitting. It publishes cells and unique edges with positional U/V labels, directional adjacency, provenance-derived properties and corner or endpoint normals. Normal cells are quad meshes, edges are endpoint lines, and irregular cells can be closed curves.
- Archbook reads Rhino data for preview and supplies exact downstream geometry through one combined STEP companion with a checksummed object sidecar keyed back to the Rhino GUIDs. The model loader supports relative modules and a flat parameter-control list. The worker strips preview parts from upstream records when passing inputs to a dependent Model.
- Synthetic runs using pinned SMLib WASM 0.6.2 split a planar sheet and the public curved, trimmed canopy fixture with extruded guides and preserved area. SMLib can round-trip a standalone exact edge through curve-aware STEP APIs. Stage 03 records verification of that path in Archbook and of mixed-geometry export.

### Agreed grid output and comparison

- Publish exact trimmed cell faces and shared edge curves with stable model-local IDs for repeat builds of the same topology, facade area, source provenance, source priority where available and bidirectional cell–edge references.
- Compare a small, contiguous facade portion against the saved Grasshopper grid in the project's inbox. Choose the portion by area and a bounded run of bays and levels, preferably including a perimeter or trim and a shared interior edge. Record how the development inputs and matching reference objects were selected. Keep the originals intact and inspect only the geometry needed for that portion. Report aggregate evidence and selected mismatches.
- Compare cut locations, cell counts, coverage and adjacency. Compare coverage against the precise input base as well, since the Grasshopper cells may be faceted. Exclude manual reference sublayer classifications. If the development portion introduces an artificial border, distinguish it from a physical facade boundary when checking adjacency.
- Use a private reduced fixture or the existing Model build scope to iterate on the portion before a deliberate full build. A scoped result follows the existing runtime rule for partial results and cannot satisfy a downstream full-model dependency.

### Subdivision and exchange

- Keep connected partial cuts that enclose regions, ignore dangling cuts with a diagnostic, and preserve valid irregular faces and holes in B-rep form. If the split cannot preserve exact coverage or topology, fail the build with area and source diagnostics so the last accepted result remains available.
- Preview standalone edge curves and transfer them as exact geometry to dependent Models. Rebuild and internal geometry exchange have independent contracts from user-facing Export.
- STEP export writes one named combined `.step` and one `.objects.json` per Model. Match each sidecar entry's `key` to its name in the STEP file and preserve the stable object ID in `record.id`. Include standalone edge curves alongside cell faces and keep non-geometric records in the sidecar. Emit no individual geometry files.
- Rhino 3DM export writes one `.3dm` containing both cell B-reps and standalone edge curves. Write object identity, attributes and record data to User Text for both geometry types.

## Stage 01 — Verify the exact input and cut route

Status: Complete

Depends on: None

### Work

- Select and record the small facade portion for development and comparison. Confirm a repeatable route for bringing in a representative trimmed base and the required guide forms. Start with the existing GUID-keyed STEP companion mechanism for the base. Test a narrow exact guide path for the line, straight NURBS, polyline and circle forms. Verify project units, orientation, trims and source identity before comparing results.
- Create finite cutters from representative guides using the agreed axes. Compare the proposed bounds-derived reach with the legacy long reach on representative inputs from both guide families. Intersect and split in SMLib. Report the curve, trim and topology cases that succeed and any errors that prevent the full project run.
- Verify that a cell face and one standalone exact edge can survive the evaluator's preview and dependency boundaries. Scope any shared adapter work to the confirmed geometry needs. Record which cases require application changes and which can stay in project code.

### References

- [Rhino input adapter](../../src/tools/model/rhino-source.js), [model runtime](../../src/tools/model/runtime.js), [engine adapters](../../src/tools/model/engines.js), [evaluator](../../src/tools/model/execute.js) and [CAD exchange test](../../tests/cad-exchange.test.js).

### Acceptance

- [x] A representative base and guides retain their precise geometry and source IDs through import, or a reproducible compatibility blocker is captured for a spec decision before implementation continues.
- [x] For each guide family, the chosen cutter reach agrees with the approved 500,000 mm-per-direction control on cut locations and representative subdivision within the agreed tolerance. Record the lengths and comparison evidence.
- [x] A curved trimmed fixture cut across an opening preserves coverage, trims and orientation within agreed tolerances. The check compares area and boundaries, and exercises more than one intersection segment.
- [x] A representative standalone edge produces a visible line preview and retains precise curve geometry when consumed by a dependent Model, or the required adapter work is identified with a failing reproduction.

### Result

Verified on 2026-11-30 using SMLib WASM 0.6.2. Rhino 8 exported the two base B-reps as GUID-keyed STEP companions. Sampled free trims agreed within 0.1 mm and sampled normals agreed in project millimetres and Z-up. SMLib represents the periodic seam differently. The private guide conversion used endpoints for lines and confirmed straight NURBS, all vertices for polylines, and the circle's plane, radius, start and direction. The selected guides survived STEP transfer under their original GUIDs. The existing application adapters were sufficient.

Selected a contiguous three-bay window of the lower facade, spanning two levels from a division line through the next division line to the physical upper trim. The bounded Grasshopper shortlist contains six candidate cells and 17 candidate edges. Selection rules, object identification and cut diagnostics are in the ignored project folder. Grid parity remains Stage 02 work.

The bounds-derived reaches were 37,313 mm in each Z direction for the sampled radials and 205,379 mm in each Y direction for the sampled divisions. Against a 500,000 mm-per-direction control, four radial and two straight division cuts each produced one intersection and two regions, with maximum sampled cut and region-boundary differences below 0.001 mm. A polyline division produced two matching intersection segments at both reaches. An isolated split with those segments failed. The full grid needs subdivision of connected partial cuts.

The public canopy regression checks two cut segments across an opening, both original trim boundaries, coverage area and face orientation. Chromium 158 rebuilt a private face and standalone edge through Parametric Models. The isolated edge was visible in Model Editor, and a file request rebuilt and inspected a dependent Model that checked the received curve type, length and midpoint, and the received face area. The browser used an origin-private folder handle in place of the OS folder chooser. All 19 Node tests, the production build and the existing browser verification passed.

On 2026-11-30 the project owner approved the 500,000 mm-per-direction control. The repeat run found a maximum sampled cut gap of 0.000000000077 mm and a maximum sampled subdivision boundary gap of 0.000000000124 mm for the two guide families. The polyline again gave matching cut segments at both reaches. Its isolated split was rejected at both reaches, so connected polyline cuts remain a Stage 02 subdivision case. The original Grasshopper extrusion settings remain unknown. The repeat run passed all 19 Node tests and the production build. In Chromium, the probe rebuilt in 712 ms plus 168 ms for preview, and the dependent Model rebuilt and inspected successfully through a file request.

## Stage 02 — Rebuild and validate the facade grid

Status: Complete

Depends on: Stage 01

### Work

- Implement agreed source grouping, ordering and finite cutter construction in the project. Subdivide with the verified SMLib route. Build trimmed cell faces and one record for each shared or perimeter edge. Apply the agreed identity, metadata and adjacency contract.
- Exercise Rebuild in a locally opened private project, then invoke the corresponding file request and inspect the published records. Iterate on the selected portion and compare it with the Grasshopper baseline. Run a full build after the portion passes. Record compute and tessellation times separately.
- Commit verified, generally applicable application changes and synthetic fixture coverage locally. Verify the production demo allowlist, distribution inventory and service-worker precache.

### References

- [Module loader](../../src/tools/model/load-source.js), [Parametric Models panel](../../src/app/panels.js), [file request operations](../../src/app/project-operations.js) and [production demo build](../../vite.config.js).

### Acceptance

- [x] One rectangular synthetic base with one cut in each direction publishes four cells and twelve edge segments. Eight perimeter segments have one incident cell and four interior segments have two. References agree in both directions and shuffling input traversal preserves IDs and relationships.
- [x] A synthetic cut network with connected partial cuts and a dangling branch publishes the regions enclosed by the connected cuts and diagnoses the dangling branch. Valid irregular cells retain their face topology.
- [x] Invalid or ambiguous input produces an actionable area or source ID diagnostic. A corrected saved input rebuilds successfully. Failed or cancelled work preserves the last accepted runtime result according to the existing build contract.
- [x] The private project rebuilds through Parametric Models and the file request path. The selected portion matches the agreed topology, coverage and cut placement. A full build evaluates both facade areas. Local browser captures show cell and edge inspection. Captures and per-area results stay with the project.
- [x] Repository tests pass. Git history for the increment, the produced distribution and its service-worker precache exclude private files.

### Result

The private facade Model uses relative JavaScript modules for source ordering, finite cutters, exact sheet subdivision and shared edge records. Its Rhino input Model has one combined STEP companion with one checksummed object sidecar for 618 source objects. Stage 01 test Models are in an isolated project under `.agents/tests/`. The facade CAD source is authoritative inside its owning project. The repository commit contains the generic combined companion reader and its synthetic exchange test.

The rectangular smoke check produced four cells and twelve unique edges, with eight perimeter edges and four shared edges. Reversing cut traversal preserved identities and incidence. The connected partial-cut fixture produced an irregular six-edge face and reported the dangling branch. In Chromium, a saved duplicate division sequence reported the area and both source IDs. Saving the correction rebuilt the prior result. The previous six cells remained available after failed and cancelled runs.

The lower comparison window produced six cells and 17 edges, including seven shared edges, seven scope boundaries and three physical perimeter edges. The Grasshopper counts and adjacency matched, and the corners and cut endpoints agreed within 0.1 mm. The saved four-point meshes and straight edge chords differ between corners as expected. The exact subdivision also checked coverage against the native base. Chromium's scoped Rebuild took about 2.3 s for computation and 0.1 s for tessellation. The file interface inspected the scoped records and rendered the saved view using `view.export`. The final geometry review belongs to the designer.

The full build completed through a Chromium 158 file request and inspected both areas. The lower area produced 2,858 cells and 6,091 edges. The upper area produced 1,196 cells and 2,640 edges. The build reported eight dangling-cut diagnostics. Computation took 122 s and tessellation took 106 s. SMLib 0.6.2 stalled copying a trimmed cell from the monolithic split. The project now splits bounded sectors at authored radial cuts, joins the edge incidences at their boundaries and checks coverage against the original base.

All 20 repository tests and the production build passed. Git history, the production demo inventory and service-worker precache exclude the private project.

## Stage 03 — Export mixed facade geometry

Status: Complete

Depends on: None. The export contract can be verified with independently authored synthetic geometry.

### Work

- Extend the SMLib adapter to preview and transfer standalone edges and wires. Name standalone curves in combined STEP exports alongside named cells.
- Write the combined STEP and version 2 sidecar through the existing Export command. Include a geometry digest so consumers can identify a mismatched pair. Retain the in-memory STEP exchange for dependent Models.
- Convert standalone curves to valid Rhino curves and use the same User Text contract as for B-reps. Convert each STEP entry as it is produced to bound intermediate memory.

### References

- [Engine adapters](../../src/tools/model/engines.js), [Rhino converter](../../src/tools/model/rhino-export.js), [model runtime](../../src/tools/model/runtime.js), [CAD exchange test](../../tests/cad-exchange.test.js) and [browser verification](../../scripts/verify-browser.js).

### Acceptance

- [x] A mixed synthetic Model produces exactly one STEP file and one sidecar. Reading the STEP locates the cell and edge geometry by the sidecar keys. Non-geometric records remain in the sidecar.
- [x] One Rhino 3DM reopens with a valid trimmed B-rep, an exact trimmed curved edge and a multi-segment curve. Both geometry types preserve object IDs in User Text. Curve endpoints retain their direction and project-to-Rhino coordinate conversion.
- [x] A dependent Model receives an exact native edge and the producing Model provides a line preview. The Chromium export commands and offline file request path still pass.

### Result

The mixed runtime test covers a trimmed face, a reversed trimmed arc, a composite curve and a record without geometry. A separate synthetic SMLib run wrote 2,860 planar sheets and 8,720 edges in one 8.72 MB STEP, then recovered every name and geometry in 2.06 seconds. The STEP writer took 1.65 seconds. This stage verified the export contract with synthetic geometry.

## Evaluation

On 2026-12-01, the private Rhino input Model and the facade grid Model rebuilt in the browser through the normal project workflow. The comparison window met the agreed geometry and topology checks, and the file interface completed the full grid and inspected both areas. The exact records and their display geometry support the next modelling work. Combined STEP and Rhino export were verified using the agreed synthetic fixtures. Full-facade export and designer review remain outside this verification. In future CAD increments, use a small comparison window for iteration and the saved View file command for captures.

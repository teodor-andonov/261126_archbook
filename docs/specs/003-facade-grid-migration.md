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

### Current evidence

- The source contains single-face Rhino B-reps, a closed grid circle, straight radial guides represented as lines and NURBS curves, and division guides represented as lines and polylines. Its layers distinguish input roles. Object and geometry User Text supply neither area membership nor sequence.
- The Python component receives pre-grouped, pre-ordered, already-extruded cutters through Grasshopper tree inputs. It intersects finite cutters with the trimmed base, traces regions, and falls back to native splitting. It publishes cells and unique edges with positional U/V labels, directional adjacency, provenance-derived properties and corner or endpoint normals. Normal cells are quad meshes, edges are endpoint lines, and irregular cells can be closed curves.
- Archbook currently reads Rhino data for preview and uses GUID-keyed STEP companions for exact downstream shapes. The model loader supports relative modules and a flat parameter-control list. The worker strips preview parts from upstream records when passing inputs to a dependent Model.
- Synthetic runs using pinned SMLib WASM 0.6.2 split a planar sheet and the public curved, trimmed canopy fixture with extruded guides and preserved area. SMLib can round-trip a standalone exact edge through curve-aware STEP APIs. Archbook's current SMLib adapter tessellates shapes as surfaces, imports body STEP, and names combined export shapes as bodies. Standalone edge integration still needs verification at the application boundary. The existing Rhino result exporter handles B-reps.

### Decisions before activation

1. Choose where area membership and division sequence are authored. Proposed: an editable project mapping keyed by Rhino object IDs. This preserves the supplied file and makes ambiguous or missing classifications explicit. Adding Rhino User Text would put the information next to the geometry and require editing the Rhino source.
2. Confirm the ordering convention on the grid circle. Proposed: use its authored seam and direction, with a deterministic rejection of ambiguous intersections. A per-area origin and direction could preserve legacy labels where the circle seam falls within an area.
3. Recover the Grasshopper extrusion directions and extents, or agree replacement rules against representative guides. Finite cutter reach determines whether a guide produces a full cut, a partial cut, or no cut.
4. After input rules settle, agree which legacy grid semantics the later detail modules need. Proposed first-cycle contract: stable model-local IDs for a repeat build of the same topology, area attribution, source provenance, and bidirectional cell–edge references. Keep legacy U/V labels, copied User Text, directional side names, normals and development subsets pending explicit parity requirements. Agree expected behaviour for irregular and dangling cuts and choose a representative Grasshopper comparison.
5. After the geometry route is verified, agree whether the initial deliverable also needs named mixed STEP export. Native edge preview and precise downstream exchange are proposed as the first-cycle requirements. Standalone curve export to Rhino requires separate work.

## Stage 01 — Verify the exact input and cut route

Status: Pending

Depends on: None

### Work

- Confirm a repeatable route for bringing in one representative trimmed base and the required guide forms. Start with the existing GUID-keyed STEP companion for the base. Test a narrow exact guide path for the line, straight NURBS, polyline and circle forms. Verify project units, orientation, trims and source identity before comparing results.
- Create finite cutters from representative guides using the agreed extrusion rules. Intersect and split in SMLib. Report the curve, trim and topology cases that succeed and any errors that prevent the full project run.
- Verify that a cell face and one standalone exact edge can survive the evaluator's preview and dependency boundaries. Scope any shared adapter work to the confirmed geometry needs. Record which cases require application changes and which can stay in project code.

### References

- [Rhino input adapter](../../src/tools/model/rhino-source.js), [model runtime](../../src/tools/model/runtime.js), [engine adapters](../../src/tools/model/engines.js), [evaluator](../../src/tools/model/execute.js) and [CAD exchange test](../../tests/cad-exchange.test.js).

### Acceptance

- [ ] A representative base and guides retain their precise geometry and source IDs through import, or a reproducible compatibility blocker is captured for a spec decision before implementation continues.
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
- Land only verified, generally applicable application changes and synthetic fixture coverage in the repository. Use an explicit production demo allowlist and verify its generated artifact inventory and service-worker precache before publishing.

### References

- [Module loader](../../src/tools/model/load-source.js), [Parametric Models panel](../../src/app/panels.js), [file request operations](../../src/app/project-operations.js) and [production demo build](../../vite.config.js).

### Acceptance

- [ ] One rectangular synthetic base with one cut in each direction publishes four cells and twelve edge segments. Eight perimeter segments have one incident cell and four interior segments have two. References agree in both directions and shuffling input traversal preserves IDs and relationships.
- [ ] Invalid or ambiguous input produces an actionable area or source ID diagnostic. A corrected saved input rebuilds successfully. Failed or cancelled work preserves the last accepted runtime result according to the existing build contract.
- [ ] The private project rebuilds through Parametric Models and the file request path. A representative area matches the agreed topology, coverage and cut placement. Local browser captures show cell and edge inspection. Captures and per-area results stay with the project.
- [ ] Repository tests pass. No private files are present in the commits to be published, the produced distribution or its service-worker precache.

### Result

Pending.

## Evaluation

Pending. Activation requires agreement on the open design decisions, the verification boundaries and the staged specification.

# 004 — Main Facade

The `main-facade-grid` Model generates the grid from the Rhino reference Model. The `main-facade-details` Model depends on the grid and owns the beam, mullion, and transom modules. Each package keeps its authored source and settings in the project.

Grid subdivision locates junctions on the original trimmed facade. Regular cells publish one degree-one-by-degree-one surface through four logical corners. Shared edges publish straight endpoint lines. Irregular cells publish a closed straight-segment exterior outline and a diagnostic. Cell and edge records retain their incidence and source provenance.

Store source-surface unit normals once per junction and reuse them in the public records. Cell normals are ordered bottom-left, bottom-right, top-right, top-left. Edges publish exact endpoints and matching normals in line direction. For an irregular outline, normals follow the outline vertex order. The published cell surface is native CAD geometry. Its lightweight display parts evaluate the same bilinear surface for the viewport.

The facade base surface defines the local frame from outside the area. Local X points right, local Y points up, and local Z follows the outward normal, including on inclined or horizontal base surfaces. Cell and edge records carry numeric grid `u` and `v` coordinates in that frame. Horizontal and vertical edges have separate types and layers in each area. Sequential IDs identify records within a build and may change with scope or geometry. Source priorities remain keyed by guide ID.

Cell edge links use slots for bottom, right, top, and left, in that order. Horizontal edge cell links use below and above. Vertical edge cell links use left and right. Each slot contains a list of references, which may be empty at a boundary or contain multiple links along a segmented side.

The Grid tags module copies assignments from the nearest U/V address of the same type and facade area. An object receives an empty `tags` list when no prior object of its type and area exists. The updated Rhino reference supplies layer names once to seed `source/assignments.json`. The `applyGridTags` boolean in `model.json` enables transfer and replacement of the file after a successful full build. Full-build tags are editable in the Inspector. Evaluation builds show transferred tags without changing the file and keep tag editing disabled.

Use the six-bay evaluation scope for local iteration and visual review. It spans the full height of both facade areas. The selected scope and modelling tolerance live in the grid's `model.json`. Each grid junction reuses the nearest endpoint within tolerance, including across spatial bucket boundaries. A Rhino periodic seam can split a curved guide into multiple edges. Those pieces form one logical side when they share the same support.

On 2026-12-01, the full build produced 4,054 four-point surfaces in about 80 s and reported eight dangling guides. The 13 seam cells previously published as outlines now produce surfaces. The six-bay build produced 90 cells.

## Detail members

The detail Model consumes the grid's published endpoints, normals, tags and cell links. It uses the current grid build scope and declares a record-only dependency to avoid exchanging a STEP file for each grid edge. Each member publishes a link to its source edge and retains its facade area and U/V address.

Beams use horizontal edges tagged `facade-beams`. Mullions use vertical edges. Transoms use horizontal edges, excluding the upper perimeter of each facade area. An upper perimeter edge has incident cells below and no cells above. Evaluation cuts are distinct from the authored perimeter.

Members follow the legacy section setout and end cuts. Beams use vertical mitres at the source endpoints. Mullions use horizontal cuts through the inset endpoints. Transom mitres have a setback from each endpoint to meet the mullions. Each member is an open shell with four planar faces. Dimensions and modelling tolerance are saved in the detail Model's `model.json`.

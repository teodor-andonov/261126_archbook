# 004 — Main Facade

The Main Facade Model owns the facade grid as an internal JavaScript module. Its model ID is main-facade. The Rhino reference remains a separate Model and supplies native input geometry.

Grid subdivision locates junctions on the original trimmed facade. Regular cells publish one degree-one-by-degree-one surface through four logical corners. Shared edges publish straight endpoint lines. Irregular cells publish a closed straight-segment exterior outline and a diagnostic. Cell and edge records retain their incidence and source provenance.

Store source-surface unit normals once per junction and reuse them in the public records. Cell normals are ordered bottom-left, bottom-right, top-right, top-left. Edge normals follow line direction. For an irregular outline, normals follow the outline vertex order. The published cell surface is native CAD geometry. Its lightweight display parts evaluate the same bilinear surface for the viewport.

Use the six-bay evaluation scope for local iteration and visual review. It spans the full height of both façade areas. Each grid junction reuses the nearest endpoint within the configured modelling tolerance, including across spatial bucket boundaries. A local run on 2026-12-01 produced 90 scoped cells in about 5 s and 4,054 full façade cells in about 101 s. The designer’s visual review is pending.

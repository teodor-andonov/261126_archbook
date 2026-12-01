# 004 — Main Facade

The Main Facade Model owns the facade grid as an internal JavaScript module. Its model ID is main-facade. The Rhino reference remains a separate Model and supplies native input geometry.

Grid subdivision locates junctions on the original trimmed facade. Regular cells publish one degree-one-by-degree-one surface through four logical corners. Shared edges publish straight endpoint lines. Irregular cells publish a closed straight-segment exterior outline and a diagnostic. Cell and edge records retain their incidence and source provenance.

Store source-surface unit normals once per junction and reuse them in the public records. Cell normals are ordered bottom-left, bottom-right, top-right, top-left. Edge normals follow line direction. For an irregular outline, normals follow the outline vertex order. The published cell surface is native CAD geometry. Its lightweight display parts evaluate the same bilinear surface for the viewport.

Use the comparison window for local iteration and visual review. On 2026-12-01 Chromium 158 rebuilt six cells and 17 edges in about 1.8 s of computation, with preview preparation below the displayed millisecond precision. A scoped cell and edge converted through STEP to valid Rhino geometry. Full-facade timing and the designer’s visual acceptance are pending.

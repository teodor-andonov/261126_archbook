# CAD modelling notes

## Precise geometry and B-reps

- Work with points, vectors, planes and curves when they carry the required precision and topology. Construct B-reps at the operation that needs a trimmed face, shell or solid, and at the output boundary where a result requires one.
- In a subdivision, derive intersections and adjacency from precise geometry and topology. Reuse shared boundary curves. Carry the original face trims and orientation through the split.
- Tessellate for display after precise computation. Preview mesh density can change independently of modelling tolerance.
- Keep tolerances explicit and tied to project units. Compare cell coverage and trim preservation alongside counts when checking subdivision.
- Measure compute and tessellation separately on representative geometry when evaluating a change intended to reduce B-rep work.

import { supports } from './supports.js';

export function validate(parameters) {
  if (typeof parameters.depth !== 'number' || parameters.depth < 10 || parameters.depth > 80) {
    return 'Support depth must be between 10 and 80 mm.';
  }
}

export function build({ cad, inputs, parameters, assignments, scope }) {
  if (scope === 'supports') return supports(cad, parameters.depth, assignments);
  const [sourceId, surface] = Object.entries(inputs.reference.geometry)[0];
  const reference = { modelId: 'reference', id: sourceId };
  const opening = surface.area;
  return [
    {
      id: 'canopy', name: 'Trimmed canopy', type: 'canopy', shape: surface,
      attributes: { area: Math.round(opening), finish: assignments.canopy?.finish ?? 'anodised' },
      relationships: { derivedFrom: [reference] }, provenance: { file: 'source/main.js', function: 'build' },
    },
    ...supports(cad, parameters.depth, assignments),
    { id: 'area-check', name: 'Canopy area check', type: 'measurement', role: 'analysis',
      attributes: { area: Math.round(opening), passes: opening > 20_000 },
      relationships: { measures: [{ modelId: 'canopy', id: 'canopy' }] } },
  ];
}

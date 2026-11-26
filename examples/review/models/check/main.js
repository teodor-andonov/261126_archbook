export function build({ cad, inputs }) {
  const support = inputs.canopy.geometry['support-1'];
  const zone = cad.Box(25, 120, 50).translate([15, 15, -50]);
  const overlap = support.intersect(zone);
  return [{
    id: 'check-overlap', name: 'Support clearance overlap',
    type: 'check', shape: overlap,
    attributes: { volume: Math.round(overlap.volume), intersects: overlap.volume > 0 },
    relationships: { source: [{ modelId: 'canopy', id: 'support-1' }] },
  }];
}

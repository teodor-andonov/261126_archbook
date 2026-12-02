export function build({ cad, parameters }) {
  const width = parameters.width;
  return [0, 150].map((y, index) => ({
    id: 'edge-' + (index + 1), name: 'Edge rail ' + (index + 1), type: 'rail',
    shape: cad.makeBaseBox(200, width, 6).translate([100, y, -6]),
    attributes: { width, finish: 'painted' },
  }));
}

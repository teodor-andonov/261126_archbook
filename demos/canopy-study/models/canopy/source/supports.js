export function supports(cad, depth, assignments) {
  return [20, 170].map((x, index) => {
    const id = 'support-' + (index + 1);
    return {
      id, name: 'Support ' + (index + 1), type: 'support',
      shape: cad.Box(12, 110, depth).translate([x, 20, -depth]),
      attributes: { depth, finish: assignments[id]?.finish ?? 'anodised' },
      provenance: { file: 'source/supports.js', function: 'supports' },
    };
  });
}

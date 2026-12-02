let cascade;
let rhino;
let smlib;

export function openCascade() {
  return cascade ??= Promise.all([import('replicad'), import('replicad-opencascadejs')]).then(async ([replicad, factory]) => {
    const oc = await factory.default();
    replicad.setOC(oc);
    return { oc, replicad };
  });
}

export function rhinoModule() {
  return rhino ??= import('rhino3dm').then(({ default: factory }) => factory());
}

function curvePreview(edges, tolerance) {
  const lines = [];
  for (const edge of edges) {
    const start = edge.start.toArray();
    const end = edge.end.toArray();
    if (edge.geomType === 'line') {
      lines.push(...start, ...end);
      continue;
    }
    // Start with several spans so an inflection or a closed endpoint pair
    // cannot make the entire curve look flat to a single midpoint check.
    function appendSpan(from, a, to, b, depth) {
      const middle = (from + to) / 2;
      const point = edge.pointAt(middle).toArray();
      const deviation = Math.hypot(...point.map((value, axis) => value - (a[axis] + b[axis]) / 2));
      if (deviation > tolerance && depth < 7) {
        appendSpan(from, a, middle, point, depth + 1);
        appendSpan(middle, point, to, b, depth + 1);
      } else {
        lines.push(...a, ...b);
      }
    }
    let last = start;
    for (let span = 1; span <= 4; span++) {
      const next = span === 4 ? end : edge.pointAt(span / 4).toArray();
      appendSpan((span - 1) / 4, last, span / 4, next, 0);
      last = next;
    }
  }
  return { lines: Float32Array.from(lines) };
}

export async function modelEngine(name) {
  if (name === 'smlib') {
    const cad = await (smlib ??= import('@classcad/smlibwasm'));
    const isCurve = (shape) => shape instanceof cad.Edge || shape instanceof cad.Wire;
    return {
      cad,
      importStep(data) {
        const { bodies, curves } = cad.fromStepModel(data);
        if (!bodies.length && curves.length === 1) return curves[0].shape;
        for (const { shape } of curves) shape.dispose();
        if (!bodies.length) throw new Error('STEP input must contain a body or a single standalone curve.');
        return bodies.length === 1 ? bodies[0] : bodies;
      },
      exportStep: async (shapes, names) => {
        if (!names) return cad.toStep(shapes);
        const named = [];
        try {
          for (const [index, shape] of shapes.entries()) {
            named.push(isCurve(shape) ? new cad.StepCurve(names[index], shape) : shape.named(names[index]));
          }
          return cad.toStep(named, { assembly: true, name: 'Archbook' });
        } finally {
          for (const item of named) if (!(item instanceof cad.StepCurve)) item.dispose();
        }
      },
      mesh(shape, tolerance) {
        if (shape instanceof cad.Wire) return curvePreview(shape.edges(), tolerance);
        if (isCurve(shape)) return curvePreview([shape], tolerance);
        const mesh = shape.mesh(tolerance, 0.25);
        try {
          return {
            positions: Float32Array.from(mesh.vertices),
            indices: Uint32Array.from(mesh.triangles),
            ...curvePreview(shape.edges({ seams: true }), tolerance),
            inferEdges: false,
          };
        } finally {
          mesh.dispose?.();
        }
      },
    };
  }
  if (name === 'replicad') {
    const { replicad: cad } = await openCascade();
    return {
      cad,
      importStep: (data) => cad.importSTEP(new Blob([data])),
      exportStep: async (shapes, names) => {
        if (!names && shapes.length === 1) return shapes[0].blobSTEP().text();
        return cad.exportSTEP(shapes.map((shape, index) => ({ shape, name: names?.[index] }))).text();
      },
      mesh(shape, tolerance) {
        const mesh = shape.mesh({ tolerance, angularTolerance: 0.25 });
        return {
          positions: Float32Array.from(mesh.vertices),
          indices: Uint32Array.from(mesh.triangles),
          lines: Float32Array.from(shape.meshEdges({ tolerance }).lines),
        };
      },
    };
  }
  throw new Error('Unsupported engine: ' + name);
}

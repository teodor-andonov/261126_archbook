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

export async function modelEngine(name) {
  if (name === 'smlib') {
    const cad = await (smlib ??= import('@classcad/smlibwasm'));
    return {
      cad,
      importStep: (data) => cad.fromStep(data),
      exportStep: async (shapes, names) => {
        if (!names) return cad.toStep(shapes);
        const named = shapes.map((shape, index) => shape.named(names[index]));
        try { return cad.toStep(named, { assembly: true, name: "Archbook" }); }
        finally { named.forEach((shape) => shape.dispose()); }
      },
      mesh(shape, tolerance) {
        const mesh = shape.mesh(tolerance, 0.25);
        const result = {
          positions: Float32Array.from(mesh.vertices),
          indices: Uint32Array.from(mesh.triangles),
        };
        mesh.dispose?.();
        return result;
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

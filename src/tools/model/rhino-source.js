import { modelEngine, rhinoModule } from './engines.js';

const unitToMillimetres = { Millimeters: 1, Centimeters: 10, Meters: 1000, Inches: 25.4, Feet: 304.8 };
const point = (p) => [p.X ?? p.x, p.Y ?? p.y, p.Z ?? p.z];

function curveLines(curve, convert, tolerance) {
  const domain = curve.domain;
  const start = domain.t0 ?? domain.T0;
  const end = domain.t1 ?? domain.T1;
  const at = (t) => convert(curve.pointAt(t));
  const lines = [];
  const linear = curve.isLinear();
  function append(a, first, b, last, depth) {
    if (!linear && depth < 10) {
      const fractions = [0.25, 0.5, 0.75];
      const samples = fractions.map((t) => at(a + (b - a) * t));
      if (samples.some((sample, index) => Math.hypot(...sample.map((value, axis) =>
        value - (first[axis] + fractions[index] * (last[axis] - first[axis])))) > tolerance)) {
        const middle = (a + b) / 2;
        append(a, first, middle, samples[1], depth + 1);
        append(middle, samples[1], b, last, depth + 1);
        return;
      }
    }
    lines.push(...first, ...last);
  }
  append(start, at(start), end, at(end), 0);
  return lines;
}

export async function readRhino(bytes, projectUnits, upAxis, companions = {}) {
  const rhino = await rhinoModule();
  const document = rhino.File3dm.fromByteArray(bytes);
  if (!document) throw new Error('Unable to open Rhino geometry.');
  try {
    const unit = Object.keys(unitToMillimetres).find((key) => rhino.UnitSystem[key] === document.settings.modelUnitSystem);
    const scale = unitToMillimetres[unit] / ({ mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 }[projectUnits] ?? 1);
    if (!Number.isFinite(scale)) throw new Error('Unsupported Rhino model units. Set the units explicitly in Rhino.');
    const convert = (p) => {
      const [x, y, z] = point(p).map((value) => value * scale);
      return upAxis === 'Y' ? [x, z, -y] : [x, y, z];
    };
    const records = [];
    const objects = document.objects;
    const layers = document.layers;
    const layerInfo = new Map();
    for (const layer of layers) {
      layerInfo.set(layer.id, { name: layer.name, index: layer.index, parent: layer.parentLayerId });
      layer.delete();
    }
    const layerPaths = new Map([...layerInfo.values()].map((layer) => {
      const names = [layer.name];
      const visited = new Set();
      let parent = layer.parent;
      while (layerInfo.has(parent) && !visited.has(parent)) {
        visited.add(parent);
        const entry = layerInfo.get(parent);
        names.unshift(entry.name);
        parent = entry.parent;
      }
      return [layer.index, { name: layer.name, path: names.join('::') }];
    }));
    let index = 0;
    for (const item of objects) {
      index++;
      const geometry = item.geometry;
      const attributes = item.attributes;
      const id = String(attributes.objectId);
      const metadata = Object.fromEntries(attributes.getUserStrings());
      const layer = layerPaths.get(attributes.layerIndex);
      const meshes = [];
      const boundaries = [];
      if (geometry instanceof rhino.Mesh) meshes.push(geometry);
      if (geometry instanceof rhino.Brep) {
        const faces = geometry.faces;
        for (let face = 0; face < faces.count; face++) {
          const nativeFace = faces.get(face);
          const mesh = nativeFace.getMesh(rhino.MeshType.Render) ?? nativeFace.getMesh(rhino.MeshType.Any);
          if (mesh) meshes.push(mesh);
        }
        const edges = geometry.edges;
        for (let index = 0; index < edges.count; index++) {
          const edge = edges.get(index);
          if (edge.adjacentFaces().length !== 0) boundaries.push(...curveLines(edge, convert, scale));
        }
      }
      const parts = [];
      for (const mesh of meshes) {
        const positions = [];
        const indices = [];
        for (let vertex = 0; vertex < mesh.vertices.count; vertex++) positions.push(...convert(mesh.vertices.get(vertex)));
        for (let face = 0; face < mesh.faces.count; face++) {
          const value = mesh.faces.get(face);
          const [a, b, c, d] = Array.isArray(value) ? value : [value.A, value.B, value.C, value.D];
          indices.push(a, b, c);
          if (d !== undefined && d !== c && d >= 0) indices.push(a, c, d);
        }
        parts.push({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices),
          ...(geometry instanceof rhino.Brep && { inferEdges: false }) });
      }
      if (geometry instanceof rhino.Brep && !parts.length && companions[id]) {
        const engine = await modelEngine('replicad');
        const shape = await engine.importStep(companions[id]);
        try { parts.push({ ...engine.mesh(shape, 0.5), lines: undefined, inferEdges: false }); }
        finally { shape.delete(); }
      }
      let diagnostic;
      if (boundaries.length) {
        if (!parts.length) diagnostic = 'Surface preview unavailable. Showing Rhino B-rep edges.';
        parts.push({ lines: Float32Array.from(boundaries), boundary: true });
      }
      if (geometry instanceof rhino.Curve) {
        parts.push({ lines: Float32Array.from(curveLines(geometry, convert, scale)) });
      }
      if (geometry instanceof rhino.Point) parts.push({ points: Float32Array.from(convert(geometry.location)) });
      if (!parts.length && companions[id]) {
        const engine = await modelEngine('replicad');
        const shape = await engine.importStep(companions[id]);
        try { parts.push(engine.mesh(shape, 0.5)); }
        finally { shape.delete(); }
      }
      if (!parts.length) diagnostic = 'No supported preview geometry or STEP companion.';
      records.push({
        id, name: attributes.name || 'Reference ' + index, role: 'input',
        type: geometry.constructor.name, attributes: metadata, layer: layer?.path,
        groups: (attributes.getGroupList() ?? []).map(String),
        parts, diagnostic,
      });
    }
    return records;
  } finally {
    document.delete();
  }
}

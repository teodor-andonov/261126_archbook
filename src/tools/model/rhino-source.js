import { modelEngine, rhinoModule } from './engines.js';

const unitToMillimetres = { Millimeters: 1, Centimeters: 10, Meters: 1000, Inches: 25.4, Feet: 304.8 };
const point = (p) => [p.X ?? p.x, p.Y ?? p.y, p.Z ?? p.z];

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
    let index = 0;
    for (const item of objects) {
      index++;
      const geometry = item.geometry;
      const attributes = item.attributes;
      const id = String(attributes.objectId);
      const metadata = Object.fromEntries(attributes.getUserStrings());
      const layer = layers.get(attributes.layerIndex)?.name;
      const meshes = [];
      if (geometry instanceof rhino.Mesh) meshes.push(geometry);
      if (geometry instanceof rhino.Brep) {
        for (let face = 0; face < geometry.faces.count; face++) {
          const mesh = geometry.faces.get(face).getMesh(rhino.MeshType.Render);
          if (mesh) meshes.push(mesh);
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
        parts.push({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices) });
      }
      if (geometry instanceof rhino.Curve) {
        const lines = [];
        const domain = geometry.domain;
        const start = domain.t0 ?? domain.T0;
        const end = domain.t1 ?? domain.T1;
        const segments = geometry.isLinear() ? 1 : 48;
        let previous = convert(geometry.pointAt(start));
        for (let step = 1; step <= segments; step++) {
          const next = convert(geometry.pointAt(start + (end - start) * step / segments));
          lines.push(...previous, ...next);
          previous = next;
        }
        parts.push({ lines: Float32Array.from(lines) });
      }
      if (geometry instanceof rhino.Point) parts.push({ points: Float32Array.from(convert(geometry.location)) });
      let diagnostic;
      if (!parts.length && companions[id]) {
        const engine = await modelEngine('replicad');
        const shape = await engine.importStep(companions[id]);
        try { parts.push(engine.mesh(shape, 0.5)); }
        finally { shape.delete(); }
      }
      if (!parts.length) diagnostic = 'No supported preview geometry or STEP companion.';
      records.push({
        id, name: attributes.name || 'Reference ' + index, role: 'input',
        type: geometry.constructor.name, attributes: metadata, layer,
        groups: (attributes.getGroupList() ?? []).map(String),
        parts, diagnostic,
      });
    }
    return records;
  } finally {
    document.delete();
  }
}

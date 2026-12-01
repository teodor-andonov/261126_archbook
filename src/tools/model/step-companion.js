import { modelEngine } from './engines.js';

export async function readStepCompanion({ name, data, sidecar }) {
  if (sidecar?.schemaVersion !== 2 || sidecar.geometry !== name || !Array.isArray(sidecar.objects)) {
    throw new Error('Invalid object map for STEP companion ' + name + '.');
  }
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  const checksum = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (sidecar.geometrySha256 !== checksum) throw new Error('STEP companion and object map differ for ' + name + '.');

  const { cad, exportStep } = await modelEngine('smlib');
  const { bodies, curves } = cad.fromStepModel(data, { strict: true });
  const geometry = [...bodies.map((shape) => ({ name: shape.name, shape })), ...curves];
  try {
    const byName = new Map(geometry.map(({ name, shape }) => [name, shape]));
    if (byName.size !== geometry.length || byName.size !== sidecar.objects.length) {
      throw new Error('STEP companion contains missing or duplicate object names.');
    }
    const companions = new Map();
    for (const { key, record } of sidecar.objects) {
      const id = record?.id;
      if (typeof id !== 'string' || !id || companions.has(id) || !byName.has(key)) {
        throw new Error('Invalid Rhino object mapping for STEP name ' + key + '.');
      }
      companions.set(id, await exportStep([byName.get(key)]));
      byName.delete(key);
    }
    return Object.fromEntries(companions);
  } finally {
    for (const { shape } of geometry) shape.dispose();
  }
}

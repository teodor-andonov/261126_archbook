import { canvasBytes, currentView, renderPage } from './presentation.js';

window.archbookRender = async ({ type, descriptor, resources, models, project, states, assets, width, height, format, dpi }) => {
  const map = new Map(states);
  for (const state of map.values()) {
    for (const record of state.records) {
      for (const part of record.parts) {
        for (const key of ['positions', 'lines', 'points']) if (part[key]) part[key] = Float32Array.from(part[key]);
        if (part.indices) part.indices = Uint32Array.from(part.indices);
      }
    }
  }
  const files = { readBytes: async (name) => {
    if (!assets[name]) throw new Error('Image asset is not available: ' + name);
    return Uint8Array.from(assets[name]);
  } };
  const workspace = { project, models, resources, files };
  const runtime = { states: map, fresh: (id) => map.has(id) };
  const bytes = type === 'view'
    ? await canvasBytes(await currentView(workspace, runtime, descriptor, width, height))
    : await renderPage(workspace, runtime, descriptor, format, dpi);
  return Array.from(bytes);
};

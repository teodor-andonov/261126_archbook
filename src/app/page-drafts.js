import { byId } from '../tools/project/project.js';

export function pageDraft(app, id) {
  if (!id || !app.state.project) return undefined;
  let entry = app.pageDrafts.get(id);
  if (!entry) {
    const { descriptor } = byId(app.state.project, 'page', id);
    entry = { draft: structuredClone(descriptor), original: structuredClone(descriptor) };
    app.pageDrafts.set(id, entry);
  }
  return entry;
}

export function pageElement(app, pageId, elementId) {
  return pageDraft(app, pageId)?.draft.elements.find(({ id }) => id === elementId);
}

export function draftChanged(entry) {
  return Boolean(entry?.draft) && JSON.stringify(entry.draft) !== JSON.stringify(entry.original);
}

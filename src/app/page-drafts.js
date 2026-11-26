import { byId } from '../tools/project/project.js';

export function pageDraft(app, id) {
  return resourceDraft(app, 'page', id);
}

export function resourceDraft(app, type, id) {
  if (!id || !app.state.project) return undefined;
  const drafts = type === 'page' ? app.pageDrafts : app.viewDrafts;
  let entry = drafts.get(id);
  if (!entry) {
    const { descriptor, path, source } = byId(app.state.project, type, id);
    entry = { path, draft: structuredClone(descriptor), savedText: source };
    drafts.set(id, entry);
  }
  return entry;
}

export function pageElement(app, pageId, elementId) {
  return pageDraft(app, pageId)?.draft.elements.find(({ id }) => id === elementId);
}

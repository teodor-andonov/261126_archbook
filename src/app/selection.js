const empty = [];

export function selectedObjects(state) {
  return state.selection?.type === 'objects' ? state.selection.refs : empty;
}

export function selectedPage(state) {
  const selection = state.selection;
  if (selection?.type === 'page' || selection?.type === 'page-element') return selection.pageId;
  return null;
}

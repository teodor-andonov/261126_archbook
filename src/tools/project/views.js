export const defaultCamera = {
  projection: 'perspective', position: [360, -340, 260], target: [100, 75, 0], verticalSize: 220,
};

export function viewObjectLocks(view, resolveKey) {
  const byModel = new Map();
  const byObject = new Map();
  const rules = Array.isArray(view.objectLocks) ? view.objectLocks : [];
  for (const rule of rules) {
    if (typeof rule?.modelId !== 'string' || typeof rule.locked !== 'boolean') continue;
    if (typeof rule.id === 'string') byObject.set(resolveKey(rule), rule.locked);
    else if (rule.id === undefined) byModel.set(rule.modelId, rule.locked);
  }
  return (record, key) => byObject.get(key) ?? byModel.get(record.modelId) ?? (record.locked === true);
}

export function viewStyle(view) {
  const style = view.style ?? {};
  switch (style.mode) {
    case 'white': return { ...style, mode: 'override', surface: '#f4f5f1' };
    case 'clay': return { ...style, mode: 'override', surface: '#d6baaa' };
    case 'uniform': return { ...style, mode: 'override' };
    case 'override':
    case 'random':
    case 'property':
    case 'material': return style;
    default:
      return view.analysis?.attribute
        ? { ...style, mode: 'property', property: ['attributes', view.analysis.attribute] }
        : { ...style, mode: 'material' };
  }
}

export function newView(id, name, models) {
  return {
    schemaVersion: 1, type: 'view', id, name, models, camera: structuredClone(defaultCamera),
    style: { mode: 'material', background: '#f2f2f2', surface: '#b6b6b6', edge: '#444444', edges: true, opacity: 1 },
    filters: [], annotations: [],
  };
}

export function workingView(projectId) {
  const view = newView(projectId + ':working-view', 'Working View', 'all');
  Object.assign(view.style, {
    backgroundOpacity: 0, mode: 'override', surface: '#808080', edge: '#000000', edgeOpacity: 1,
  });
  return view;
}

export function defaultView(project) {
  const matches = project.resources.view.filter(({ descriptor }) => descriptor.id === project.project.defaultViewId);
  return matches.length === 1 ? matches[0].descriptor : undefined;
}

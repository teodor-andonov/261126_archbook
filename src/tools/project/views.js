export const defaultCamera = {
  projection: 'perspective', position: [360, -340, 260], target: [100, 75, 0], verticalSize: 220,
};

export function newView(id, name, models) {
  return {
    schemaVersion: 1, type: 'view', id, name, models, camera: structuredClone(defaultCamera),
    style: { background: '#f2f2f2', surface: '#b6b6b6', edge: '#444444', edges: true, opacity: 1 },
    filters: [], annotations: [],
  };
}

export function workingView(projectId) {
  const view = newView(projectId + ':working-view', 'Working View', 'all');
  Object.assign(view.style, {
    backgroundOpacity: 0, mode: 'uniform', surface: '#808080', edge: '#000000', edgeOpacity: 1,
  });
  return view;
}

export function defaultView(project) {
  const matches = project.resources.view.filter(({ descriptor }) => descriptor.id === project.project.defaultViewId);
  return matches.length === 1 ? matches[0].descriptor : undefined;
}

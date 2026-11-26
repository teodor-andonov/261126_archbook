async function readDescriptor(files, path, diagnostics) {
  try {
    const source = await files.readText(path);
    const value = JSON.parse(source.replace(/^\uFEFF/, ''));
    if (
      value?.schemaVersion !== 1 ||
      typeof value.id !== 'string' || !value.id.trim() ||
      typeof value.name !== 'string' || !value.name.trim()
    ) {
      throw new Error('Expected schemaVersion 1 and nonempty id and name strings.');
    }
    return value;
  } catch (error) {
    diagnostics.push({ code: 'invalid-descriptor', path, message: error.message });
    return null;
  }
}

async function findModels(files, directory, models, diagnostics) {
  const entries = await files.list(directory);
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const path = `${directory}/${entry.name}`;
    if (entry.kind === 'directory') {
      await findModels(files, path, models, diagnostics);
    } else if (entry.name === 'model.json') {
      const descriptor = await readDescriptor(files, path, diagnostics);
      if (descriptor) models.push({ path, descriptor });
    }
  }
}

export async function discoverProject(files) {
  const models = [];
  const diagnostics = [];
  const entries = await files.list('.');
  if (!entries.some(({ name, kind }) => name === 'project.json' && kind === 'file')) {
    diagnostics.push({
      code: 'missing-project',
      path: 'project.json',
      message: 'The folder does not contain a project.json file.',
    });
    return { project: null, models, diagnostics };
  }

  const project = await readDescriptor(files, 'project.json', diagnostics);
  if (project && entries.some(({ name, kind }) => name === 'models' && kind === 'directory')) {
    await findModels(files, 'models', models, diagnostics);
  }

  const modelsById = new Map();
  for (const model of models) {
    const id = model.descriptor.id;
    const matches = modelsById.get(id) ?? [];
    matches.push(model.path);
    modelsById.set(id, matches);
  }
  for (const [id, paths] of modelsById) {
    if (paths.length > 1) diagnostics.push({ code: 'duplicate-model-id', id, paths });
  }

  for (const { path, descriptor } of models) {
    const inputs = descriptor.inputs;
    if (inputs === undefined) continue;
    if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) {
      diagnostics.push({ code: 'invalid-inputs', path, message: 'Expected a map of input names to model IDs.' });
      continue;
    }
    for (const [input, targetId] of Object.entries(inputs)) {
      const matches = modelsById.get(targetId) ?? [];
      if (matches.length !== 1) {
        const code = matches.length ? 'ambiguous-input' : 'unresolved-input';
        diagnostics.push({ code, path, input, targetId });
      }
    }
  }

  return { project, models, diagnostics };
}

const skillRoot = '.agents/skills/archbook/';
const skillPath = skillRoot + 'SKILL.md';
const contractsPath = skillRoot + 'references/contracts.md';
const requestsPath = skillRoot + 'references/requests.md';
const guidanceLink = '[.agents/skills/archbook/SKILL.md](' + skillPath + ')';

export function projectSkillFiles() {
  return {
    'AGENTS.md': '# Project instructions\n\nRead ' + guidanceLink + ' for the project files and Archbook commands.\n',
    '.gitignore': '/.agents/requests/\n/.agents/results/\n/.agents/work/\n',
    [skillPath]: [
      '---', 'name: archbook', 'description: Edit, build, inspect and present this file-first Archbook project.', '---', '',
      '# Archbook', '',
      'Read [project contracts](references/contracts.md) before editing authored files. Keep resource IDs stable when moving files.',
      'Open this project folder in the running Archbook PWA in desktop Chrome or Edge for computation. A person must open the folder if it is closed. Open only trusted folders and share write access with trusted agents. A request can execute the project’s model code automatically.',
      'Save source changes first. Submit a JSON request under .agents/requests/ and read the matching result under .agents/results/. See [the request protocol](references/requests.md) for commands, examples and recovery.',
      'Use model.rebuild to build a model and required upstream inputs, or model.buildAll to build all models in dependency order. Use an ordered batch for a rebuild followed by inspection or export. Export and inspection require fresh builds.',
    ].join('\n') + '\n',
    [contractsPath]: [
      '# Project contracts', '',
      'project.json declares schemaVersion, id, name, units, upAxis and defaultViewId (a stable View ID). Model packages under models/ contain model.json with a stable id, name, engine, entry or file, and optional parameters, assignments, controls, editable fields and named inputs.',
      'Store the parameters object, buildScope (null for full geometry), and previewTolerance in model.json. Individual builds and Build All use the saved settings, and a model receives the configured result of each input.',
      'A JavaScript model exports build({ cad, parameters, assignments, inputs, scope }) and returns records with stable IDs, optional native shape and display parts, typed attributes, relationships and source provenance. A relative module import includes its .js extension. Inputs provide public records and exact STEP-derived geometry keyed by source object ID. Imported Rhino records retain rhinoGuid as source metadata.',
      'A Rhino descriptor may declare companions, a map of Rhino object GUIDs to relative STEP files. STEP geometry must use compatible project coordinates. Set inputGeometry by input slot to restrict which native objects are imported downstream.',
      'Saved .view.json files under media/views/ declare model IDs, camera, style, filters, analysis and annotations. Give new annotations stable IDs and use project-space coordinates for positions and endpoints. Older annotations without IDs are supported. .page.json files under media/pages/ hold units, dimensions and positioned text, image, shape and view-reference elements.',
      'Build results live in the open Archbook session. Exports are saved beside the owning Model, View or Page descriptor. Keep disposable development work under .agents/work/.',
    ].join('\n') + '\n',
    [requestsPath]: [
      '# Archbook file requests', '',
      'Keep one Archbook workspace open with the project selected. Tabs in the same browser profile and origin coordinate request execution, and each tab retains its own build results. A suspended tab can delay processing. Bring Archbook to the foreground if a result is delayed.',
      'Create .agents/requests/ if needed. Choose a fresh lowercase UUID for the filename. Write UTF-8 JSON to a temporary file in that directory, then rename it to <uuid>.json when complete. Leave published requests unchanged and keep request/result pairs until you are done with them.',
      '', '```json',
      '{',
      '  "schemaVersion": 1,',
      '  "operations": [',
      '    {"command": "model.rebuild", "modelId": "canopy"},',
      '    {"command": "model.export", "modelId": "canopy", "format": "step"}',
      '  ]',
      '}',
      '```', '',
      '| Command | Arguments |',
      '| --- | --- |',
      '| project.inspect | None |',
      '| model.rebuild | modelId |',
      '| model.buildAll | None |',
      '| model.inspect | modelId, optional query and limit (default 30, maximum 500) |',
      '| model.export | modelId and format (step or 3dm) |',
      '| view.export | viewId, optional width and height in pixels (default 1400 × 1000) |',
      '| page.export | pageId, optional format (pdf by default, or png) and dpi (default 150) |',
      '', 'Poll .agents/results/<uuid>.json for status. Retry an empty read while Archbook publishes the first result. The result contains schemaVersion, requestId, timestamps, completed results, and an error with a zero-based operationIndex when applicable. Build results include diagnostics and timings. Export results list project-relative artifacts. Exports can replace earlier artifacts beside the owning descriptor.',
      'A running result is provisional. A final result is succeeded, failed, or interrupted. A failed operation stops the batch, and earlier operations may already have written outputs. Inspect the result and any existing artifacts before retrying with a new UUID. If a request has no result, check that Archbook has the folder open and has write access.',
      'If a workspace draft conflicts with a disk edit, resolve the conflict in Archbook before retrying operations that use that file. If an export reports stale geometry, explicitly rebuild its model inputs first. Linked views and pages use the saved definitions.',
    ].join('\n') + '\n',
  };
}

// Fingerprints of the previous generated templates, with the version and URL normalized.
const legacyTemplates = {
  [skillPath]: 'c76802ec2edca7c89fb8827e7ac63e91440a1b016b9ad3fdb2a0772ccd3da5d3',
  [contractsPath]: 'f558f83be9b059c5c87a41b39a8cb7e63f613373681ba7f40edcb66508ebe13a',
  [skillRoot + 'scripts/setup.mjs']: '9b45ede64fa310244dfe7a94cba6cbaca4866cf23a94c36eb0e423fbaca03b40',
  [skillRoot + 'scripts/run.mjs']: '2a8387a2cf800971e83ab6d4e099274b447088216f68ab0c9dbf63d886135a7a',
};

const previousTemplates = {
  [skillPath]: '765b8bb922f6dda3fc708ade0f83c182b968835cab6843eaa7152515588fe0eb',
  [contractsPath]: '592071c0647659a4e12e77b9e14c6fedcd78b8413c9a34efa727031ff49968e2',
  [requestsPath]: 'c04dfebfb72482eccd812b04505f2e9d166e61b9d990d12b9d3253c2e5937848',
};

const normalize = (text) => text.replace(/\r\n/g, '\n');

async function isLegacy(path, text) {
  const expected = previousTemplates[path] ?? legacyTemplates[path];
  if (!expected) return false;
  const version = /(?:runtime |version !== ")(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/.exec(text)?.[1];
  const normalized = text.replace(/\]\([^\n)]+\/downloads\/archbook-runtime-[^\n)]+\.zip\)/, '](ARCHBOOK_GENERATED_URL)');
  const template = version ? normalized.replaceAll(version, 'ARCHBOOK_GENERATED_VERSION') : normalized;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(template)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('') === expected;
}

export async function updateProjectSkill(files, save, remove) {
  const generated = projectSkillFiles();
  const customized = [];
  const read = (path) => files.readText(path).catch((error) => {
    if (error.name !== 'NotFoundError') throw error;
  });
  for (const [path, content] of Object.entries(generated)) {
    const previous = await read(path);
    if (previous === undefined) {
      await save(path, undefined, content);
    } else if (normalize(previous) === content) {
      continue;
    } else if (path === 'AGENTS.md' || path === '.gitignore') {
      const present = path === 'AGENTS.md' ? previous.includes(skillPath) : content.trim().split('\n').every((line) => normalize(previous).split('\n').includes(line));
      if (!present) {
        const suffix = path === 'AGENTS.md' ? 'Read ' + guidanceLink + ' for Archbook projects and requests.\n' : content;
        await save(path, previous, previous + '\n\n' + suffix);
      }
    } else if (await isLegacy(path, normalize(previous))) {
      await save(path, previous, content);
    } else {
      customized.push(path);
    }
  }
  if (customized.includes(skillPath)) return customized;
  for (const path of Object.keys(legacyTemplates).filter((path) => !Object.hasOwn(generated, path))) {
    const previous = await read(path);
    if (previous !== undefined && await isLegacy(path, normalize(previous))) await remove(path, previous);
  }
  return customized;
}

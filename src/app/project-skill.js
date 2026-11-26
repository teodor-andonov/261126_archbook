const skillRoot = '.agents/skills/archbook/';

export function projectSkillFiles(version, runtimeUrl) {
  const versionCheck = `if (version !== ${JSON.stringify(version)}) throw new Error('Expected Archbook runtime ${version}, received ' + version);`;
  return {
    'AGENTS.md': '# Project instructions\n\nRead [.agents/skills/archbook/SKILL.md](.agents/skills/archbook/SKILL.md) for the project files and Archbook commands.\n',
    '.gitignore': '/.archbook/\n',
    [skillRoot + 'SKILL.md']: [
      '---', 'name: archbook', 'description: Build, inspect and present this file-first Archbook project.', '---', '',
      '# Archbook', '',
      'Read references/contracts.md for source formats.',
      'Download the [Archbook runtime ' + version + '](' + runtimeUrl + ').',
      'Extract it into .archbook/runtime so that .archbook/runtime/runtime.json exists. Run node .agents/skills/archbook/scripts/setup.mjs from the project folder to verify the runtime.',
      'Use Node 22.18 or newer. Visual exports also use Chromium. Set ARCHBOOK_CHROMIUM to its executable path if it is unavailable through Playwright.',
      'To install Playwright Chromium, run node .archbook/runtime/node_modules/playwright/cli.js install chromium.',
      'Only build trusted project code. Opening or inspecting the project does not execute model code.',
      'Use model.rebuild with a model ID to build it and any missing or stale inputs. Use model.buildAll for all packages in dependency order.',
      'Use a single batch for an explicit rebuild and any dependent inspection/export. Plain Export never builds implicitly.',
    ].join('\n') + '\n',
    [skillRoot + 'scripts/setup.mjs']: [
      "import { readFile, access } from 'node:fs/promises';",
      "const runtime = new URL('../../../../.archbook/runtime/', import.meta.url);",
      "const { version, entry } = JSON.parse(await readFile(new URL('runtime.json', runtime), 'utf8'));",
      versionCheck,
      "await access(new URL(entry, runtime));",
      "console.log(JSON.stringify({ version, ready: true }));",
    ].join('\n') + '\n',
    [skillRoot + 'scripts/run.mjs']: [
      "import { readFile } from 'node:fs/promises';",
      "const runtime = new URL('../../../../.archbook/runtime/', import.meta.url);",
      "const { version, entry } = JSON.parse(await readFile(new URL('runtime.json', runtime), 'utf8'));",
      versionCheck,
      "const { main } = await import(new URL(entry, runtime));",
      "await main(process.argv.slice(2));",
    ].join('\n') + '\n',
    [skillRoot + 'references/contracts.md']: [
      '# Project contracts', '',
      'project.json declares schemaVersion, id, name, units and upAxis. Model packages under models/ contain model.json with a stable id, name, engine, entry or file, and optional parameters, assignments, controls, editable fields and named inputs.',
      'A JavaScript model exports build({ cad, parameters, assignments, inputs }) and returns records with stable IDs, optional shape, typed attributes, relationships and source provenance. A relative module import includes its .js extension. Inputs provide public records and exact STEP-derived geometry keyed by source object ID.',
      'A Rhino descriptor may declare companions, a map of Rhino object GUIDs to relative STEP files. STEP geometry must use compatible project coordinates. Set inputGeometry by input slot to restrict which native objects are imported downstream.',
      'Saved .view.json files under media/views/ declare model IDs, camera, style, filters, analysis and annotations. Give new annotations stable IDs and use project-space coordinates for positions and endpoints. Older annotations without IDs are supported. .page.json files under media/pages/ hold units, dimensions and positioned text, image, shape and view-reference elements.',
      'Output paths are project-relative. The build result is held in memory. To build and inspect in one process:',
      '',
      '    node .agents/skills/archbook/scripts/run.mjs batch --stdin',
      '',
      'Commands include project.inspect, model.rebuild, model.buildAll, model.inspect, model.export, view.export and page.export. Run help to see arguments.',
    ].join('\n') + '\n',
  };
}

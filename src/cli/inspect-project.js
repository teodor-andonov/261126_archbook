import { discoverProject } from '../tools/project/discover.js';
import { nodeProjectFiles } from './node-project-files.js';

const [root, ...extra] = process.argv.slice(2);

if (!root || extra.length) {
  console.error('Usage: node src/cli/inspect-project.js <project-folder>');
  process.exitCode = 2;
} else {
  try {
    const result = await discoverProject(nodeProjectFiles(root));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.diagnostics.length ? 1 : 0;
  } catch (error) {
    console.error(JSON.stringify({ code: 'project-access-failed', message: error.message }));
    process.exitCode = 1;
  }
}

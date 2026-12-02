import * as cad from '@classcad/smlibwasm';
import { exportRhino } from '../src/tools/model/rhino-export.js';
import { rhinoModule } from '../src/tools/model/engines.js';
import { nodeProjectFiles } from './support/node-project-files.js';
import { writeJSON } from '../src/tools/project/files.js';

const root = process.argv[2];
if (!root) throw new Error('Usage: node scripts/generate-fixture.js <demo-folder>');
const files = nodeProjectFiles(root);
const points = [0, 100, 200].map((x, i) => [0, 150].map((y) => [x, y, i === 1 ? 22 : 0]));
const shell = cad.nurbsSurface(points);
const outline = cad.Circle(15).translate([100, 75, 50]);
const trimmed = shell.trim(shell.project(outline.edges()[0], [0, 0, -1]), [10, 10, 0]);
const step = cad.toStep([trimmed]);
const data = await exportRhino([{ step, record: {
  id: 'canopy-surface', modelId: 'reference', name: 'Curved canopy reference',
  attributes: { material: 'aluminium', trim: 'opening', source: 'synthetic' },
} }], 'mm', 'Z');
const rhino = await rhinoModule();
const document = rhino.File3dm.fromByteArray(data);
const source = [...document.objects][0];
const guid = String(source.attributes.objectId);
const attributes = new rhino.ObjectAttributes();
attributes.name = 'Canopy setting-out line';
attributes.setUserString('role', 'grid');
document.objects.addLine(rhino.Point3d.create(0, 75, 0), rhino.Point3d.create(200, 75, 0), attributes);
await files.write('models/reference/source/canopy.3dm', document.toByteArray());
await files.write('models/reference/output/canopy.step', step);
await writeJSON(files, 'models/reference/model.json', {
  schemaVersion: 1, id: 'reference', name: 'Canopy reference', engine: 'rhino',
  file: 'source/canopy.3dm', companions: { [guid]: 'output/canopy.step' },
});
await writeJSON(files, 'models/canopy/model.json', {
  schemaVersion: 1, id: 'canopy', name: 'Canopy study', engine: 'smlib',
  entry: 'source/main.js', parameters: 'parameters.json', assignments: 'source/assignments.json',
  inputs: { reference: 'reference' }, inputGeometry: { reference: [guid] },
  controls: [{ id: 'depth', label: 'Support depth', type: 'number', min: 10, max: 80, units: 'mm' }],
  scopes: [{ id: 'supports', label: 'Supports only' }],
  editable: [{ id: 'finish', label: 'Finish', type: 'enum', options: ['anodised', 'painted'] }],
});
await writeJSON(files, 'project.json', { schemaVersion: 1, id: 'canopy-review', name: 'Canopy Study', units: 'mm', upAxis: 'Z' });
console.log('Review reference created with Rhino object ID ' + guid);

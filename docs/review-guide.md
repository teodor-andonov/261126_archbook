# Archbook 01 review

## Start the app

Open [Archbook on GitHub Pages](https://teodor-andonov.github.io/261126_archbook/) in desktop Chrome or Edge. To try a local build, run `npm run build` and `npm run preview` and open `http://127.0.0.1:4387/`. Install Archbook from the browser's app menu if you want a standalone window.

Choose **Copy sample project to an empty folder** in Commands to create a separate working copy of Canopy Study. Press **Ctrl+Shift+P** to find commands and panels. Hover over the icon buttons for their names. Use **Editor** in the top strip, then **Open file**, or double-click `models/canopy/main.js` in Project Explorer. Right-click an Explorer entry for move, duplicate or delete. Hover over a panel tab for its close button.

## Walk through the sample

1. Open **Model Controls**. Choose **Canopy study** and use **With dependencies**. Approve running the included synthetic model source. This loads the 3DM reference and its declared STEP companion and builds the SMLib model.
2. Choose **Edge frame**, then **Rebuild** to run Replicad. For both models, open **Export model** and try **Export STEP** and **Export 3DM**. The combined STEP uses named objects. The sidecar contains the typed records and links to individually keyed STEP geometry. The 3DM stores object data in Rhino User Text.
3. In **Object Explorer**, select **Support 2** and inspect it in **Inspector**. Change **Finish**, use **Assign**, then rebuild Canopy study. The assignment is saved under its stable object ID. Inspect the grouped area result as well; it has properties and a source relationship without geometry.
4. Activate **Canopy overview** in the Viewer. Use **Open saved view** to edit camera, visibility, style and diagram settings. Choose **Save** before exporting. The review sample includes a plan and a perspective view with camera, labels and finish colours.
5. Open the saved **Canopy Study** page. Select the page in Project Explorer or click blank space on the sheet to inspect page properties. Select an element on the sheet to edit it in Inspector. Move or resize an element on the canvas, then save and export PNG or PDF from the Page Editor toolbar. The source remains a readable page definition under `media/pages/`. Outputs appear in the project `outputs/` folder.
6. For the downstream exact operation, choose **Clearance study** and **With dependencies**. It intersects an exported support with a clearance zone and publishes the overlap volume.

The review fixture uses millimetres and Z-up. Project-specific Arena algorithms and USD exports are deferred. The 3DM converter currently covers the fixture's planar and nonperiodic NURBS BReps. Unsupported analytic surfaces, degenerate edges or topology failures produce a diagnostic. A reference lacking a saved mesh can be previewed using its declared STEP companion.

## Independent execution

Open the runtime download link in your project's `.agents/skills/archbook/SKILL.md`. Extract the versioned ZIP directly into the project's `.archbook/runtime/` so that `.archbook/runtime/runtime.json` exists. For projects created in local preview, keep the preview server running while downloading or use the ZIP from `dist/downloads/`.

Use Node 22.18 or newer. Visual exports require Chromium. On Windows the runner checks common Chrome and Edge install locations. Set `ARCHBOOK_CHROMIUM` to a browser executable or run `node .archbook/runtime/node_modules/playwright/cli.js install chromium`.

From the project folder in PowerShell:

```powershell
node .agents/skills/archbook/scripts/setup.mjs
node .agents/skills/archbook/scripts/run.mjs project.inspect
$batch = '[["model.rebuildDependencies","canopy"],["model.rebuild","frame"],["model.inspect","canopy"],["view.export","overview",1400,1000],["page.export","study","pdf",150]]'
$batch | node .agents/skills/archbook/scripts/run.mjs batch --stdin
```

The agent runtime reads the same model sources and uses the same presentation renderer through its own Chromium process. A build is retained only within its process, so include any build required for a later inspection or export in the batch.

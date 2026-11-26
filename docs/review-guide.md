# Archbook 01 review

## Start the app

Open [Archbook on GitHub Pages](https://teodor-andonov.github.io/261126_archbook/) in desktop Chrome or Edge. To try a local build, run `npm run build` and `npm run preview` and open `http://127.0.0.1:4387/`. Install Archbook from the browser's app menu if you want a standalone window.

Choose **Copy sample project to an empty folder** in Commands to create a separate working copy of Canopy Study. Press **Ctrl+Shift+P** to open the Commands popup. **Open Commands** docks the palette as a tab. **Open** focuses a panel’s existing tab or adds it to the active group. Use a group’s three-dot menu to open a panel, maximise or restore, or close the group. Drag a tab to reorder or move it. With a tab focused, use **Alt+Left** or **Alt+Right** to reorder.

Hover over icon buttons for their names. Open **Text Editor** and choose **Open file**, or double-click `models/canopy/main.js` in Project Explorer. Text Editor opens one file at a time. Edits autosave after a brief pause. If the file changed on disk, the draft stays open and its status reports the conflict. Use **Use light theme**, **Use dark theme**, or **Use system theme** in Commands.

## Walk through the sample

1. Open **Parametric Models**. Choose **Canopy study** and use **Rebuild**. Approve running the included synthetic model source. Rebuild loads the required 3DM reference and its declared STEP companion before building the SMLib model.
2. Choose **Edge frame**, then **Rebuild** to run Replicad. For both models, open **Export model** and try **Export STEP** and **Export 3DM**. The combined STEP uses named objects. The sidecar contains the typed records and links to individually keyed STEP geometry. The 3DM stores object data in Rhino User Text.
3. In **Object Explorer**, select **Support 2** and inspect it in **Inspector**. Change **Finish**, then rebuild Canopy study. The assignment autosaves under the object’s stable ID. Inspect the area check for its properties and source relationship.
4. Activate **Canopy overview** in **Model Editor** to explore the geometry. Use **Open saved view** to author the composition in **View Editor**. Orbit, pan, or zoom to update the saved camera. Edit projection, visibility, and appearance in Inspector. Use the View Editor toolbar to place labels, points, lines, and arrows. Select one on the canvas to edit it in Inspector. Export PNG from the toolbar.
5. Open the saved **Canopy Study** page. Select the page in Project Explorer or click blank space on the sheet to inspect page properties. Select an element on the sheet to edit it in Inspector. Drag or resize an element to update its layout. Changes autosave, and the Page Editor toolbar exports PNG or PDF. The editable file lives under `media/pages/`, and exported files appear under `outputs/`.
6. Choose **Clearance study** and **Rebuild** to intersect a support with a clearance zone and evaluate the overlap volume. Use **Build All** to build every package in dependency order.

The review fixture uses millimetres and Z-up. Project-specific Arena algorithms and USD exports are deferred. The 3DM converter currently covers the fixture's planar and nonperiodic NURBS BReps. Unsupported analytic surfaces, degenerate edges or topology failures produce a diagnostic. A reference lacking a saved mesh can be previewed using its declared STEP companion.

## Independent execution

Open the runtime download link in your project's `.agents/skills/archbook/SKILL.md`. Extract the versioned ZIP directly into the project's `.archbook/runtime/` so that `.archbook/runtime/runtime.json` exists. For projects created in local preview, keep the preview server running while downloading or use the ZIP from `dist/downloads/`.

Use Node 22.18 or newer. Visual exports require Chromium. On Windows the runner checks common Chrome and Edge install locations. Set `ARCHBOOK_CHROMIUM` to a browser executable or run `node .archbook/runtime/node_modules/playwright/cli.js install chromium`.

From the project folder in PowerShell:

```powershell
node .agents/skills/archbook/scripts/setup.mjs
node .agents/skills/archbook/scripts/run.mjs project.inspect
$batch = '[["model.buildAll"],["model.inspect","canopy"],["view.export","overview",1400,1000],["page.export","study","pdf",150]]'
$batch | node .agents/skills/archbook/scripts/run.mjs batch --stdin
```

The agent runtime reads the same model sources and uses the same presentation renderer through its own Chromium process. A build is retained only within its process, so include any build required for a later inspection or export in the batch.

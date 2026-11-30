# Archbook 01 — Prototype Brief

> Archived source document. Retained as historical evidence; see [current architecture](../ARCHITECTURE.md) and [Prototype 01 evaluation](../specs/001-initial-prototype.md) for reconciliation. Operational and dependency references are retained as of their recorded revision.

**Version:** 0.1 · 26 November 2026  
**Status:** Initial implementation brief, pending review  
**Companion:** [Archbook — Application Definition](261126_application-definition.md)

## 1. Objective

Build the first integrated Archbook prototype: a local-first, browser-only PWA supporting a complete computational design-to-presentation workflow within an independently stored architectural project.

The prototype should enable a designer and an external coding agent to work on the same project sources: reference existing CAD geometry, develop independent computational models, edit parameters and manual assignments, inspect the results, compose model views and diagrams, create presentation pages and explicitly export the resulting deliverables.

The first real application is the Arena façade workflow. Use it to validate the general architecture, not to hardcode a façade-specific application. Archbook should replace the relevant Grasshopper and Rhino computational, inspection and presentation workflow, while leaving direct geometry modelling to external Rhino. It is not expected to replace every command in either application.

**Development strategy:** preserve the breadth of the complete workflow and limit the initial depth of individual capabilities. Do not reduce Archbook 01 to an isolated viewer, modeller or docking demonstration.

## 2. Scope and technology

| Area | Initial decision |
|---|---|
| Human-facing application | Browser-only, installable PWA; desktop Chromium as the initial target. |
| Project storage | User-authorised local folder, using File System Access APIs; no remote application backend. |
| Application source | JavaScript and ordinary web technologies; vanilla HTML/CSS/JS where practical. |
| Build/development | Vite or the existing Testlab-compatible build approach. A development/static server is not a product backend. |
| Primary authoring engine | SMLib WASM (`@classcad/smlibwasm`, subject to the integration and distribution checks in Section 13). |
| Secondary authoring engine | Replicad / OpenCascade WASM. |
| External geometry source | Rhino `.3dm`, initially through an appropriate browser-compatible reader such as rhino3dm.js. |
| 3D presentation | Three.js or the compatible viewer implementation validated in the existing prototypes. |
| Computation | Worker-based execution for expensive modelling and tessellation where practical. |
| Agent execution | Project-level Archbook skill, first-use setup and a compatible independently executable runtime. Node.js and automated Chromium/Playwright where required. |
| Views | Declarative JSON; interactive 3D presentation, annotations, diagram geometry and raster image export. |
| Pages | General fixed-size composition document; initially architectural presentation sheets, PNG and PDF output. |
| Deployment | Static PWA deployment through the established repository workflow; no production server required. |

Use the existing Arena, Replicad Studio, USD Parametric CAD, USD Viewer and Modular Studio implementations as references. Reuse proven ideas and code where appropriate, but do not require direct copying or merging of prototype codebases. In particular, reference Modular Studio for docking and snapping behaviour and implement the cleanest version for Archbook.

Do not migrate the previous Python/build123d Arena models or implement Python execution in the browser. Develop new JavaScript examples and, when the relevant input geometry is available, translate the architectural workflow rather than porting the old prototype infrastructure.

## 3. Repository and project separation

Maintain the Archbook application repository independently from architectural project repositories. A user who installs the PWA should not need the application source checkout, Node.js or a development environment to use the ordinary graphical application.

Illustrative application structure:

```text
archbook/
    src/
        core/
        tools/
            project/
            model/
            object/
            rhino/
            smlib/
            replicad/
            conversion/
            viewer/
            view/
            page/
            editor/
            console/
        app/
        cli/
    skills/
        archbook/
            SKILL.md
            scripts/
            references/
    tests/
    examples/
    docs/
    AGENTS.md
```

This is a starting arrangement, not a mandatory one-directory-per-capability rule. Combine tightly coupled responsibilities where doing so is cleaner. Keep reusable computational functions independent of DOM, docking and UI code. The browser and command-line entry points should share tool implementations and schemas.

An architectural project has a different structure:

```text
project/
    project.json
    AGENTS.md
    .agents/
        skills/
            archbook/
                SKILL.md
                scripts/
                references/
    .archbook/                  # optional ignored local runtime support
    models/
        envelope/
            model.json
            geometry.3dm
        facade/
            model.json
            main.js
            subdivision.js
            parameters.json
            assignments.json
        canopy/
            model.json
            main.js
    media/
        views/
        pages/
        assets/
    documents/
    references/
    outputs/
```

The root descriptor should contain minimal project identity, schema version and relevant project-wide conventions, not a second authoritative listing of all project files. Create project/model IDs once and preserve them across rename and move operations. All recognised documents should have discoverable types and identities. Use recognisable extensions/suffixes or descriptors; the exact schema can be finalised during the first implementation increment.

Model packages are organised by design, not engine. Each package describes its engine/source, entry point, input references and supported authored information. Allow nesting for packages and studies. A folder move must not break references by identity, although ordinary relative file imports may require updates. Duplicate Model assigns a new model ID and preserves the original model and its view references. Detect manually introduced duplicate IDs.

Project creation writes the initial structure and agent guidance/skill. Open Project discovers resources. Project Explorer displays the actual filesystem; no separately maintained virtual hierarchy or mandatory resource registration list.

Use a filesystem abstraction to allow the same project operations to be backed by the browser's permission-granted directory handle, a Node filesystem and a disposable test fixture. The user must be able to open a folder and read/write within the granted permissions. Handle permission loss and unsupported browsers clearly. No IndexedDB project database; browser storage, if used, is limited to disposable UI preferences, permission handles and offline application assets rather than authoritative project data.

## 4. Application architecture

Apply the six concepts from the Application Definition: Core, Tool, Data type, Command, Panel and Context. The project is persistent files, not a seventh software subsystem to invent.

### 4.1 Core requirements

- Exactly one shared context per workspace, supporting multiple loaded models, resources and panels.
- Minimal registration of tools, shared data types, named commands and panel types.
- State subscriptions so panels react to common information and selection without direct panel-to-panel wiring.
- Filesystem abstraction, workspace lifecycle, docking/popup host and command execution infrastructure.
- Static tool registration and simple explicit dependencies; no marketplace, dynamic plugin platform or visual app-level wiring.

Use simple module contracts. A data type registry should expose only the information needed for identification, validation and relevant operations; avoid creating a general-purpose type system. Do not make core import individual geometry engines, architectural schemas or renderers. Avoid unnecessary abstractions around ordinary functions.

### 4.2 Initial tool responsibilities

These are capability boundaries; implementation modules can be grouped sensibly.

| Tool | Provides | Panel contributions |
|---|---|---|
| Project | Project discovery, resource/file operations, descriptors, skill creation | Project Explorer |
| Model | Model contract, runtime registry, dependency resolution, parameter and evaluation lifecycle | Model Controls |
| Object | Object references, search, selection, property queries, assignments and relationship navigation | Object Explorer, Inspector (may accept contributions from other tools) |
| Rhino | Read `.3dm`, extract object information and geometry, expose model capabilities | None required |
| SMLib | Native computation, adapter, tessellation and supported exports | None required |
| Replicad | Native computation, adapter, tessellation and supported exports | None required |
| Conversion | Explicit geometry and file-format conversions with capability checks | None required |
| Viewer | Shared display representation, scene interaction and object picking | Viewer |
| View | View schema, scene composition, styling, annotations, image rendering | View Editor |
| Page | Page schema, positioned content, view references, layout and output | Page Editor |
| Editor | Text/code authoring, file changes, diagnostics integration | Editor |
| Console | Build messages, operation status, diagnostics and timings | Console |
| Core | Command discovery and invocation, panel presentation | Commands |

A tool can contribute functionality and/or commands and/or panels and/or data types. A panel can use multiple tools. Do not create engine-specific panels for capabilities adequately served by common controls.

### 4.3 Command contract

All meaningful operations should be registered commands, discoverable through the Commands panel. Give each command an ID, label, defined argument contract, execution function and useful error/result. Optional shortcut and availability metadata are sufficient. Use the same operation behind buttons, keyboard shortcuts, context actions and programmatic invocation. UI-only commands need not be exposed in the CLI.

Illustrative command inventory (names/IDs may be refined consistently):

| Domain | Commands |
|---|---|
| Project | Create Project, Open Project, Refresh Project, Close Project, create/rename/move/duplicate/delete resource, reveal/open supported resource |
| Model | Create Model, Duplicate Model, Load Model, Rebuild, Rebuild with Dependencies, Cancel, Export Model |
| Parameters | Edit/Save parameter values, Reload parameters, configure build scope/preview quality |
| Objects | Select, Clear Selection, Filter, Isolate, Show/Hide, Frame Selection, Set/Clear Assignment, navigate relationship or provenance |
| View | Create, Open, Duplicate, Save, capture camera/visibility, edit filters/style, add/edit/remove annotation and view geometry, Render/Export View |
| Page | Create, Open, Duplicate, Save, add/edit/remove/reorder element, render and export page |
| Editor | Open file, Save file, Reload file |
| Workspace | Open/Popup each registered panel, close panel, maximise/restore, cycle tabs |
| Agent support | Obtain/update compatible project skill when explicitly requested; execute supported project/computational commands independently |

Do not add separate Rebuild and Remesh/Preview commands. Rebuild is the single compute-and-preview command. Keep export explicit and separate.

## 5. Common model information and adapters

### 5.1 Source package

Each model has a local descriptor. For example:

```json
{
  "schemaVersion": 1,
  "id": "facade",
  "name": "Facade subdivision",
  "engine": "smlib",
  "entry": "main.js",
  "parameters": "parameters.json",
  "assignments": "assignments.json",
  "inputs": {
    "envelope": "base-envelope",
    "grid": "structural-grid"
  }
}
```

A Rhino package may declare `engine`/source type `rhino` and a `file` instead of a computational entry point. Use a common description for capabilities and named input references. Source files remain independently understandable and the model's computational rules are not mixed with panel code.

Expose typed parameter descriptions (number/integer, boolean, enum, text; labels, units, optional ranges). Validation belongs to the model. Parameters are readable authored data. Assignments are explicit model-owned source data; the generic UI uses the model's declared editable fields and update contract.

The actual adapter API should be defined early and shared by the browser and agent runtime. Begin with capabilities analogous to Arena: describe without building, validate, load/build, publish object records, create/update display representation and export. The precise shape should follow the implementation rather than introduce a required base class or heavy framework.

Support multi-file JavaScript definitions and relative imports within model folders. Establish a browser/Node-compatible source loader and clearly define how approved engine dependencies resolve. Do not assume arbitrary local filesystem imports work inside a PWA or that Node-specific modules are available in a browser.

### 5.2 Runtime contracts

Define small shared types for Project Resource, Model, Object Record, Object Reference, Display Geometry, Selection, View, Page and build status. Add types for additional capabilities when needed.

An illustrative published object record:

```json
{
  "modelId": "facade",
  "id": "panel-042",
  "name": "Panel 042",
  "type": "facade-cell",
  "role": "result",
  "layer": "Panels",
  "groups": ["East"],
  "attributes": {
    "widthMm": 1420,
    "heightMm": 3500,
    "oversized": false,
    "moduleType": "glazed"
  },
  "relationships": {
    "hostedOn": [{"modelId": "base-envelope", "id": "surface-01"}],
    "parentBay": [{"modelId": "facade", "id": "bay-07"}]
  },
  "provenance": {"file": "subdivision.js", "function": "buildCells"}
}
```

This is a data-contract example, not an imposed architectural object schema. Geometry and display records may be associated separately with the object reference. Maintain typed attributes, meaningful relationships, optional provenance and optional geometry. Objects without geometry remain inspectable. Use model-local stable IDs, not transient array indices. Distinguish calculated values from editable authored values. Imported Rhino object GUIDs are appropriate source identities where available.

Retain native geometry within its engine/worker as necessary; expose appropriate handles and operations to computational consumers. The common scene should consume display meshes/lines/points with object identity and material/style information. Do not serialize a full USD/STEP/3DM file just to pass a preview from computation to the Viewer. Use transferable buffers and appropriate batching when beneficial. An opaque handle is only valid within its owning runtime; cross-worker or cross-engine transfer needs an explicit supported strategy.

### 5.3 Multiple models and dependencies

Load multiple models into the same project and scene. Keep their identities, coordinates and source packages independent. Establish consistent units and coordinate conventions, with explicit import conversions when necessary. Arena's millimetres and Z-up are suitable test defaults; the project should declare conventions rather than assume every future project uses the same values.

Computational models declare named input models. They can query published records and consume compatible native geometry. Provide explicit conversion capabilities for incompatible engines; do not assume a common display mesh is a valid exact computational input.

Publish meaningful intermediate objects as well as final objects: grids, curves, bays, cells, classifications, measurements and other model-defined stages. A definition may contain multiple source modules; create separate models only when useful as independently executable design packages. A visual computational graph is not needed for this prototype.

### 5.4 Rebuild lifecycle

1. Open discovers model descriptions and static references. Computational models are initially unevaluated; opening a project must not run all models implicitly.
2. Rebuild determines whether native geometry is missing/stale or whether only preview settings need updating. It computes geometry if necessary, otherwise reuses the retained valid native result, and updates the preview as required.
3. Rebuild with Dependencies resolves the required upstream models and evaluates them in dependency order before the target. Reject cycles and unresolved inputs with clear diagnostics. Ordinary Rebuild reports stale/missing required inputs rather than silently executing them.
4. Cancel cooperatively stops or retires the active worker. Reject obsolete results. A failed/cancelled computation must not replace the last valid result with incomplete data.
5. Export writes the requested evaluated representation, without secretly rebuilding. Block missing/stale results and provide a clear next action.

Track source, input, parameter, assignment and preview-setting changes sufficiently to detect stale results. Keep a previous result visible and labelled stale when useful. No automatic persistence of generated model results or persistent geometry cache. Detect external changes on refresh/focus or suitable polling; preserve dirty drafts and report conflicts. Separate authoring persistence from generation. Provide an explicit Save action for parameter/assignment drafts, or an equally clear persistence contract; this is a proposed UI convention to confirm during implementation.

Allow opt-in automatic rebuild using the same command if useful. Manual is the default. A force reevaluation option may be provided for testing/non-deterministic inputs without introducing a separate public remesh command.

## 6. Geometry capabilities

### 6.1 Rhino

- Load local `.3dm` references, preserving supported object identities, layers/groups, metadata, units and transforms.
- Display available meshes, points and curves; handle absent saved display meshes through appropriate supported tessellation or a clear diagnostic.
- Make precise Rhino input geometry available to computational models via the required converter, especially 3DM to SMLib.
- Detect unsupported or invalid geometry. Do not claim exact conversion when only a mesh or untrimmed approximation is available.
- External Rhino remains the direct modelling and input authoring tool. Editing the geometry itself in Archbook and a full Rhino attribute round trip are not in scope.

### 6.2 SMLib and Replicad

- Support new computational model packages for both engines, with common model loading, parameters, execution, object publication and preview.
- SMLib is primary for the Arena workflow. Replicad is a secondary supported authoring route, not another standalone studio.
- Preserve native precision and geometry separately from preview tessellation. Provide progress, errors, timings and cancellation/retirement for expensive operations.
- Verify support for the geometry operations needed by the actual façade input and subdivision workflow. Do not promise a full modelling command catalogue or implement a geometry kernel.

### 6.3 Conversion and outputs

Prioritise exact 3DM → SMLib input conversion. Additional inter-engine conversions should be capability-based, implemented where needed and verified. Do not require a complete all-to-all matrix before the integrated workflow is useful.

Target export formats are USD-BRep, STEP (with structured object data sidecar when appropriate) and precise 3DM where supported. Publish a tested per-engine format/capability matrix. Mesh output must be clearly identified as mesh output; it is not a substitute for required precise NURBS/BRep export. Preserve IDs, attributes and object associations where the format permits, and report information loss. Generated outputs are written on demand under outputs/ or a user-selected destination, with no automatic registration as new model sources.

The critical proof is trimmed NURBS input conversion and usable downstream geometry, not successful display of a simple box. Validate tolerance, trimming, topology, units, orientation and downstream operations using representative inputs.

## 7. Human interface

### 7.1 Panel system

All ten initial panels are dockable. Each registered panel automatically receives an Open and Popup command.

- **Open Panel X:** add or focus a docked panel; rearrange and resize it, dock into a gap or existing tab group, maximise and restore.
- **Popup Panel X:** temporarily present the same panel centred over the workspace. Clicking outside or pressing Escape dismisses it. No hover activation, permanent floating-window system or separate panel implementation.

The Commands panel follows the same rules. Its popup presentation functions as the command palette. Support an explicit keyboard shortcut to invoke it. Respect typing, focus and text editing: Tab cycles the active docked group's panels and Space maximises/restores the active box only when appropriate, not while entering text or when a focused control consumes the key. Preserve normal accessibility and editing behaviour.

Use Modular Studio's docking behaviour as a reference, not as a mandatory code transplant. Keep snap feedback minimal: highlight a target gap or existing tab group. Closing a panel must not delete project data. Allow multiple instances when meaningful. Keep layout and resource state distinct.

Use a minimal, utilitarian interface. Avoid redundant buttons when the command palette, shortcuts and contextual operations are sufficient. Show version and commit/build identifier in the application, and retain useful status/diagnostic feedback.

### 7.2 Panel functionality

| Panel | Required initial functionality |
|---|---|
| Project Explorer | Real folder/file hierarchy, recognised resource icons, create/open/rename/move/duplicate operations, file and model navigation. Model folders and view/page files open in their relevant panels. No Files/Resources/Objects modes. |
| Object Explorer | Separate model/object tree, layers/groups/type, search/filter, selection and visibility; able to inspect non-geometric records. |
| Viewer | Multi-model 3D scene, navigation, frame selection, pick/multi-select, show/hide/isolate, visual feedback and saved view activation. Preserve camera through rebuilds unless explicitly changed. |
| Inspector | Context-sensitive identity, typed properties, editable assignments, relationships, provenance and useful multi-selection summaries/bulk edits. Inspect selected resources and page/view elements as appropriate. |
| Editor | Open/edit/save multiple source files, syntax highlighting, keyboard interaction, external changes/conflict handling and code/JSON diagnostics. |
| Model Controls | Choose active model, show engine/input status, parameters, build scope, preview quality, save/reload, Rebuild, Rebuild with Dependencies, Cancel and Export actions. |
| View Editor | Author and save view settings, visibility, filters, styling, annotations and view-specific geometry. Capture current Viewer camera when requested. |
| Page Editor | Fixed-size page canvas, add/select/move/resize/order elements, link views, edit text/images/shapes, save and export. |
| Console | Actionable build/validation/conversion messages, errors, status, counts and separate compute/tessellation/export timings. |
| Commands | Search and invoke registered commands, display available shortcuts and disabled states where useful. |

No mandatory dedicated panels for Rhino, SMLib, Replicad or Conversion. The Inspector includes object editing; Model Controls includes the runner. View Editor and Viewer have distinct responsibilities even though they interact.

### 7.3 Selection and authored assignments

Selection is a shared runtime data type. Selecting one or multiple objects in the Viewer or Object Explorer updates the same selection and drives the Inspector. Relationship and provenance navigation can select a related object or open the appropriate source file.

Provide a concrete manual authoring workflow: select façade cells, assign a model-defined property such as module type, persist that assignment as readable source data, rebuild, and inspect the changed result. The same data must be editable by an agent. Support bulk assignment.

The application supplies the generic authoring UI and storage/update contract. The computational definition supplies the assignment interpretation and reconciliation after changes. Test missing or ambiguous IDs after a changed subdivision. Do not silently retarget assignments using list indices. A universal spatial/topological reconciliation framework is out of scope.

## 8. Views and model diagrams

Aim for the useful presentation breadth already established in Arena, not a bare camera-saving viewer. Use the Arena view implementation and existing JSON examples as references where available.

A saved View is a readable JSON resource with its own ID and name, model references and declarative presentation settings. It is independent of the transient viewport. Required capabilities:

- Perspective and orthographic camera, named views, camera capture and restore, standard useful orientations.
- Multi-model composition, visibility, isolation, property/type/group filters.
- Appearance: background, surface/edge styling, colour, transparency, relevant material/white/clay/random-colour modes where available, line appearance.
- Analysis colouring by typed attribute, highlights and legends.
- Labels, text, leaders and diagrammatic lines/curves/points/arrows or other supported view-specific geometry. Support object-associated labels as well as manually placed diagram elements; preserve their explicit source/anchor information.
- Save, duplicate, activate, edit and render a view. Image capture must reflect the saved view definition, not accidentally depend on transient selection or visibility overrides.
- Render to PNG at requested dimensions suitable for placement in a page; keep camera/aspect behaviour predictable.

View-specific diagram elements are authored presentation data, not changes to the underlying design. A view should be capable of referring to several models. Do not introduce view-specific copies of model geometry unnecessarily.

Live views only for now. Snapshot deliverables are exported images/PDFs; independent design studies can use duplicated model packages. No built-in historical view revision system.

Postpone accurate vector model projection, precise hidden-line removal, geometric section extraction and full architectural drafting. Simple visual clipping may be retained if already practical, but is not a requirement for accurate section drawings. The prototype still must support meaningful model diagrams and annotation, not postpone those capabilities with the advanced drawing pipeline.

## 9. Pages and output

Implement a general Page data type and Page Editor, initially used for single architectural presentation sheets.

The source page document should be readable structured data and independent of its rendered output. An initial JSON schema is reasonable: page ID, dimensions and units, background and ordered positioned elements. Do not hardcode an architectural title block, drawing number, scale or report structure into the general page type.

Initial element types:

- Text with basic typography and alignment.
- Images linked to project assets.
- Simple graphic shapes/lines.
- Placed live View references, with position, dimensions and defined fit/crop behaviour.

Provide page creation, duplicate, basic edit/select/resize/reorder operations, useful alignment/snapping and save. A placed view resolves its source by ID and renders using the current valid model result. If required models are missing or stale, make that visible and provide the appropriate rebuild operation rather than silently output incorrect information. Export a selected page to PDF and PNG at a defined size/resolution. Raster model view content is acceptable initially; accurate vector CAD linework is not required. Keep text/layout quality appropriate for presentation.

Future multi-page documents, templates, schedules, data-driven elements, reports and presentations should extend this structure. Do not implement a full InDesign/word-processing system or report engine in Archbook 01.

## 10. Agent skill and independent execution

### 10.1 Distribution

The PWA creates the project-level Archbook skill automatically as part of creating a project, following the Agent Skills folder structure. Target `.agents/skills/archbook/` and use a short project `AGENTS.md` to explicitly point agents to the skill, even if their environment does not automatically discover that path.

The skill includes `SKILL.md`, minimal setup and execution scripts, command reference and model/view/page contract documentation. It can also be distributed independently through an `npx skills add ...` workflow when published. The PWA itself does not need to execute npx or install native software. Do not require npm package publication or a global Archbook CLI. Use pinned compatible runtime versions and documented, verifiable download/setup locations. Ignore local runtime/dependency assets in Git by default.

The packaging mechanism behind the skill is an implementation decision to validate: a released executable JS/WASM bundle, source-independent static runtime assets, or another reproducible versioned distribution. The skill is the entry point, not a substitute for those assets. A clean installation must not assume the Archbook development repository is present.

First-use setup checks prerequisites, obtains matching runtime assets and prepares dependencies with the agent's permissions. Node.js and a compatible browser are acceptable initial prerequisites for agent execution; they are not prerequisites for normal PWA use. Make missing prerequisites and network/permission requirements explicit. Do not execute downloaded code or perform system installations without appropriate trust and permissions. Normal project creation should not install a heavy toolchain automatically.

### 10.2 Execution

Provide a shared programmatic command interface and a thin command-line runner. Illustrative commands:

```bash
node .agents/skills/archbook/scripts/run.mjs model.rebuild facade
node .agents/skills/archbook/scripts/run.mjs model.inspect facade
node .agents/skills/archbook/scripts/run.mjs view.export panel-analysis
node .agents/skills/archbook/scripts/run.mjs page.export facade-study
```

Exact CLI syntax is to be implemented and documented. The first and second illustrative commands run in separate processes unless a session is explicitly maintained; runtime geometry is not magically shared between invocations. Support a single-process batch or explicit build-and-inspect/export sequence for commands that depend on retained native geometry. An explicit build option or prerequisite build in such a sequence is acceptable; plain Export must not silently rebuild. Do not introduce a permanent service or disk cache merely to share state between CLI calls.

Computational operations should use the same contracts/functions as the PWA, executing in Node.js where supported. If a necessary operation is browser-only, the runner may use automated Chromium rather than develop a duplicate implementation. Visual commands may launch a headless browser to render saved views and pages, capture an image/PDF and return structured status. The agent may inspect the image and iterate on source definitions. A short-lived static server/controlled local bridge for automated rendering may be used internally, with an isolated test/project filesystem adapter and a clean shutdown. Do not require access to the user's currently open PWA or native folder-picker automation.

Enable machine-readable query/build summaries, useful diagnostics, exit codes and restrained output. An agent should be able to inspect thousands of objects by relevant query or summary rather than ingesting all geometry or verbose logs. Provide a documented sequence for validating and visually checking results.

### 10.3 Agent acceptance workflow

From an independently created project folder, without an Archbook development checkout:

1. Read `AGENTS.md` and skill guidance.
2. Obtain the matching runtime if absent.
3. Inspect and edit a model or parameter/assignment source.
4. Explicitly build the required models and query the result.
5. Author a new declarative saved view with an attribute filter, colouring and labels.
6. Render/export that view and inspect the actual output image.
7. Create or update a page referencing the view and render/export it.
8. Reopen/refresh the project in the PWA and verify the sources and outputs are compatible.

No dedicated AI chat, MCP or agent-specific modelling API is required. Agent permissions, filesystem access and runtime trust remain explicit. A cloud agent may operate on its own clone if project access is authorised; it does not gain access to the user's local folder automatically.

## 11. Practical test projects

Use small, reproducible fixtures before full Arena development.

### 11.1 General integrated fixture

A small synthetic architectural project with:

- One static `.3dm` source containing supported curves/surfaces/solids and object attributes.
- One independent SMLib model consuming declared input geometry and publishing intermediate and final objects.
- One independent Replicad model demonstrating the same common object/preview/control contracts.
- A second dependent computational study consuming published information from another model, with compatible geometry or explicitly verified conversion.
- Typed parameters, a manual object assignment, named relationships and provenance.
- Multiple saved views, including an analytical view with colour-by-property, legend, labels and diagram lines.
- A saved page with at least two linked views, text and an image or graphic element.

This fixture verifies that Archbook is general-purpose rather than an Arena-specific façade viewer. Use generated or appropriately licensed assets. Include a representative trimmed-surface conversion fixture, not only simple solids.

### 11.2 Arena façade workflow

Use the real Arena façade as the first application of Archbook's architecture when the authorised input files and relevant design rules are supplied. Do not copy confidential project data into a public Testlab or application repository.

The representative workflow should load the envelope/base surface and structural grid; compute a meaningful subdivision; publish construction geometry, bays/cells and relevant properties; allow visual module classification/assignment; generate representative module geometry; validate dimensions and relevant constraints; create model diagrams; compose and export a presentation page.

Keep development builds bounded to a representative subset until a full run is explicitly appropriate. Reuse the design intent and lessons from Arena without porting the Python infrastructure. The exact façade design algorithms and classifications belong in the project definitions, not in Archbook's general tools. Treat a real end-to-end Arena test as the practical adoption target; if real inputs are unavailable, a synthetic substitute demonstrates integration but does not establish real-project readiness.

## 12. Implementation sequence and acceptance criteria

Develop in substantial coherent increments. Integrate the workflow continuously rather than build a polished UI around unproven geometry and execution boundaries.

| Increment | Deliverable / acceptance gate |
|---|---|
| 01 — Foundations | Independent application and project folders; project creation/discovery, resource identities, filesystem adapters, skill skeleton, command/panel registration and one context. Open and popup panels using tested docking behaviour. |
| 02 — Integrated modelling | Multi-model scene, common records, SMLib and Replicad execution, Rhino reference ingestion, representative exact Rhino→SMLib conversion, dependency handling, selection, inspection and authored assignments. Rebuild and export remain distinct. |
| 03 — Views and pages | Save and reopen live multi-model views, analysis colouring, legends, annotations and diagram geometry. Compose fixed-size pages with linked views; export PNG/PDF and inspect actual outputs. |
| 04 — Independent execution | Package skill bootstrap and compatible runtime; use a clean project without an app checkout to build/query a model and render/export a view/page. Verify browser/agent behaviour and output compatibility. |
| 05 — Real workflow and release | Apply the end-to-end workflow to representative Arena inputs; resolve integration/performance issues; confirm deployment and report version/commit, tests, visual evidence and known limitations. |

Begin geometry conversion and agent-runtime feasibility tests during the first increments, in parallel with relevant foundations; do not defer the riskiest dependencies until the final integration stage.

### 12.1 Functional verification checklist

- [ ] A user installs/opens the PWA without a project-local application checkout or persistent backend.
- [ ] Create Project produces a portable structured folder and the Archbook skill; reopen it from disk.
- [ ] Move/rename a model folder without changing model identity; duplicate it with a fresh ID; detect duplicate/unresolved references.
- [ ] All ten panel types work through registered commands; normal docked opening and centred temporary popup work for Commands as well as other panels.
- [ ] Files are represented by the actual filesystem tree; evaluated objects appear separately; selection updates relevant panels.
- [ ] Both computational engines participate in the same runtime model/selection/inspection pipeline.
- [ ] A representative precise 3DM input is converted and used in downstream SMLib computation, with fidelity and failure cases tested.
- [ ] Rebuild uses the correct parameters/assignments, handles dependencies, preserves valid retained results on failure and does not unnecessarily recompute native geometry for preview-only changes.
- [ ] Export is explicit; no output files appear from ordinary rebuild; supported export formats and loss limitations are verified.
- [ ] Manual assignments persist as source data; UI and agent edits are equivalent; unresolved IDs are reported after regeneration.
- [ ] External file changes are discoverable; unsaved changes are not silently overwritten.
- [ ] Saved views restore cameras/filters/styles/annotations and reflect current valid models; a meaningful analytical diagram can be exported.
- [ ] Pages remain editable source documents and contain linked views rather than only disconnected screenshots; PNG/PDF exports match the page definition.
- [ ] Agent setup works from a fresh project without the application repo; independent commands produce structured results and actual visual captures.
- [ ] Reopening a project does not eagerly rebuild every computational model; it can regenerate from authoritative sources.
- [ ] PWA deployment, offline application loading after initial installation where supported, and local folder access are verified in target Chromium.
- [ ] Representative Arena design-to-presentation workflow is tested or explicitly marked blocked by unavailable project inputs or unsupported geometry.

### 12.2 Verification approach

Use focused unit/contract tests for resource discovery, IDs, references, commands, schema handling, model lifecycle, dependency cycles, assignments and renderer inputs. Use computational tests against actual native geometry and representative conversion fixtures. Use browser integration tests for docking, selection, file lifecycle, views and pages. Use Playwright or compatible Chromium automation for actual rendered visual evidence and agent workflow testing.

Report separate computation, tessellation and export/render timings. Do not generate USD as an incidental preview step. Avoid unnecessary model rebuilds, repeated geometry serialization or full geometry output to the agent. Test with representative object counts and record limitations rather than inventing a performance threshold before measuring.

## 13. Technical risks, decisions to verify and out-of-scope work

| Risk / open implementation detail | Required response |
|---|---|
| Rhino → SMLib precise conversion | Early proof using trimmed NURBS/BRep and curves; quantify geometric fidelity and downstream usability. If unsupported, document the gap and do not label a mesh fallback as precise. |
| Native inter-engine/worker exchange | Verify compatible native-handle lifetimes and explicit conversions. Avoid promising universal exchange. |
| Browser multi-file model loading | Demonstrate relative module imports, worker execution and allowed dependencies on a real permission-granted project folder. Establish clear executable-code trust rules. |
| Engine and runtime licensing/distribution | Verify the licences and redistribution rights for actual pinned dependencies, WASM binaries and runtime bundles before publication. |
| Skill bootstrap distribution | Test setup on a clean machine without an application checkout; confirm runtime assets, version pinning, Node/browser prerequisites and security/permissions. Skill installation alone does not establish execution support. |
| Automated visual rendering | Verify a controlled browser can load project data and reproduce saved view/page output without the user's active session. |
| Live model staleness | Ensure dependency/build revision tracking and explicit export behaviour work in PWA and ephemeral CLI contexts. |
| Page and annotation schema | Choose the smallest readable schema supporting general page elements and model-linked views. Exact field names/units and rendering details remain implementation choices. |
| Real Arena inputs | Confirm authorised access to representative geometry and current design rules; keep project-specific data out of public examples. |

Not required in Archbook 01: direct/manual CAD geometry modelling, Python/build123d execution or migration, a visual computational graph editor, automatic rebuild of all models, persistent generated-result caching, built-in model revision history, universal topology naming, complete cross-kernel conversion matrix, precise vector hidden-line drawings and geometric sections, full multi-page report/template system, project management modules, integrated AI assistant/MCP, cloud synchronization, real-time multiuser editing, a dynamic plugin ecosystem or a permanent backend.

These boundaries preserve the agreed end-to-end scope while keeping implementation focused. If a critical conversion or distribution assumption fails, report it and propose a specific decision rather than silently changing the architecture or reducing the prototype to an unrelated demo.

## 14. Development conventions and handover

Use the established Testlab-style development guidance as a reference: clear `AGENTS.md`, coherent implementation cycles, meaningful version/build labels, clean branch workflow and verified publication. The exact destination repository is not selected by this brief. Keep application instructions distinct from the project-level skill and project-specific guidance.

Maintain a concise record of architectural decisions, tests and limitations. When making a meaningful UI change, capture and inspect actual screenshots where available. Keep disposable test artifacts separate from project source and public releases. Do not publish sensitive project information, local paths or private notes. Report the commit/version and deployment outcome at the end of each completed implementation cycle.

Before implementation, review this brief against the Application Definition. Do not expand the core or invent another overarching architecture unless a concrete requirement exposes a gap.

## 15. Reference lineage

- [Arena application README](https://github.com/teodor-andonov/261008-1029_arena-app-python/blob/main/README.md)
- [Arena model adapter v1](https://github.com/teodor-andonov/261008-1029_arena-app-python/blob/main/docs/notes/261111-1301_model-interface.md)
- [Arena prototype reference](https://github.com/teodor-andonov/261008-1029_arena-app-python/blob/main/docs/notes/261111-1301_prototype-reference.md)
- Earlier Testlab experiments: Modular Studio, CAD Studio, Replicad Studio, USD Parametric CAD and USD Viewer.
- Relevant Archbook design workshops, including decisions on project organisation, common model data, agent execution, command/panel design and unified Rebuild.

The Arena repository documentation and adapter were inspected during the preceding workshops. The other prototypes inform this brief through prior design discussions. This document does not assert that the proposed Archbook integrations, conversions, runtime packages or deployment have been implemented or tested.

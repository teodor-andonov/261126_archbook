# Architecture

Defines the complete intended project as currently understood, independently of its implementation status.

- WHY establishes foundational motivation and reasoning. It rarely changes.
- WHAT defines the intended project and gradually evolves as understanding develops.
- HOW describes the current proposed realisation. It is speculative and continuously evolves through experimentation and development.

This is a living theoretical definition, not a description of the current implementation or a commitment to deliver every capability.

## WHY

### Architectural information as a whole

Architecture involves far more than geometry: design intent, spatial and semantic relationships, computational rules, references, decisions, evaluation, representations and the knowledge that connects them. The broader research ambition is to develop a coherent language and environment for representing, interconnecting, developing and communicating architectural information. Archbook is a practical manifestation of that inquiry.

- Architectural information is fragmented across applications, file formats and disconnected documents. Exchange often loses relationships, semantics, provenance and intent.
- Computational workflows can be opaque, difficult to inspect, modify and reproduce. Generated geometry alone does not preserve the decisions and rules that produced it.
- Views, diagrams, drawings and presentation documents frequently become disconnected copies rather than linked representations of design information.
- Agents and humans should be able to understand, modify and evaluate the same information without treating an application's UI or proprietary internal state as its sole interface.
- The hypothesis is that a transparent, coherent, interconnected project information environment can make architecture more understandable, reproducible and collaborative. Prototypes test this hypothesis through actual architectural workflows.

The immediate practical motivation is to connect computational design and presentation, including the workflow previously explored in Arena. The long-term ambition extends beyond that workflow; the project is not defined by any particular geometry kernel or modelling interface.

## WHAT

### Vision and principles

Archbook is a file-first, local-first architectural project environment. Modular tools operate on shared information through commands and panels. Designers and software agents work on the same project sources, develop and evaluate designs and communicate them through linked representations.

- File-first and source-first: ordinary accessible files are authoritative; preserve design intent and authored decisions. Generated geometry and outputs do not replace source information.
- Local-first: ordinary work does not require a hosted service, cloud account or application backend.
- Transparent and agent-native: meaningful information and operations are accessible through files and explicit contracts, without a dedicated AI interface.
- Command-first: meaningful operations have named entry points independent of the way they are invoked.
- Modular and interconnected: explicit responsibilities and dependencies; stable identities and meaningful references across resources.
- Engine-independent: common application information does not depend on one geometry kernel; native geometry is not assumed universally interchangeable.
- Minimal: use ordinary files, direct implementations and infrastructure justified by actual requirements. Graphs are valid representations or computational models, not the overarching application interaction model.

### Application and project

- The application is software; a Project is the persistent repository of an architectural undertaking. They have independent lifecycles and locations. A project does not require a development checkout of Archbook or a Git repository.
- The project is the primary entity, not an application-owned database. Human and agent interfaces are means of interacting with it.
- Resources include Models, Views, Pages, documents, references and assets. Future design packages, research, knowledge and coordination information should participate in the same identity/reference model where appropriate.
- Organise by design intent, study or package rather than modelling engine. The filesystem is the hierarchy; avoid a second authoritative virtual tree.
- A workspace opens one project and has one shared Context, containing multiple models and other resources. Panels share information rather than being manually wired together.

### Design information

- A Model is an independently identifiable package of related design information. A static CAD input and a computational definition have the same conceptual object contract but different capabilities.
- A computational Model consists of one or more Modules. Computational modules own distinct design operations. Helper modules supply supporting functions. Modules share the Model's identity and can publish intermediate and final Objects through it.
- Objects have stable identities within their model. They may represent input geometry, construction information, analysis, results or other domain entities; geometry is optional. Names and array positions are not identities.
- Typed attributes, named Relationships, Provenance and optional geometry describe meaningful entities. Models establish their own semantics; do not impose a hardcoded BIM catalogue.
- Explicit references connect objects within and across models and eventually other project resources. Preserve and expose unresolved references rather than silently resolving them.
- Parameters describe inputs to a model. Manual Assignments record authored design decisions associated with objects and interpreted by the model during regeneration. Generated results are disposable; calculated values are read-only unless a meaningful authored editing operation exists.
- Separate Source, Runtime and Output. These are information roles, not file extensions. An exported CAD file can later become an explicit input without replacing the original computational definition.
- Independent design studies can duplicate a model under a new identity; existing references remain attached to the original unless deliberately reassigned.

### Computational design

- Express dependencies between Modules with ordinary JavaScript imports and exports. Declare dependencies between Models as named inputs so Archbook can resolve their build order.
- Expose authored Parameters at Model level. Parametric Models can present controls in sections that reflect the contributing Modules. Parameter values remain part of the Model's authored source.
- Develop and evaluate many independent but interconnected model packages. Models can query upstream records and consume precise geometry through supported contracts.
- A model can combine algorithmic rules and manual choices at any point. Meaningful intermediate results remain inspectable; only split into new model packages when an independent lifecycle is useful.
- Load, inspect, select, filter, isolate, classify, assign and evaluate design information; navigate relationships and provenance to understand why a result exists.
- Open discovers resources without eagerly executing computational sources. Rebuild evaluates required inputs and updates the result and preview. Export is explicit and independent of regeneration.
- Retain previous valid results when appropriate, clearly distinguish stale/failed/cancelled work and prevent obsolete builds from replacing newer results.
- Support native geometry from multiple engines and external CAD sources. Report conversion capabilities, loss and diagnostics; display geometry must never silently substitute for required precise geometry.
- External direct CAD modelling is a valid authored input workflow. Archbook is not required to replace Rhino's modelling commands or Grasshopper's entire feature set.

### Views, graphics and presentation

- A View is a persistent, declarative representation of models. The Model Editor opens the project's default View and maintains transient navigation and visibility for exploration.
- Saved views describe camera/projection, model references, visibility, filters, styling, analysis, highlights, legends, annotations and view-specific diagram geometry.
- Views remain live against their designated models. An exported image is a snapshot deliverable, not the saved view definition. Support manually placed graphics and object-associated annotations without unnecessary copies of model geometry.
- The Model Editor is model-focused (exploration and selection); the View Editor is presentation-focused. The View Editor can grow toward more general graphical authoring while retaining its model-linked capabilities.
- A Page is a general positioned composition, not inherently a drawing sheet. Text, images, graphics, linked Views and eventually other project information can be composed without flattening all content to screenshots.
- The initial use case is fixed-size architectural sheets, with editable source and PNG/PDF outputs. Richer layouts, templates, styles, multiple pages, reports, presentations and data-driven elements are longer-term capabilities.
- Accurate vector model projection, hidden-line drawings, geometric sections and more sophisticated annotations are potential extensions, not established current capabilities. The intended view/page system is not limited to the initial raster implementation.

### Human and agent workflows

- In PWA mode, designers and agents work through the running application, authorised project files and file requests.
- In Developer mode, designers and agents can also change application source in a local checkout. Run Archbook locally, open the project as an authorised folder, and iterate on both sources without publishing the application. The browser executes the same model and command contracts in both modes.
- A designer opens a project, loads references, evaluates models, inspects and assigns objects, creates views and composes pages. External agents edit the same sources, request computational operations, inspect structured results and visually validate outputs.
- Agents primarily operate through project files rather than a dedicated chat panel, GUI automation or agent-specific modelling API. Project operations and computational commands should be shared across invocation surfaces.
- Authors can collaborate with agents without copying authoritative project data into a separate system. Access and execution trust remain explicit.
- Panels expose focused capabilities. The ten initial panels are Project Explorer, Object Explorer, Model Editor, Inspector, Text Editor, Parametric Models, View Editor, Page Editor, Console and Commands.
- Project Explorer represents the filesystem; Object Explorer represents evaluated objects. Inspector edits supported properties of the shared selection. Parametric Models handles parameters and execution. Text Editor edits source. Console exposes diagnostic information.
- Dockable panels, command discovery, contextual actions, shortcuts and neutral visual language support a flexible, minimal workspace. Layout does not define project information.

### Scope and direction

- The complete environment may grow to integrate design, computation, documentation, research, project knowledge and coordination, including documents, correspondence, people, tasks and decisions where useful.
- It is not fundamentally a geometry kernel, CAD format, visual programming environment, BIM authoring system, document editor or project management platform; these are capabilities or possible extensions.
- Do not invent schemas for every future information category or introduce universal geometry, dynamic plugins, a graph database, permanent backend, internal revision database or cloud collaboration merely to anticipate future requirements.
- The original adoption target is a representative Arena façade workflow; the synthetic prototype demonstrates architecture, not real-project readiness. Project-specific algorithms belong in project definitions rather than general tools.

## HOW

### Application architecture

The six conceptual software elements are defined in the [glossary](GLOSSARY.md): Core, Tool, Data type, Command, Panel and Context.

- Core supplies workspace lifecycle, shared context/subscriptions, registration/discovery, command invocation, file abstraction, panel hosting and basic diagnostics. It must not depend on geometry engines, architectural schemas or renderers.
- Tools are the principal modular capability boundaries. A tool may contribute any combination of functionality, data types, commands and panels; none are mandatory. Explicit dependencies are normal, and static registration/ordinary modules suffice.
- Data types describe shared persistent or runtime contracts, not necessarily file formats. Avoid a general-purpose type system or mandatory framework.
- Commands have stable IDs, labels, input/result/error contracts and optional shortcut/availability metadata. UI-specific commands may require a browser; meaningful mutations and computation share operations. Transient high-frequency interactions need not each be commands.
- One Context per workspace holds shared runtime state. Panels consume relevant state and publish changes through commands or responsible tools; keep local interaction state local. Avoid circular imports and unrestricted cross-tool mutation.
- Logical tool boundaries include project/files, model/runtime, object/selection, engine/adapters/conversion, display, view, page, source editing and diagnostics. Combine related responsibilities where cleaner; these do not prescribe one folder per tool.
- Current baseline: `src/core/commands.js` provides commands/context; `src/tools/project/` and `src/tools/model/` hold discovery, filesystem and computation functions; `src/app/` holds browser integration, orchestration, UI, presentation and the generated project skill. Tool registration and panel contributions are not yet fully modular; `main.js` and `panels.js` remain central. The intended architecture is not invalidated by this prototype arrangement.

### Project files and identity

Illustrative project structure (create only relevant resources):

```text
project/
  project.json
  workspace.json              # Dock layout, saved when changed
  AGENTS.md
  .agents/
    skills/archbook/
      SKILL.md
      references/
    requests/                 # ignored
    results/                  # ignored
    work/                     # ignored
  models/
    reference/
      model.json
      source/
        geometry.3dm
    design/
      model.json
      source/
        main.js
        assignments.json
      output/
        design.step
        design.objects.json
  media/
    views/
      working/
        working.view.json
    pages/
      study/
        study.page.json
    assets/
  documents/
  references/
```

- Root descriptor: schemaVersion, stable project ID, name, units, up axis and default View ID. Nested model packages contain model.json; new Views and Pages each have a folder with a .view.json or .page.json descriptor and any exports. Older flat descriptors are still readable. Display labels come from model folder names and View or Page filenames. Discover from filesystem and descriptors, not a duplicated central catalogue.
- Stable resource IDs survive moves and renames; duplicate resources obtain new IDs. Use IDs for semantic references and paths for file access/imports. Report duplicate identities, invalid descriptors and unresolved references.
- Authored sources, generated outputs and disposable support files have separate roles. No browser database for authoritative data; theme preferences and offline app assets may use browser storage. No required persistent computed-model cache.
- Project access uses a user-selected permission-granted folder through an adapter. Keep paths project-relative; external resources require an explicit supported resolution mechanism. Git is optional.
- New projects and sample copies receive project-level agent guidance and the Archbook skill. Skill upgrades preserve custom guidance, replace recognised legacy templates and report custom files requiring reconciliation.
- Application repository guidance and generated architectural project guidance are separate.

### Model contracts and execution

- Model descriptor identifies stable ID/name, engine/source, entry or file, optional parameters/assignments, typed controls, editable fields, named input IDs, and relevant build scopes. Computational source can span ordinary JavaScript modules.
- Current source loader uses esbuild-wasm for relative .js imports within a package and provides engine APIs through `build({ cad, parameters, assignments, inputs, scope })`. Optional validation checks parameters. Published records have unique model-local IDs.
- Common object reference: `{ modelId, id }`. Public record contains identity, name, semantic type, role, optional layer/groups, typed attributes, named relationships, provenance and display parts. The owning worker retains the native shape. A model can supply display parts with a native shape when it can generate them directly. Non-geometric records remain valid.
- A model's editable assignment contract determines how authored choices are interpreted. A model can export `assign({ records, assignments, parameters, scope })` to apply properties to built records. It returns an object ID to assignment key map for Inspector editing and can return replacement assignment records for a successful full build. The runtime saves replacements through the file adapter and keeps scoped results read-only. Models without a hook keep the existing ID-based assignment file and report unresolved IDs.
- Dependency order follows explicit named model inputs. Rebuild resolves upstream models, and Build All evaluates every model in dependency order. Both read `parameters`, `buildScope`, and `previewTolerance` from that model's `model.json`. The Parametric Models panel saves these settings explicitly. A dependency supplies the geometry and records from its configured scope. Legacy parameters files are still readable. Changing preview quality can reuse accepted native geometry.
- Build revisions cover source snapshots, project conventions and upstream versions. Cancel retires pending workers and prevents obsolete acceptance. Keep valid accepted results on failure/cancellation where possible. Export/inspect require fresh results and must not silently rebuild.
- Native computation and tessellation are distinct, with separate timings.
- Runtime is disposable on workspace close. Reopen discovers files; compute is explicit. Optional automatic rebuild remains a potential invocation policy, not a different model architecture.

### Geometry and interoperability

- Use the simplest precise geometry that represents the operation. Defer B-rep construction where curves, planes, points and derived topology suffice. See [CAD modelling notes](261130_cad-modelling.md).
- Current engines: SMLib WASM (primary initial Arena route) and Replicad/OpenCascade WASM. Rhino .3dm is an external authored reference; rhino3dm reads supported metadata, points, sampled curves and saved display meshes.
- Project conventions are explicit; initial computational runtime uses millimetres; fixture is Z-up. Rhino imports handle supported units and up-axis transformations. STEP companions must already use compatible project coordinates.
- Native shapes remain in their workers. Transfer common records and tessellation for display; do not serialise a complete CAD file simply to pass preview geometry.
- Current computational dependency exchange uses per-object STEP data (including across workers using the same engine), imported by the receiving engine. The model can restrict imported objects by input slot. This is a practical conversion route, not a universal native geometry format.
- Direct precise Rhino-to-SMLib input remains unresolved. A Rhino Model can provide one combined STEP companion and a version 2 object sidecar through `stepCompanion`. The sidecar pairs named STEP geometry with Rhino object GUIDs and verifies the STEP checksum. The individual-file companion map remains readable for existing projects. Saved mesh absence may use the companion for preview. No mesh fallback for exact computation.
- Explicit STEP export writes one combined geometry file and one JSON sidecar per Model. The sidecar uses the STEP object names to associate geometry with Archbook records and includes a SHA-256 digest of the geometry file. Internal per-object dependency exchange stays in memory.
- Model exports use `output/model.step`, `output/model.objects.json` and `output/model.3dm` relative to the package. Evaluation results use the `model-evaluation` basename, including results built from a scoped upstream model. Explicit source and companion paths remain valid.
- Object `layer` is a normal record property. Rhino reads and writes the layer path using `::` for nesting. The current STEP writer leaves layer data in the JSON sidecar.
- 3DM export writes supported B-reps and standalone curves into one Rhino 8 archive via OpenCascade. Object User Text flattens nested record keys with `__` and stores lists as JSON array strings. Face conversion supports planes, cylinders, cones, spheres, tori, and NURBS faces with valid trim topology. It preserves trim coordinates by using Rhino surfaces of revolution for the curved analytic faces and clamping periodic NURBS to their trimmed domains. Partial exports write to the usual path and report the exported count and each failed object's ID and reason. If every object fails, the existing file is preserved.
- USD-BRep and other interchange paths remain potential future capabilities. Validate conversion with representative trimmed surfaces, curves, topology, orientation, units, tolerance and downstream operations; publish supported scope instead of claiming universal interoperability.
- Longer-term exact exchange strategy, efficient native sharing and performance on real design packages are open implementation questions.

### View and page contracts

- Saved View JSON contains stable ID/name, model references, camera, style, filters, analysis and annotations. Store object refs/anchors or explicit project-space positions/endpoints as appropriate. New annotations have stable IDs; legacy annotations without IDs remain readable.
- Objects can declare an optional boolean `locked`. Inspector edits this property through the Model descriptor's `objectProperties` map. Object Explorer writes overrides into the current View draft. View `objectLocks` rules contain `modelId`, an optional object `id`, and a boolean `locked`. An object rule takes precedence over a model rule, which takes precedence over the object property. Locked geometry remains visible and available in the Object Explorer. Viewport picking passes through it.
- Views apply ordered appearance rules to the last accepted records. Opening a view applies its saved settings and reports missing or stale results only for its model scope. Model builds stay explicit.
- Use a common scene/display pipeline for Model Editor, View Editor and view rendering. Current Three.js scene provides picking, navigation, analytical styling and annotation overlays. View export uses saved definition, not transient selection or hide/isolate overrides.
- Page JSON contains ID/name, units, dimensions, background and ordered elements with stable IDs, position/size and element-specific properties. Elements can reference a saved view by ID, an image asset by path, or authored text/shapes/lines.
- Page rendering resolves linked views against fresh model results. Current exports use canvas/PNG and pdf-lib; PDF text is vector text, linked views/images rasterised. Rendering quality and advanced vector linework are evolving concerns.
- Keep authored edits separate from visual output. Save camera/annotations/layout/parameters/assignments through the file adapter. Missing or stale input must be visible and block strict export.
- Current editing supports basic view annotation placement and inspection and page grid snapping. More complete graphical authoring, annotation handles/leaders/curves, alignment guides and multi-page composition remain open capability depth.

### Workspace and persistence

- Single-instance panels in the current workspace, shared selection and active resource state. Use explicit commands for panel opening and meaningful project changes.
- Current docking uses split/stack layout with drag reordering, resize, group actions and maximise/restore. The Commands popup is searchable and dismissed by outside click/Escape; Open commands dock/focus panels. The original general popup-per-panel proposal was revised during the prototype. A requested popup-to-dock workflow is not implemented and is left as a design question, not silently declared delivered.
- Model Editor explores geometry; View Editor authors views/graphics; Page Editor composes sheets. Inspector holds selected-object, view/annotation and page/element properties. Text Editor edits one file at a time.
- Keep minimal neutral styling centralised in `src/app/theme.css`, consistent icons and focus/selection outlines. Active tabs use background distinction; light/dark/system themes are browser preferences. Dock layout travels with the project in workspace.json.
- Editing panels have a toolbar with Save first. Authored changes stay in a draft until Save, with write retry and conflict detection. Refresh, rebuild and export use saved files and preserve pending drafts.
- Current disk monitor checks paths, sizes and modification times about every two seconds and on focus/visibility. Background throttling or equal-size/equal-mtime edits can delay detection; computation/export checks source content.

### Agent interaction and execution

- The intended execution architecture is the running browser-only PWA as a shared command/computation/rendering host. Agents edit authoritative files directly and publish filesystem requests to that host; the agent does not need an Archbook runtime installation or a GUI-control bridge.
- A human grants folder access by opening the trusted project. Computation requires the project to be open in Archbook; authored edits can occur while closed. Pending requests can run on reopen. This is the stable current approach within HOW; independent execution can be reconsidered if future needs justify it.
- The original independent Node/CLI runtime was explicitly retired on 30 November 2026. Do not treat that old requirement as current. Preserve shared operation boundaries and browser-independent computational functions where useful, not a second implementation.
- Use a project-local skill to describe source contracts and request/result protocol. Current generator: `src/app/project-skill.js`. Agents use normal filesystem operations, not a mandatory global CLI, API server or MCP.
- Agent writes complete UTF-8 JSON via temporary file then rename to a fresh lowercase UUID under .agents/requests/. Schema version 1 has ordered operations. The PWA preflights the batch, records running status before executing, refreshes sources and executes allowlisted operations using shared UI operations.
- Matching .agents/results/ records include status (running, succeeded, failed, interrupted), timestamps, step results, diagnostics, zero-based failure index and project-relative artifacts. A failed step stops the batch; previous effects may remain. Never automatically replay an interrupted request; inspect outputs before retrying with a new ID. Preserve request/result pairs while needed.
- Current operations: project.inspect, model.rebuild, model.buildAll, model.inspect (bounded query), model.export (STEP/3DM), view.export (PNG), page.export (PDF/PNG). Exports are saved beside the owning descriptor and can replace earlier artifacts. Dependent operations belong in one ordered batch, since retained build results are workspace-local.
- Browser locks coordinate computation/request processing for the same project ID within an origin/browser profile; not a general multiuser concurrency system. Keep one workspace open for predictable build state. The monitor and result protocol avoid replay of completed/interrupted batches and retry result writes.
- Request publication can execute model source automatically; share project write access only with trusted agents and open only trusted projects. Opening a trusted project grants trust for explicit UI builds and file requests. Do not bypass filesystem permissions or treat source imports/workers as a security sandbox.
- The [archived request workflow](archive/261130_file-agent-workflow.md) records the design and native-folder verification. For exact live contracts consult the skill generator and `src/tools/project/request-queue.js`, `src/app/project-operations.js`, `src/app/project-monitor.js`.

### Distribution and verification

- Browser-only installable PWA, initially desktop Chromium (Chrome/Edge). No permanent application backend, normal-use Node installation or separate agent executable.
- Current build uses JavaScript, Vite, Three.js, CodeMirror, WASM engines, pdf-lib and ordinary HTML/CSS. Node and Playwright are development/test tooling only.
- Static app, synthetic demos and dependency notices are published on GitHub Pages. Maintain a unique stable manifest ID under the app's Pages path, scoped service worker and appropriately namespaced caches/storage; cached assets allow offline startup and execution.
- Use publishable synthetic fixtures; private architectural source and disposable outputs must not enter application version control. Preserve pinned dependencies, license notices and corresponding source archives as applicable. See [dependency reference](archive/261130_dependencies.md) when changing packaging/dependencies.
- Test public contracts, actual geometry fidelity and browser workflows. Verify native picker/file-agent behaviour and offline functionality where possible; report limitations and separate compute, tessellation and export timings.
- Current synthetic verification, remaining acceptance gaps and superseded prototype requirements are recorded in [Prototype 01](specs/001-initial-prototype.md). The original [application definition](archive/261126_application-definition.md) preserves the workshop lineage and earlier Arena references; consult only for historical reasoning.

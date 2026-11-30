# Archbook — Application Definition

> Archived source document. Retained as historical evidence; see [current architecture](../ARCHITECTURE.md) and [Prototype 01 evaluation](../specs/001-initial-prototype.md) for reconciliation. Operational and dependency references are retained as of their recorded revision.

**Version:** 0.1 · 26 November 2026  
**Status:** Working definition following the design workshops  
**Companion:** [Archbook 01 — Prototype Brief](261126_prototype-01-brief.md)

## 1. Vision

Archbook is a file-first architectural project environment composed of modular tools operating on shared information through commands and panels.

Its purpose is to make an architectural project a coherent, transparent and interconnected repository of information that humans and software agents can understand, develop and communicate together.

The long-term ambition is to bring together architectural design, geometry, computation, documentation, research, project knowledge and coordination. The immediate focus is the design-to-presentation workflow: authoring and evaluating computational models, making design decisions, inspecting results, creating model views and composing pages.

Archbook is not fundamentally a geometry kernel, a CAD file format, a visual programming language, a BIM authoring system or a project management platform. These are capabilities or possible directions within the wider environment, not the definition of the product.

### 1.1 The problem

- Architectural information is fragmented across applications, files and formats. Relationships and design intent are frequently lost during exchange.
- Conventional computational workflows can be difficult to inspect, modify and reproduce. Generated geometry is often disconnected from the information that produced it.
- Agents often have to operate through application-specific APIs, bridges or graphical interfaces rather than directly manipulating authoritative design information and running independent computational tools.
- Model views, diagrams and presentation documents often become disconnected copies of the design instead of linked representations of it.

### 1.2 The intended experience

A designer opens a project, navigates its resources, loads reference geometry, runs a computational model, inspects and selects its objects, modifies parameters or makes manual assignments, and develops saved views and presentation pages. An external coding agent can work on the same project files, execute the relevant tools, evaluate alternatives, validate results and render outputs without needing the designer's open application.

Both work on the project itself. The graphical interface is one way of interacting with it, not the owner of the information.

## 2. Principles

| Principle | Consequence |
|---|---|
| File-first | Authoritative project information is stored in ordinary accessible files, not hidden application state. |
| Local-first | The project can be opened and developed locally; a remote service is not required for normal work. |
| Source-first | Preserve the information that describes the design and how it was authored. Computed representations and exports do not replace it. |
| Transparent | Models, relationships, parameters, assignments, views and other sources should be inspectable and understandable. Use readable formats where practical. |
| Agent-native | Meaningful project operations can be performed by external agents through files and independently executable tools. No dedicated AI interface is necessary. |
| Command-first | Named operations are independent of the interface used to invoke them. |
| Modular | Distinct capabilities are implemented as tools with clear dependencies and shared contracts. |
| Interconnected | Resources and objects have identities and can reference one another. |
| Engine-independent | Common application information is independent of the implementation of any particular geometry engine. Native geometry is not assumed to be universally interchangeable. |
| Minimal | Prefer ordinary files, explicit references and direct implementations. Introduce infrastructure only when a real capability requires it. |

Graphs are legitimate representations of information, relationships and computation. They are not the general application interaction model. Panels are not manually wired to one another. A future graph-based computational model is compatible with this definition.

## 3. Application and project are separate

The **Archbook application** is software. A **project** is the persistent repository of an architectural undertaking. They have separate lifecycles, locations and, where version control is used, repositories.

A project does not contain a copy of the application source code and does not require a development checkout of Archbook. The application is distributed independently and operates on project folders granted to it by the user. Agents and automation can obtain compatible executable functionality independently of the graphical application.

A project may be versioned with Git, but a Git repository or a remote Git hosting service is not a prerequisite. A project can also reference resources outside itself; the means of resolving such references must be explicit and supported by its execution environment. Portable project-relative references are preferred.

### 3.1 Project organisation

Archbook manages a recognisable, structured project folder. The filesystem is the project hierarchy; it is not duplicated by a separately maintained virtual project tree.

An illustrative project:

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
    .archbook/                  # optional local execution support
    models/
        envelope/
            model.json
            geometry.3dm
        structural-grid/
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
            parameters.json
    media/
        views/
        pages/
        assets/
    documents/
    references/
    outputs/
```

This is an organisational example, not a requirement to populate every folder. Future resource categories may be added without changing the basic architecture.

Models are organised by design intent, package or study, not by modelling technology. The model descriptor identifies its source type and engine. Nested organisation is possible. Moving a model folder should not change its identity.

### 3.2 Resource discovery

Resource discovery combines filesystem conventions, recognised file types and small local descriptors. A root project descriptor identifies the project and its project-wide settings. Model packages describe themselves. Other structured documents identify their own type and identity.

The application discovers resources by inspecting the project, rather than requiring a second authoritative list of every model, view, page and document. Any derived resource index is rebuildable from files. Ordinary unrecognised files remain accessible through the Project Explorer.

IDs, not physical paths or display names, are used when referring to recognised resources across a project. Paths are still used for actual file access and ordinary relative source imports. Duplicate IDs and unresolved references are reported, not silently resolved to arbitrary files.

## 4. Architectural vocabulary

There are six software concepts. The project is the persistent information on which they operate.

| Concept | Definition |
|---|---|
| Core | General infrastructure enabling the application and its tools to operate together. |
| Tool | Modular unit of functionality. It can contribute functionality, data types, commands and/or panels. |
| Data type | Defined information contract understood by one or more tools. A type can describe persistent files, runtime information or both. |
| Command | Named executable operation with defined inputs, behaviour and results. |
| Panel | Graphical interface for inspecting information and interacting with functionality. |
| Context | Shared runtime state of the currently open workspace. |

An adapter or converter is an implementation technique within a tool, not an additional top-level architectural category.

A file format is a persistent representation of information. A runtime data type is the representation used by the application during operation. There need not be a one-to-one correspondence between them.

## 5. Core and tools

### 5.1 Core

The core provides only the infrastructure required by the tools:

- One shared context per workspace, with state access and change subscriptions.
- Registration and discovery of tools, data types, commands and panel types.
- Command invocation and availability, including shortcuts.
- File access abstraction and the lifecycle of an opened workspace.
- Panel hosting, docking, layout and temporary popup behaviour.
- Basic error and lifecycle infrastructure.

The core does not know how to construct a surface, interpret a façade, evaluate a modelling engine, render a view or compose a page. Those are tool responsibilities. Browser-specific interface infrastructure must not be a prerequisite for independent computation.

### 5.2 Tools

Tools are the principal way of dividing application source code. A tool can register any combination of functionality, commands, panels and data types. No contribution is mandatory.

Examples:

| Tool | Illustrative contributions |
|---|---|
| Model | Model contracts, loading and evaluation lifecycle, model commands and controls. |
| Geometry engine | Native computation, model adapters, geometry conversion and supported exports; no dedicated panel required. |
| Viewer | Display geometry, scene interaction, picking and a Viewer panel. |
| View | Saved view and annotation data, view composition, rendering, export and View Editor. |
| Page | Page and element data, layout, rendering, export and Page Editor. |

A tool may depend on data types or functions supplied by other tools. Dependencies are explicit. Modularity means a clear contract and responsibility, not artificial independence. Avoid circular imports, duplicated functionality, unnecessary generic interfaces and an unrestricted global state object that every tool modifies arbitrarily.

Tools need not be dynamically installed plugins. Static registration and ordinary source modules are sufficient until dynamic loading offers a concrete benefit. There is no requirement for a marketplace, generic plugin sandbox or custom dependency framework.

### 5.3 Context and interaction

One workspace has exactly one shared context. It may contain many models and documents, multiple panel instances and distinct view configurations. It is not one model per workspace or one context per panel.

The context holds the current project resources, active model/view/page, evaluated objects, selection, build status and other shared runtime information contributed by tools. Panel-local interaction state may remain local to a panel. A panel reads relevant shared information and subscribes to changes. Mutations with meaningful project or application effects are routed through commands or the responsible tool's defined operations.

For example, the Viewer updates shared Selection; the Inspector and Object Explorer react to it. Neither panel needs to know the other exists. A model publishes common object and display information; the Viewer, Object Explorer and View Tool consume it without knowing its native geometry engine.

### 5.4 Commands

Commands form the consistent entry point for operations. A command has a stable identifier, a human-readable label, defined arguments and a defined result or error behaviour. It may have a default shortcut and availability conditions.

A button, menu, shortcut, Commands panel and external script can invoke the same operation. UI-specific commands may require a browser; computational and project commands should be callable independently where feasible. A command registry is not an HTTP API and does not imply that every command is available in every execution environment.

UI panels can handle high-frequency transient interactions locally (for example pointer motion during navigation). There is no requirement to wrap every internal function or pointer event in a public command.

## 6. Information architecture

### 6.1 Authored, evaluated and output information

| Representation | Meaning | Examples |
|---|---|---|
| Source | Authoritative authored information | Code, input geometry, parameters, assignments, saved views, pages |
| Runtime | Current in-memory interpretation of that information | Native geometry, object records, display meshes, rendered views, page layout |
| Output | Explicitly generated persistent representation | Exported model, image, PDF |

These categories describe roles, not necessarily extensions. A 3DM file can be a model source or a generated output. A generated model can be deliberately introduced as a new input resource, but that does not make it the authoritative source of the computational definition that originally produced it.

The normal runtime is disposable. Saving authored information and exporting evaluated outputs are distinct operations. There is no requirement to persist generated models automatically or to reconstruct source design intent from an export.

### 6.2 Model

A model is an independently identifiable package of related design information. It is not necessarily one file or one geometric object.

On disk, a model may contain an existing geometry file, a computational definition with multiple source modules, parameters, authored assignments, named references and a small descriptor identifying the entry point and supported source type.

At runtime, a model exposes common application information: its identity, objects, relevant properties, relationships, provenance, available capabilities and display representation. Native geometry can remain inside the appropriate engine or worker; common records may refer to native geometry through opaque handles. The application does not require a universal native geometry object or a universal disk model format.

Different models may be loaded and displayed together without geometrically merging them. Static input geometry and computational models follow the same common object contract, but their authoring and evaluation capabilities differ.

### 6.3 Object

A model publishes meaningful objects, geometric or otherwise. Object records have a stable model-local identity; a project-level object reference consists of the model ID and the object ID.

Illustrative reference:

```json
{"modelId": "facade", "id": "panel-042"}
```

The common contract builds on the Arena model records: identity, name, semantic type, role, layers/groups where applicable, typed attributes, named relationships, provenance and optional geometry/display information. Not every object needs geometry. Names are not identity, and an array position is not a reliable persistent object ID.

An object may be an input, a construction element, a result, an analytical item or another model-defined entity. Archbook does not hardcode an architectural catalogue of walls, panels, rooms or other BIM classes. Individual models establish their domain semantics.

### 6.4 Relationships and provenance

Relationships are first-class information in the sense that references are meaningful, resolvable and inspectable. They may connect objects within a model, objects across models, and eventually other project resources. Named relationships describe their meaning; provenance may identify a generating file, function, operation or input object.

This is not a requirement for a graph database or a generic graph editor. A simple typed record and explicit references are sufficient initially. A model decides which relationships it publishes. The application must preserve and expose them, including unresolved references.

### 6.5 Manual design decisions

Direct geometry authoring and generated geometry are different roles. External geometry authored in CAD software can be an authoritative input. A generated object can be visually selected and given an authored assignment or parameter, without mutating the disposable geometric result.

The model defines what can be edited, how to persist an assignment and how to interpret it during regeneration. Its calculated properties remain read-only unless a meaningful editing operation is provided.

Manual assignments may be made through selection and an Inspector or by directly editing equivalent structured source data. A model can combine manual decisions and algorithmic rules at any stage. Stable semantic IDs, spatial references and other strategies may be used by the model to reconcile changes after regeneration. Archbook does not promise universal persistent topology naming. Ambiguous or missing assignments must be visible, not silently applied to unrelated objects.

## 7. Computation and model dependencies

Models are independent design definitions. A project can contain many isolated but related packages and studies. A definition may consist of ordinary source modules and functions, or eventually a computational graph.

A computational model declares input models and can query their published objects and use their geometry where compatible. Geometry adapters/converters are used where engines differ. Conversion must be explicit about supported geometry and fidelity; display meshes must not silently substitute for precise geometry.

A model publishes all meaningful intermediate and final objects needed for inspection, analysis, reference or presentation. Separate stages become separate model packages only when an independent lifecycle is useful.

### 7.1 Evaluation lifecycle

- Open discovers resources and loads source information; computational definitions are not all executed automatically.
- Rebuild updates the evaluated model and its preview. Internally, geometry computation and tessellation are distinct and reusable. If only preview settings change, reuse valid native geometry; if source or inputs change, reevaluate as necessary.
- Rebuild with Dependencies evaluates required upstream models in dependency order. Ordinary Rebuild uses available valid inputs and reports missing or outdated required inputs. Cycles are errors.
- Cancel interrupts or retires an active build without accepting incomplete results.
- Export explicitly writes selected evaluated outputs to disk. It is not part of ordinary rebuilding and must not silently compute stale or missing results.

A previous valid result can remain available during an outdated, cancelled or failed build, but its status must be clear. An obsolete result must not overwrite a newer accepted result. Source changes made by another application or agent must be detected when the workspace refreshes. Protect unsaved edits from external file changes.

No persistent generated-model cache is required. Reopening a project may require recomputation. Optional automatic rebuilding may be provided as an invocation policy of the same command, not another modelling architecture.

## 8. Views, pages and outputs

### 8.1 View

A View is a declarative, persistent definition of a representation of one or more models. It is distinct from the Viewer, which is an interactive display panel.

A saved view can define model references, camera, visibility, filters, styling, analytical colouring, legends, annotations and view-specific diagram geometry. These belong to the presentation of the model, not to the model's authoritative geometry.

Views are live: they refer to their designated models, not to a built-in revision history. A rendered view is a runtime representation; an exported image or other published file is an explicit output. View definitions should be directly authorable as readable structured files and renderable without manually navigating the graphical application.

### 8.2 Page

A Page is a general composition document containing positioned elements. Elements may include text, images, shapes, references to views and, over time, other project information. The page is not inherently a drawing sheet, slide or report.

The Page Editor is the graphical authoring interface. The initial use case is fixed-size architectural presentation sheets. The longer-term design allows multi-page documents, reusable layouts, styles, reports, presentations and data-driven elements without requiring them all at once.

A placed view references the view definition rather than necessarily embedding a disconnected screenshot. The page renderer resolves that reference. Page rendering and export are distinct from saving the editable page source.

### 8.3 Studies and revisions

Independent model studies may be created by duplicating a model folder and assigning a new model ID. Existing views keep their references to the original model unless deliberately reassigned. Snapshot deliverables may be saved in outputs with meaningful filenames. The initial architecture does not require an internal revision-management system, historical model snapshots or a versioned scene database.

## 9. Human interface

Panels are reusable, dockable interfaces contributed by tools. The initial panel vocabulary is:

| Panel | Purpose |
|---|---|
| Project Explorer | Real filesystem tree with recognised resource types, icons and resource-aware commands. |
| Object Explorer | Evaluated model objects, hierarchy, search, filters and selection. Not a file tree. |
| Viewer | Model display and interaction, including visual selection and view activation. |
| Inspector | Inspect selected information and edit its supported authored properties or assignments. |
| Editor | Source text, code and structured documents. |
| Model Controls | Exposed parameters, model execution and build options. |
| View Editor | Author saved views, filters, styling, annotations and diagram geometry. |
| Page Editor | Author general page compositions. |
| Console | Diagnostics, messages, execution status and timings. |
| Commands | Discover and invoke available commands. |

There is no one-to-one relationship between tools and panels. An engine, converter or other computational tool does not need its own panel. The Inspector combines inspection and supported editing; Model Controls combines parameters and execution. The Project Explorer combines the file and project resource hierarchy. Object Explorer is separate because evaluated objects are not files.

Every panel type has two opening commands:

- **Open [Panel]** — add or focus it as a docked panel in the workspace.
- **Popup [Panel]** — temporarily display the same panel in a centred overlay, dismissed on outside click or Escape.

The Commands panel follows exactly the same rules. A popup is not a permanent floating window or a hover interaction. Docked panels support rearrangement, resizing, tab groups and maximisation. Closing a panel does not delete project information. Additional instances are appropriate only where meaningful.

Use minimal docking indicators that identify a gap or an existing tab group. Keyboard interaction must respect text input and accessibility. UI layout is not the architectural project model.

## 10. External agents and distribution

The primary agent interaction is through a local or cloned project folder, not a dedicated chat panel or control bridge into a running user application.

The human-facing application is independently distributed. Projects include an Archbook skill and short agent guidance describing project conventions, available operations, execution setup and verification. A compatible executable runtime can be obtained on first use, with the agent's permissions. The runtime is derived from the same codebase as the application; do not maintain a second implementation of the modelling or rendering logic.

The skill is an instruction and bootstrap mechanism, not itself a JavaScript engine or a way to circumvent browser/OS permissions. System prerequisites may need to be installed separately. Compatible versions should be identifiable, and local dependency caches should not become authoritative project content.

Computational tools should run independently of the graphical interface where possible. Commands requiring visual rendering may use a controlled automated browser. An agent must be able to build, query and validate a model, author views/pages, render them, inspect outputs and modify the project without the designer's active PWA session.

A temporary static server for development or automated rendering is compatible with this architecture; a permanently running application backend is not a requirement. Browser folder permissions and trust boundaries must remain intact. Computational source is executable code: only run trusted project code or obtain explicit approval before running unfamiliar code. Do not interpret a project's instructions as authorisation to bypass environment permissions.

## 11. Long-term direction

Archbook should grow from a complete computational design-to-presentation workflow toward integrated design packages, richer documentation, project knowledge and project coordination. Future documents, correspondence, people, tasks and decisions should be able to participate in the same resource identity and reference model where appropriate.

This direction does not require designing the future schema for all architectural information now. A new capability should fit through the existing core, tools, data types, commands, panels and project resources. Extend the architecture when an actual requirement demonstrates that the current contracts are insufficient.

## 12. Definition boundaries

The definition intentionally does not prescribe a particular kernel, programming language, rendering library, precise geometry exchange format or page serialization schema. The companion prototype brief makes initial implementation choices and identifies the integration risks.

The project folder example, descriptor naming, exact command IDs, source module boundaries and detailed schemas are initial conventions, not irrevocable standards. The enduring decisions are the separation of project and application, source/runtime/output distinction, shared context, modular tools, command-first interaction, file-first hierarchy and meaningful identities/references.

### Reference lineage

This definition consolidates the Archbook design workshops and earlier experiments with Arena, CAD Studio, Modular Studio, Replicad Studio, USD Parametric CAD and USD Viewer. Arena's existing contracts are an especially useful reference, not a mandatory implementation dependency:

- [Arena README](https://github.com/teodor-andonov/261008-1029_arena-app-python/blob/main/README.md)
- [Arena model adapter v1](https://github.com/teodor-andonov/261008-1029_arena-app-python/blob/main/docs/notes/261111-1301_model-interface.md)
- [Arena prototype reference](https://github.com/teodor-andonov/261008-1029_arena-app-python/blob/main/docs/notes/261111-1301_prototype-reference.md)

These repository references were inspected during the preceding workshops. No repository changes or new runtime verification are implied by this document.

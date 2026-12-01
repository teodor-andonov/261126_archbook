# Glossary

Canonical vocabulary for the Archbook application and its shared project model. Keep design and computational model terminology local to the project that uses it.

## Project information

**Project**: The independent persistent repository of information belonging to an architectural undertaking.

**Application**: Software through which humans interact with a Project and agents invoke supported operations.

**Resource**: Identifiable project information discoverable through its authored files.

**Model**: Independently identifiable package of related design information, static or computational, which can publish Objects.

**Module**: JavaScript source file within a computational **Model**, connected to other files through ordinary imports and exports. A computational module owns a distinct design operation. A helper module provides supporting functions.

**Object**: A meaningful entity published by a Model, with stable model-local identity and optional geometry.

**Object reference**: Identity of an Object within a Project, combining its Model identity and its own identity.

**Attribute**: Named, typed information describing an Object.

**Relationship**: Named reference expressing a meaningful connection between Objects or Resources.

**Provenance**: Information identifying the source or origin of a result.

**Parameter**: Authored input exposed by a computational **Model**. Controls can be grouped by the **Module** responsible for their behaviour.

**Assignment**: Authored design decision associated with an Object and interpreted by its Model during evaluation.

**Source**: Authoritative authored information, including design definitions and input resources.

**Runtime**: Current evaluated interpretation of Source, including native geometry and display information; disposable rather than authoritative.

**Output**: Explicitly generated persistent representation of evaluated information.

**View**: Persistent definition of a visual representation of one or more Models. Not the transient viewport or an exported image.

**Annotation**: Authored presentation information associated with a View, potentially anchored to an Object or a spatial position.

**Page**: Composition containing positioned elements and references to project information, including Views. Not inherently a drawing sheet.

**Study**: Independent design investigation or variation, potentially represented by a separately identified Model.

**Facade base surface directions**: The local frame of a facade area as viewed from its exterior. Local X (grid U) points right, local Y (grid V) points up, and local Z follows the outward surface normal. These directions follow the surface, including on inclined or horizontal areas.

## Application concepts

**PWA mode**: Work through the running Archbook application, authorised project files and file requests.

**Developer mode**: Work with application source in a local checkout alongside project source, using the locally running Archbook browser application.

**Core**: General infrastructure enabling the Application and its Tools to operate together.

**Tool**: Modular unit of functionality which can contribute Data types, Commands and/or Panels.

**Data type**: Defined information contract understood by one or more Tools, describing persistent information, runtime information or both.

**Command**: Named executable operation with defined inputs, behaviour and results.

**Panel**: Graphical interface for inspecting information and interacting with functionality.

**Context**: Shared runtime state of the currently open Workspace.

**Workspace**: Application environment in which one Project and its resources are opened and interacted with.

**Selection**: Shared reference to currently selected Objects, Resources or authored presentation elements.

**Rebuild**: Explicit evaluation of a Model and its required dependencies, updating its runtime result and preview.

**Export**: Explicit generation of an Output from valid evaluated information; distinct from Rebuild and source saving.

**Model Editor**: Panel for model exploration and selection. Formerly Viewer.

**Parametric Models**: Panel for model parameters and execution. Formerly Model Controls.

**View Editor**: Panel for authoring saved Views and associated presentation graphics.

**Page Editor**: Panel for authoring Page compositions.

**Text Editor**: Panel for editing authored text and code. Formerly Editor.

**File request**: Explicit agent-published instruction for the application to execute an ordered batch of supported operations on an open Project.

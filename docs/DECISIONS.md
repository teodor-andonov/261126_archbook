# Decisions

Consequential decisions and their rationale, maintained while relevant. Search headings to discover relevant records; Git preserves superseded history.

## D001 — Project independent of application

A Project is the persistent information repository, not a copy of the application checkout or an application-owned database. Separate lifecycles permit independent distribution, portability and ordinary human/agent file access. Git is optional.

## D002 — File-first, source-first authority

Authored files are authoritative and readable where practical. This preserves design intent and enables external editing, inspection and reproducibility without relying on hidden app state or a hosted service. Browser caches are not project authority.

## D003 — Stable resource identity

Use IDs independent of paths and names, discover resources from the filesystem and local descriptors. This supports moving/renaming packages without breaking semantic references and avoids maintaining a duplicate authoritative catalogue. Report ambiguous IDs.

## D004 — Modular tools and one shared context

Use Tools with explicit dependencies and one Context per workspace rather than manually wired panels or app-level visual graphs. Common data contracts allow capabilities to cooperate without direct UI coupling. Static registration suffices; no speculative plugin framework.

## D005 — Command-first operations

Named commands and shared underlying operations serve UI, keyboard and external invocation. This avoids separate implementations for different interaction surfaces and keeps meaningful effects explicit. Transient local interactions need not be public commands.

## D006 — Source, runtime and output are distinct

Persist authored information, retain evaluated information as disposable runtime state, and explicitly generate outputs. An export cannot reconstruct computational design intent. Rebuild and export remain separate so stale data and expensive work are not hidden.

## D007 — Engine-independent information

Use common model/object records and explicit geometry adapters rather than choosing a universal native geometry representation or format. Independent engines can contribute to the same selection, inspection and presentation workflow while retaining their own modelling semantics.

## D008 — Native geometry is not display geometry

Retain precise native geometry with its owning runtime and transfer display parts for visualisation. A tessellated preview must not masquerade as precise computational input. STEP exchange is the current explicit interoperability route, with limited Rhino conversion support; verify fidelity instead of promising all-to-all conversion.

## D009 — Linked representations

Saved views describe model representations; pages reference views rather than embedding disconnected screenshots as their canonical source. This maintains the connection from design information to communication, while explicit exports serve snapshot deliverables.

## D010 — Browser-only local-first distribution

Use an installable static PWA and authorised project folders, rather than a permanent application backend or required desktop installation. The goal is direct local work and simple distribution; Node and automated browser tooling remain development/test dependencies.

## D011 — File requests replace independent runtime

Use the open PWA as the shared computation and rendering host. Agents edit project files and submit ordered JSON requests, read structured results and inspect artifacts. This removes the independently distributed Node/CLI runtime and its setup burden while preserving direct source access and shared operations. Computation now depends on an open authorised workspace; the request can wait while closed. The decision was implemented in commits [16755c3](https://github.com/teodor-andonov/261126_archbook/commit/16755c38d7dc886d780c956e0284bf3d4f1d879b) and [d3b1552](https://github.com/teodor-andonov/261126_archbook/commit/d3b155266a67cefdae42a043136c840ac96a688b) and confirmed as intended architecture. It remains a HOW decision that can be reconsidered if requirements change.

Developer mode uses the same open-project browser host and commands while allowing local changes to application source. Testing and iterating on application changes in a checkout requires no PWA release.

## D012 — Authored autosave with conflict protection (superseded by D014)

Autosave edits to source, parameters, assignments, views and pages instead of a separate manual-save lifecycle. Preserve drafts on write failure or external conflict; disk changes do not silently overwrite unsaved work. This supports a continuously shared project folder.

## D013 — Dependency-aware Rebuild

Rebuild resolves necessary upstream models by default; Build All runs dependency order. Do not require a separate Rebuild with Dependencies or Remesh command. This keeps the execution workflow simple while preserving separate computation/preview internally and explicit export.

## D014 — Explicit Save and a project default View

Save is an explicit editing-panel action. Drafts survive panel changes, failed writes and external conflicts. Rebuild and export read saved files. The Model Editor uses a saved View selected by project ID reference and keeps ordinary navigation and temporary visibility local. The Inspector exposes its View properties when no object is selected.

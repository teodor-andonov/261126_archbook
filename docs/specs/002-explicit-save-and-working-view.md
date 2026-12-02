# 002 — Explicit Save and Working View

This increment supersedes the prototype's autosave behavior. See [Architecture](../ARCHITECTURE.md) and [Decision D014](../DECISIONS.md#d014--explicit-save-and-a-project-default-view).

Every docked panel has a toolbar. Save is first in Text Editor, Parametric Models, View Editor, Page Editor and Inspector. Save and Ctrl/Cmd+S write the current resource draft. The Inspector shares a structured View or Page draft with its editor. Switching resources preserves drafts. Rebuild, refresh, duplicate and export read saved project files. Changes that would discard a draft offer Save, Discard or Cancel. Write failures and external edits preserve the draft.

New projects and older projects on first open get a Working View referenced by `project.json` through `defaultViewId`. Its `models: "all"` includes future model packages. The Model Editor starts on that View and shows saved display and camera settings. On an empty object selection, its Inspector shows the active View. Ordinary Model Editor navigation and temporary visibility remain local.

Working View defaults to a transparent background, mid-grey surfaces and opaque black edges. Views expose fallback colour, opacity and visibility for the background, surfaces, surface edges and curves. Curves also have a thickness. Assigned object colours supply the base appearance when available.

Appearance rules store a geometry target and a visual property, with optional object filters and a JSON property path for grouping. The last matching rule that supplies a value wins. Explicit group values use the property values as keys. Missing keys keep the previous appearance. Random colours use the group key and an integer seed that defaults to zero. Grouping treats a multivalue property as one unordered set.

The legend is a separate View graphic. It reads the resolved colours of visible groups for a geometry target. Older View styles, analysis colours and legends remain readable. Exported View PNGs preserve background alpha, including when composited on a Page.

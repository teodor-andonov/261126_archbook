# 002 — Explicit Save and Working View

This increment supersedes the prototype's autosave behavior. See [Architecture](../ARCHITECTURE.md) and [Decision D014](../DECISIONS.md#d014--explicit-save-and-a-project-default-view).

Every docked panel has a toolbar. Save is first in Text Editor, Parametric Models, View Editor, Page Editor and Inspector. Save and Ctrl/Cmd+S write the current resource draft. The Inspector shares a structured View or Page draft with its editor. Switching resources preserves drafts. Rebuild, refresh, duplicate and export read saved project files. Changes that would discard a draft offer Save, Discard or Cancel. Write failures and external edits preserve the draft.

New projects and older projects on first open get a Working View referenced by `project.json` through `defaultViewId`. Its `models: "all"` includes future model packages. The Model Editor starts on that View and shows saved display and camera settings. On an empty object selection, its Inspector shows the active View. Ordinary Model Editor navigation and temporary visibility remain local.

Working View defaults to a transparent background, mid-grey surfaces and opaque black edges in Override mode. View appearance offers Material, Override, Random and Per property. Material uses the object's assigned colour when available. Override uses the View colours throughout. Random uses a stable colour per object. Per property groups loaded objects by a selected JSON property path. Tag combinations are independent of tag order. Records without a value use the View colours. Standalone curves use the Edges colour when the mode supplies no object colour. Surface boundaries use it in every mode.

The View Inspector uses the native colour picker and exposes background opacity from 0 to 1. Older View definitions default to opaque backgrounds. Exported View PNGs preserve alpha, including when composited on a Page.

Per-property views can give a category its own surface opacity through `analysis.opacity`. Set `analysis.legend` to `"compact"` to wrap colour swatches across the bottom left of the view. `analysis.labels` can supply display text for those swatches without changing category values.

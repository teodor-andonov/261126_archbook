# File-based agent requests

> Archived source document. Retained as historical evidence; see [current architecture](../ARCHITECTURE.md) and [Prototype 01 evaluation](../specs/001-initial-prototype.md) for reconciliation. Operational and dependency references are retained as of their recorded revision.

Archbook keeps each project in a user-selected folder. Agents use the operating system to edit authored files and publish requests. Archbook reads and writes the same folder using its browser file adapter. An explicit request can execute model code as soon as the folder is open. Opening a folder and synchronising its authored files only reads descriptors and updates the workspace.

The browser polls file paths, sizes, and modification times at two-second intervals and checks again on focus. Resource refresh preserves unsaved drafts and refreshes model freshness. The model runtime checks source content when building or exporting. Polling may slow when the browser backgrounds the tab and cannot detect an edit that preserves both size and modification time until a refresh or an operation checks the source.

The queue depends on the file adapter, command validation, and operation callbacks. It records a durable result before executing a batch and checks the result on later passes. Losing the running workspace leaves an interrupted record for recovery on reopen. Archbook shares model and presentation operations between the UI and queue. A browser lock coordinates computation for the same project ID within one origin and browser profile. Build state lives in each workspace, so keep one workspace open or include dependent operations in the same batch. Other local-first PWAs could use the same queue pattern with their own file adapters and allowlisted operations.

## Verification

- `npm test` covers queue preflight, deduplication, recovery, result-write retry, autosave conflicts, and model freshness and dependency behavior.
- `npm run verify:browser` exercises the production PWA against Chromium’s origin-private filesystem. It checks automatic source reload, conflicts, builds, exports, generated skills, offline startup, and file requests while offline. Captures go to `output/playwright/`.
- To repeat the native-folder check, copy Canopy Study to a disposable folder and open it with Chrome’s native folder picker. Use a terminal to edit an open source file and submit the request in the [review guide](261130_review-guide.md). Confirm the editor refreshes, the result appears on disk, and the artifacts open. Close the project in each tab and submit a request. Reopen the project and confirm the waiting request runs once.

On 30 November 2026, all 15 Node tests passed and the production build contained the app, demo and notices. Chrome 158.0.8127.89 on Windows completed the browser suite in 27.7 seconds and the native-folder check in 34.4 seconds. The native check confirmed that an external source edit reached the text editor, the skill upgrade preserved custom guidance, an unbuilt export failed, two tabs did not replay a batch, and a request published with the workspace closed completed on reopen. The offline batch took 10.5 seconds and wrote STEP with sidecars, 3DM, view PNG, page PNG and PDF. The workspace capture and exported sheet were visually inspected.

# Archbook development

- Keep architectural projects independent of this application checkout. Keep authored project files authoritative and use stable resource IDs across moves.
- Share project and computation operations across the workspace UI and the PWA's file request entry point. Keep file access at the adapter boundary and keep geometry engines out of core.
- Use explicit commands for project mutations, modelling and outputs. Opening a project reads descriptors. Rebuild and Export have separate entry points.
- Keep each workspace panel single-instance. Commands can also open as a temporary popup. Keep the neutral workspace theme in `src/app/theme.css` and reserve outlines for focus or selection.
- Keep Model Editor for model exploration, Parametric Models for parameters and execution, View Editor for saved graphics and annotations, Page Editor for sheet composition, and Inspector for selection properties.
- Autosave authored changes through project file adapters and preserve drafts on write failures and disk conflicts. Rebuild resolves required upstream models by default. Build All uses the shared runtime in dependency order.
- Put publishable synthetic demos in `demos/`. Keep private project inputs and disposable outputs out of version control.
- Keep routine commands to `dev`, `build`, `preview`, `test` and `verify:browser`. Build the site, demos and notices into `dist/`. GitHub Actions publishes that directory to Pages.
- Write project-level agent guidance and the skill on project creation and demo copy. Document the open-PWA workflow and the request and result formats. Keep request records under the ignored `.archbook/` folder and write agent exports to the workspace's shared `outputs/` paths.
- Record durable development decisions here. Keep background, verification records and conversation notes in `docs/`.
- Commit all existing project changes, if any, before starting an update. Commit all changes when the update is complete, and use focused intermediate commits for large updates to keep the history clean.
- Run `npm test` before handover. For meaningful UI changes inspect actual browser captures. Record verified versions, timings and limitations when they affect the result.
- After completing and verifying an update, push the committed changes to `origin/main` by default unless the user asks otherwise. A push to `main` triggers the GitHub Pages deployment workflow.

- Keep the deployed PWA manifest ID stable and unique to this app's Pages path; scope the worker and namespace caches/storage. Never use an origin-root ID for a subdirectory app.

# Archbook development

- Keep architectural projects independent of this application checkout. Keep authored project files authoritative and use stable resource IDs across moves.
- Share project and computation code across the PWA and independent runtime. Keep file access adapters at the runtime boundary and keep geometry engines out of core.
- Use explicit commands for project mutations, modelling and outputs. Opening a project reads descriptors. Rebuild and Export have separate entry points.
- Put publishable synthetic demos in `demos/`. Keep private project inputs and disposable outputs out of version control.
- Keep routine commands to `dev`, `build`, `preview`, `test` and `verify:browser`. Build the site, demos and compatible agent runtime ZIP into `dist/`. GitHub Actions publishes that directory to Pages.
- Write project-level agent guidance and the skill on project creation and demo copy. Point the skill to the compatible standalone runtime download.
- Record durable development decisions here. Keep background, verification records and conversation notes in `docs/`.
- Run `npm test` before handover. For meaningful UI changes inspect actual browser captures. Record verified versions, timings and limitations when they affect the result.

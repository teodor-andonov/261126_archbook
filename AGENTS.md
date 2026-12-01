# Archbook development

## Architecture

- Keep projects independent of this checkout, authored files authoritative and resource IDs stable across moves.
- Keep project-specific CAD scripts in the owning project's Model package. The package is the authoritative source and must run after moving the project to another folder or checkout.
- Keep geometry engines outside core; share project/computation operations across the UI and file requests. Use file adapters and explicit commands; separate Rebuild from Export. Rebuild resolves dependencies; Build All uses dependency order.
- Keep the PWA browser-only. Generate project guidance and skill on creation/copy; keep local requests, results and agent work in ignored subfolders of .agents/. Save exports beside their resource descriptor.
- Save authored changes explicitly from the editing panel. Preserve drafts on failures and external conflicts.
- Keep panels single-instance, neutral UI in `src/app/theme.css` and outlines for focus and theme colours for viewport selection. Model Editor explores models; Parametric Models executes; View/Page Editors author graphics/compositions; Inspector edits selection properties.
- Keep manifest ID unique/stable for the Pages path; scope worker and namespace caches/storage.

## Documentation

- Treat `docs/ARCHITECTURE.md` as intended reality (WHY motivation, WHAT functionality, HOW proposed realisation), specs as agreed increments, code/tests as actual reality.
- Search headings before reading; retrieve only relevant sections. Do not load full conceptual documents for orientation or recursively follow references. Use `docs/GLOSSARY.md` for terms and `docs/DECISIONS.md` for rationale.
- Follow the applicable spec in `docs/specs/` and its explicit references. Consult archive only for relevant historical evidence.
- Prefix supplementary docs/notes with `YYMMDD_`; exempt standard docs, numbered specs and required filenames. Record durable knowledge in the appropriate canonical document.

## Development and delivery

- Keep publishable synthetic demos in demos/; exclude private inputs and disposable outputs. Preserve dependency notices and corresponding source.
- Use npm scripts dev, build, preview, test and verify:browser. Build app, demos and notices into dist/.
- Commit existing project changes before updates; commit completed work with focused intermediate commits for large updates. Run npm test; for meaningful UI changes inspect actual browser captures. Report versions, timings and limitations where relevant.
- Work locally by default. Push to `origin/main` only when the user explicitly asks. Verify Pages deployment after an authorised push.

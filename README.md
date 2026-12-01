# Archbook

Archbook is a local-first architectural project environment for computational design and presentation. Humans and agents work on the same independent project folders.

Open [Archbook on GitHub Pages](https://teodor-andonov.github.io/261126_archbook/) in desktop Chrome or Edge. Use **Copy sample project to an empty folder** to try the synthetic Canopy Study.

## Development

Use Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Serve the app locally with live updates. |
| `npm run build` | Build the static app, demos and dependency notices into dist/. |
| `npm run preview` | Serve the production build at http://127.0.0.1:4387/. |
| `npm test` | Run automated project, runtime, request queue and geometry tests. |
| `npm run verify:browser` | Exercise the production app in Chromium while preview is running; captures/exports in output/playwright/. |

Pushes to main run tests and build in GitHub Actions and publish dist/ to GitHub Pages. Normal PWA use needs no Node installation.

## Work with an agent

Open a trusted project in Archbook and give the agent access to that folder. The agent edits project files directly and publishes JSON requests under .agents/requests/; the open PWA executes supported operations and writes matching results under .agents/results/ and saves exports beside the Model, View or Page descriptor. Requests can execute project model code, so share write access only with trusted agents. No standalone Archbook runtime is required.

New projects and demo copies include the Archbook skill. For existing projects, run **Update Archbook agent skill** in Commands. See the [walkthrough and request example](docs/archive/261130_review-guide.md) for practical usage.

## Documentation

- [Architecture](docs/ARCHITECTURE.md): complete intended application, WHY/WHAT/HOW.
- [Glossary](docs/GLOSSARY.md): canonical domain vocabulary.
- [Decisions](docs/DECISIONS.md): consequential choices and rationale.
- [Prototype 01](docs/specs/001-initial-prototype.md): original increment, verification and limitations; concluded, not fully accepted.
- [Archived file-agent workflow](docs/archive/261130_file-agent-workflow.md): protocol and verification record.
- [Dependency notices and corresponding source](docs/archive/261130_dependencies.md): technical/licensing reference.

Historical material is retained in docs/archive/; do not treat historical implementation plans as current architecture.

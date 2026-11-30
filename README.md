# Archbook

Archbook is a local Chromium workspace for computational architectural design and presentation. Each architectural project lives in its own folder.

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
| `npm run build` | Build the static app, demos and dependency notices into `dist/`. |
| `npm run preview` | Serve the production build at `http://127.0.0.1:4387/`. |
| `npm test` | Run automated project and geometry tests. |
| `npm run verify:browser` | Exercise the production app in Chromium while preview is running. Captures and exports go to `output/playwright/`. |

Pushes to `main` run the tests and build in GitHub Actions, which publishes `dist/` to GitHub Pages. The checked-in Canopy Study under `demos/` is served during development and copied into the production build.

## Running Archbook with an agent

Open a trusted project in Archbook and give the agent access to that folder. The agent edits the project's files directly. For computation, it publishes JSON in `.archbook/requests/` and reads the response in `.archbook/results/`. Archbook writes exports to `outputs/`, whether they come from the UI or a file request. The agent uses ordinary file operations and needs no Archbook installation or browser control.

New projects and demo copies include the Archbook skill. In an existing project, run **Update Archbook agent skill** from Commands.

- [Review and file request guide](docs/review-guide.md)
- [File request architecture and verification](docs/file-agent-workflow.md)
- [Application definition](docs/archbook-application-definition.md)
- [Original prototype brief](docs/archbook-01-prototype-brief.md)
- [Prototype 01 implementation and verification](docs/implementation-plan.md)
- [Dependency notices and source](docs/dependencies.md)

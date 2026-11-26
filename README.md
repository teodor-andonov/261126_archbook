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
| `npm run build` | Build the static app, demos and agent runtime download into `dist/`. |
| `npm run preview` | Serve the production build at `http://127.0.0.1:4387/`. |
| `npm test` | Run automated project and geometry tests. |
| `npm run verify:browser` | Exercise the production app in Chromium while preview is running. Captures and exports go to `output/playwright/`. |

Pushes to `main` run the tests and build in GitHub Actions, which publishes `dist/` to GitHub Pages. The checked-in Canopy Study under `demos/` is served during development and copied into the production build.

## Running Archbook with an agent

New projects and copies of the demo contain an `AGENTS.md` that points to the Archbook skill. The skill links to the compatible runtime ZIP and gives setup and execution instructions. Extract the ZIP into the project's `.archbook/runtime/` and run the skill's setup script. The independent runner uses Node.js, with Chromium required for view and page exports.

- [Review and agent setup guide](docs/review-guide.md)
- [Application definition](docs/archbook-application-definition.md)
- [Original prototype brief](docs/archbook-01-prototype-brief.md)
- [Prototype 01 implementation and verification](docs/implementation-plan.md)
- [Dependency notices and source](docs/dependencies.md)

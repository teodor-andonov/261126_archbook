# Archbook

Archbook is a local Chromium workspace for computational architectural design and presentation. This repository contains the application and a synthetic Canopy Study. Each architectural project lives in its own folder.

- [Review guide](docs/review-guide.md)
- [Application definition](docs/archbook-application-definition.md)
- [Original prototype brief](docs/archbook-01-prototype-brief.md)
- [Prototype 01 implementation and verification](docs/implementation-plan.md)

## Development

Use Node.js 22.18 or newer. Open the development URL in desktop Chromium or Edge.

```powershell
npm ci
npm run dev
npm test
```

To build a local Windows review package and the independent runtime:

```powershell
npm run build
npm run package
```

`npm run preview -- --port 4387` serves the production build. Run `npm run verify:browser` against that build for the integrated browser workflow. Outputs and screenshots are written to `output/playwright/`.

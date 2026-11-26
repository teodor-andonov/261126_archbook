# Archbook

Archbook is a file-first workspace for computational architectural design and presentation. This repository contains the application and its development fixtures. Architectural projects live in their own folders.

- [Application definition](docs/archbook-application-definition.md)
- [Archbook 01 prototype brief](docs/archbook-01-prototype-brief.md)
- [Implementation plan](docs/implementation-plan.md)

## Run the initial project discovery check

Use Node.js to inspect the synthetic fixture and run the tests. The starter has zero npm dependencies.

```powershell
node src/cli/inspect-project.js examples/discovery
npm test
```

The inspection command reads project and model descriptors, discovers nested packages, and reports invalid descriptors, duplicate IDs and unresolved model input references. It exits with a failure code if it finds errors. The PWA, model execution and presentation tools are future increments.

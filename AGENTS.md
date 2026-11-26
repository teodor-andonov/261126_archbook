# Archbook development

Read [the application definition](docs/archbook-application-definition.md), [the prototype brief](docs/archbook-01-prototype-brief.md) and [the implementation plan](docs/implementation-plan.md) before changing the design. Think from first principles and give an honest assessment of trade-offs.

- Keep architectural projects independent of this application checkout. Keep authored project files authoritative and use stable resource IDs across moves.
- Share project and computation code across the PWA and independent runtime. Keep file access adapters at the runtime boundary and keep geometry engines out of core.
- Use explicit commands for project mutations, modelling and outputs. Opening a project reads descriptors. Rebuild and Export have separate entry points.
- Use synthetic or authorised fixture data. Keep private project inputs and disposable outputs out of version control.
- Run `npm test` before handover. For meaningful UI changes inspect actual browser captures. Record verified versions, timings and limitations when they affect the result.

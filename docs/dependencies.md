# Archbook dependency notices and source

Archbook uses pinned packages from `package-lock.json`. The production build and the independent runtime ZIP include the upstream notices. Engine versions are SMLib WASM 0.6.2, Replicad and its OpenCascade build 1.2.1, and McNeel rhino3dm.js 9.2.0-beta.2.

- [ClassCAD SMLib JavaScript and WASM source for 0.6.2](https://github.com/awv-informatik/smlibpy/tree/a6320aa21df7c7fa4980e10ed5a94f5bcd94ce65)
- [NVIDIA USD-BRep and SMLib upstream](https://github.com/NVIDIA-Omniverse/usd-brep)
- [McNeel rhino3dm.js and openNURBS bindings](https://github.com/mcneel/rhino3dm)
- [Original Modular Studio layout modules at the reused revision](https://github.com/teodor-andonov/261114_testlab/tree/4cd4089129593e084af1646e6d2a4ab54c8b7905/261116_modular-studio)

Archbook uses `replicad-opencascadejs` under LGPL 2.1. Its license is included under `notices/replicad-opencascadejs/`. The public site serves the corresponding source and build configuration alongside the compiled app and runtime download.

| Source | Hosted archive | Upstream revision |
| --- | --- | --- |
| Replicad 1.2.1 and its custom binding configuration | [Archive](https://teodor-andonov.github.io/261126_archbook/notices/source/replicad-1.2.1.tar.gz) | [Replicad 1.2.1](https://github.com/sgenoud/replicad/tree/5e4ad9bb5a35bb9ae0571e91c25fa1897ba0570c) |
| OpenCascade.js 3.1.0 tools, dependency pins, and patches | [Archive](https://teodor-andonov.github.io/261126_archbook/notices/source/opencascade-js-3.1.0.tar.gz) | [OpenCascade.js 3.1.0](https://github.com/taucad/opencascade.js/tree/341fa789f49ce73db76a0209d89ae518cc64a52d) |
| Open CASCADE Technology 8.0.1 kernel | [Archive](https://teodor-andonov.github.io/261126_archbook/notices/source/occt-8.0.1.tar.gz) | [OCCT 8.0.1](https://github.com/Open-Cascade-SAS/OCCT/tree/b8f597c677811d1f9f4d8a97f5ae2825c0353a42) |

To use a modified OpenCascade library, replace `replicad-opencascadejs` in the project's runtime `node_modules/` for Node geometry commands. For browser or renderer use, rebuild from the [Archbook source](https://github.com/teodor-andonov/261126_archbook) with the compatible replacement package.

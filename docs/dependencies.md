# Archbook 01 dependency sources

The local review build uses pinned packages from `package-lock.json`. Engine versions are SMLib WASM 0.6.2, Replicad and its OpenCascade build 1.2.1, and McNeel rhino3dm.js 9.2.0-beta.2. The package includes the upstream notices shipped with those dependencies.

- [ClassCAD SMLib JavaScript and WASM source](https://github.com/awv-informatik/smlibpy)
- [NVIDIA USD-BRep and SMLib upstream](https://github.com/NVIDIA-Omniverse/usd-brep)
- [Replicad and its OpenCascade build source](https://github.com/sgenoud/replicad)
- [OpenCascade source](https://github.com/Open-Cascade-SAS/OCCT)
- [McNeel rhino3dm.js and openNURBS bindings](https://github.com/mcneel/rhino3dm)
- [Original Modular Studio layout modules at the reused revision](https://github.com/teodor-andonov/261114_testlab/tree/4cd4089129593e084af1646e6d2a4ab54c8b7905/261116_modular-studio)

The Rhino exporter uses exact STEP as exchange data and browser OpenCascade and Rhino WASM modules. The browser build contains the engine WASM assets separately. This is a local review build. Evaluate the bundled third-party source and notice obligations before any public distribution.

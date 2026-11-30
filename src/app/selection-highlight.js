import * as THREE from 'three';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';

export function viewerSelectionColor(canvas) {
  return getComputedStyle(canvas).color;
}

export function createSelectionHighlight(renderer, scene, camera, width, height) {
  const outline = new OutlinePass(new THREE.Vector2(width, height), scene, camera);
  outline.edgeStrength = 2;
  outline.edgeThickness = 1;
  outline.hiddenEdgeColor.set(0x000000);
  // Keep the outline's additive RGB blend without darkening a transparent background.
  outline.overlayMaterial.setValues({
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const tint = new THREE.Color();

  return {
    resize(width, height) { outline.setSize(width, height); },
    draw(camera, selected, color) {
      tint.setStyle(color);
      outline.renderCamera = camera;
      outline.visibleEdgeColor.copy(tint);
      // OutlinePass supports meshes. Tint lines and points through their regular materials.
      outline.selectedObjects = selected.filter((item) => item.isMesh);
      const original = selected.map(({ material }) => material.color.clone());
      try {
        selected.forEach(({ material, isMesh }) => {
          material.color.lerp(tint, isMesh ? 0.3 : 0.85);
          if (isMesh) {
            // Give the tint priority over coincident reference surfaces in the main pass.
            material.polygonOffset = true;
            material.polygonOffsetFactor = -1;
            material.polygonOffsetUnits = camera.isOrthographicCamera ? 0 : -2;
          }
        });
        renderer.render(scene, camera);
        // Blend over the existing framebuffer to preserve the viewer's transparent clear colour.
        if (outline.selectedObjects.length) outline.render(renderer, null, null, 0, false);
      } finally {
        outline.selectedObjects = [];
        selected.forEach(({ material, isMesh }, index) => {
          material.color.copy(original[index]);
          if (isMesh) material.polygonOffset = false;
        });
      }
    },
    dispose() { outline.dispose(); },
  };
}

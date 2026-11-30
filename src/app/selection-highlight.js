import * as THREE from 'three';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';

export function viewerSelectionColor(canvas) {
  return getComputedStyle(canvas).color;
}

export function createSelectionHighlight(renderer, scene, camera, width, height) {
  const outline = new OutlinePass(new THREE.Vector2(width, height), scene, camera);
  // Keep the outline's additive RGB blend without darkening a transparent background.
  outline.overlayMaterial.setValues({
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const accent = new THREE.Color();

  return {
    resize(width, height) { outline.setSize(width, height); },
    draw(camera, selected, color) {
      accent.setStyle(color);
      outline.renderCamera = camera;
      outline.visibleEdgeColor.copy(accent);
      outline.hiddenEdgeColor.copy(accent).multiplyScalar(0.25);
      outline.selectedObjects = selected.filter((item) => item.isMesh);
      // OutlinePass supports meshes. Lines and points use their material colour.
      const primitives = selected.filter((item) => !item.isMesh);
      const original = primitives.map(({ material }) => material.color.clone());
      try {
        for (const { material } of primitives) material.color.copy(accent);
        renderer.render(scene, camera);
        // Blend over the existing framebuffer to preserve the viewer's transparent clear colour.
        if (outline.selectedObjects.length) outline.render(renderer, null, null, 0, false);
      } finally {
        outline.selectedObjects = [];
        primitives.forEach(({ material }, index) => material.color.copy(original[index]));
      }
    },
    dispose() { outline.dispose(); },
  };
}

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { defaultCamera, viewStyle } from '../tools/project/views.js';
import { recordColor, viewColorAnalysis } from './view-colors.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const objectKey = ({ modelId, id }) => JSON.stringify([modelId, id]);
export function objectKeys(records) {
  const aliases = new Map(records.filter(({ rhinoGuid }) => rhinoGuid)
    .map((record) => [objectKey({ modelId: record.modelId, id: record.rhinoGuid }), objectKey(record)]));
  return (reference) => {
    const key = typeof reference === 'string' ? reference : objectKey(reference);
    return aliases.get(key) ?? key;
  };
}
export const annotationKey = (annotation, index) => annotation.id ?? 'legacy:' + index;

const vector = (value) => new THREE.Vector3(...value);

function outlineAnnotationPath(context, path, color, width = 0) {
  if (!color) return;
  context.save();
  context.lineCap = context.lineJoin = 'round';
  context.strokeStyle = color;
  context.lineWidth = width + 3;
  context.stroke(path);
  context.restore();
}

function filterRecord(record, filter) {
  if (filter.type && record.type !== filter.type) return false;
  if (filter.group && !record.groups?.includes(filter.group)) return false;
  if (!filter.attribute) return true;
  const actual = record.attributes?.[filter.attribute];
  if (filter.operator === 'gt') return typeof actual === 'number' && actual > filter.value;
  if (filter.operator === 'lt') return typeof actual === 'number' && actual < filter.value;
  if (filter.operator === 'neq') return actual !== filter.value;
  return actual === filter.value;
}

export function createScene(upAxis = 'Z', { forExport = false } = {}) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true, antialias: true, preserveDrawingBuffer: forExport, logarithmicDepthBuffer: true,
  });
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#777777', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 2.0);
  sun.position.set(100, -160, 260);
  scene.add(sun);
  const objects = new THREE.Group();
  scene.add(objects);
  const anchors = new Map();
  const bounds = new THREE.Box3();
  const boundsCentre = new THREE.Vector3();
  const boundsHalfSize = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const items = [];
  const batches = [];
  const materials = new Map();
  let frameRequest;
  let camera;
  let controls;
  let changeListener;
  let navigationEnabled = true;
  let annotationHits = [];
  let width = 1, height = 1;
  let settings = defaultCamera;
  let data = {};
  let colorAnalysis;
  let resolveKey = objectKey;
  let selectionColor;
  let selectedKeys = new Set();

  function updateCamera() {
    const aspect = width / height;
    const distance = settings.verticalSize ?? 220;
    if (camera?.isOrthographicCamera) {
      camera.left = -distance * aspect / 2;
      camera.right = distance * aspect / 2;
      camera.top = distance / 2;
      camera.bottom = -distance / 2;
    } else if (camera) camera.aspect = aspect;
    camera?.updateProjectionMatrix();
  }

  function fitClippingPlanes() {
    if (bounds.isEmpty()) return;
    camera.getWorldDirection(direction);
    const centre = direction.dot(offset.copy(boundsCentre).sub(camera.position));
    const extent = Math.abs(direction.x) * boundsHalfSize.x + Math.abs(direction.y) * boundsHalfSize.y
      + Math.abs(direction.z) * boundsHalfSize.z;
    const padding = Math.max(1, extent * 0.05);
    const far = Math.max(1, centre + extent + padding);
    const near = Math.max(camera.isOrthographicCamera ? 0 : far * 1e-7, centre - extent - padding);
    if (near === camera.near && far === camera.far) return;
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }

  function setCamera(value) {
    settings = { ...defaultCamera, ...value };
    const old = controls;
    const orthographic = settings.projection === 'orthographic';
    camera = orthographic
      ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1e8)
      : new THREE.PerspectiveCamera(38, width / height, 0.1, 1e8);
    camera.up.copy(vector(settings.up ?? (upAxis === 'Y' ? [0, 1, 0] : [0, 0, 1])));
    camera.position.copy(vector(settings.position));
    camera.lookAt(vector(settings.target));
    updateCamera();
    if (old) {
      old.dispose();
      connectControls();
    }
    fitClippingPlanes();
    draw();
  }

  function snapshot() {
    const target = controls?.target.toArray() ?? settings.target;
    return {
      projection: camera.isOrthographicCamera ? 'orthographic' : 'perspective',
      position: camera.position.toArray(), target,
      verticalSize: (settings.verticalSize ?? 220) / (camera.zoom || 1),
      up: camera.up.toArray(),
    };
  }

  function connectControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = navigationEnabled;
    controls.target.copy(vector(settings.target));
    controls.update();
    controls.addEventListener('change', draw);
  }

  function clearBatches() {
    objects.clear();
    for (const batch of batches) batch.geometry.dispose();
    batches.length = 0;
  }

  function clear() {
    clearBatches();
    for (const item of items) item.geometry.dispose();
    for (const material of materials.values()) material.dispose();
    materials.clear();
    items.length = 0;
    anchors.clear();
    bounds.makeEmpty();
  }

  function appearance(kind, color, opacity, lineWidth = 1) {
    const key = [kind, color?.isColor ? color.getHexString() : color, opacity, lineWidth].join(':');
    if (!materials.has(key)) {
      const base = { color, opacity, transparent: opacity < 1 || kind === 'line', depthWrite: opacity >= 1 && kind !== 'line' };
      const material = kind === 'mesh'
        ? new THREE.MeshStandardMaterial({ ...base, roughness: 0.78, side: THREE.DoubleSide, flatShading: true,
          polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
        : kind === 'point'
          ? new THREE.PointsMaterial({ ...base, size: 5, sizeAttenuation: false })
          : new LineMaterial({ ...base, alphaToCoverage: true, linewidth: lineWidth, resolution: new THREE.Vector2(width, height) });
      if (kind === 'line') {
        // Leave a small depth margin for strokes on a surface. The log-depth
        // shader writes depth explicitly, so ordinary polygon offset cannot do this.
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <logdepthbuf_fragment>', `
            #include <logdepthbuf_fragment>
            #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
              gl_FragDepth = max(0.0, gl_FragDepth - 0.0000002);
            #endif
          `);
        };
      }
      materials.set(key, material);
    }
    return materials.get(key);
  }

  function lineItem(lines, material) {
    const geometry = new LineSegmentsGeometry().setPositions(lines);
    geometry.computeBoundingBox();
    return new LineSegments2(geometry, material);
  }

  function updateDrawables() {
    clearBatches();
    const groups = new Map();
    for (const item of items) {
      const { kind, base, width: lineWidth } = item.userData;
      if (selectedKeys.has(item.userData.selectionKey) && selectionColor && base.opacity > 0) {
        const color = kind === 'mesh' ? base.color.clone().lerp(new THREE.Color(selectionColor), 0.65) : selectionColor;
        item.material = appearance(kind, color, Math.max(base.opacity, kind === 'mesh' ? 0.8 : 1), lineWidth);
        objects.add(item);
      } else {
        item.material = base;
        if (kind === 'point' || (kind === 'mesh' && base.transparent)) { objects.add(item); continue; }
        const key = base.id + ':' + item.renderOrder;
        if (!groups.has(key)) groups.set(key, { kind, base, order: item.renderOrder, items: [] });
        groups.get(key).items.push(item);
      }
    }
    for (const group of groups.values()) {
      const { kind, base, order, items: groupItems } = group;
      if (groupItems.length === 1) { objects.add(groupItems[0]); continue; }
      let batch;
      if (kind === 'mesh') {
        batch = new THREE.Mesh(mergeGeometries(groupItems.map(({ geometry }) => geometry)), base);
      } else {
        const lines = new Float32Array(groupItems.reduce((length, item) => length + item.userData.lines.length, 0));
        let offset = 0;
        for (const item of groupItems) { lines.set(item.userData.lines, offset); offset += item.userData.lines.length; }
        batch = lineItem(lines, base);
      }
      batch.renderOrder = order;
      batches.push(batch);
      objects.add(batch);
    }
  }

  function addGeometry(part, color, style, record) {
    const key = objectKey(record);
    const bounds = anchors.get(key) ?? new THREE.Box3();
    const surfaceColor = color ?? style.surface ?? '#b6b6b6';
    if (part.positions?.length && part.indices?.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox);
      const material = appearance('mesh', surfaceColor, style.opacity ?? 1);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData = { record, selectionKey: key, kind: 'mesh', base: material };
      items.push(mesh);
    }
    const boundary = part.boundary ?? Boolean(part.positions?.length);
    let lines = part.lines;
    if (!lines?.length && boundary && part.inferEdges !== false && style.edges !== false && part.indices?.length) {
      const edges = new THREE.EdgesGeometry(items.at(-1).geometry, 22);
      lines = edges.getAttribute('position').array;
      edges.dispose();
    }
    if (lines?.length && (!boundary || style.edges !== false)) {
      const lineWidth = boundary ? 1 : 2;
      const edgeColor = style.edge ?? '#444444';
      const material = appearance('line', boundary ? edgeColor : color ?? edgeColor,
        boundary ? style.edgeOpacity ?? 0.65 : style.curveOpacity ?? style.edgeOpacity ?? 1, lineWidth);
      const item = lineItem(lines, material);
      item.renderOrder = boundary ? 1 : 2;
      item.userData = { record, selectionKey: key, kind: 'line', base: material, boundary, lines, width: lineWidth };
      items.push(item);
      bounds.union(item.geometry.boundingBox);
    }
    if (part.points?.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(part.points, 3));
      geometry.computeBoundingBox();
      const material = appearance('point', surfaceColor, 1);
      const item = new THREE.Points(geometry, material);
      item.userData = { record, selectionKey: key, kind: 'point', base: material };
      items.push(item);
      bounds.union(geometry.boundingBox);
    }
    anchors.set(key, bounds);
  }

  function setRecords(records, view = {}, interactive = {}) {
    clear();
    data = view;
    const style = viewStyle(view);
    colorAnalysis = viewColorAnalysis(style, view.analysis);
    resolveKey = objectKeys(records);
    const opacity = view.style?.backgroundOpacity;
    renderer.setClearColor(view.style?.background ?? '#f2f2f2',
      Number.isFinite(opacity) ? THREE.MathUtils.clamp(opacity, 0, 1) : 1);
    const wanted = Array.isArray(view.models) ? new Set(view.models) : null;
    const hidden = new Set([...(view.hidden ?? []), ...(interactive.hidden ?? [])].map(resolveKey));
    const selected = new Set((interactive.selection ?? []).map(resolveKey));
    const highlights = new Set((view.highlights ?? []).map(resolveKey));
    records.forEach((record) => {
      const key = objectKey(record);
      if ((wanted && !wanted.has(record.modelId)) || hidden.has(key) ||
          (interactive.isolated && !selected.has(key)) || !(view.filters ?? []).every((rule) => filterRecord(record, rule))) return;
      const color = highlights.has(key) ? '#2563eb' : recordColor(record, key, style, colorAnalysis);
      const categoryOpacity = colorAnalysis?.opacity?.[record.attributes?.[colorAnalysis.attribute]];
      const objectStyle = Number.isFinite(categoryOpacity)
        ? { ...style, opacity: THREE.MathUtils.clamp(categoryOpacity, 0, 1) } : style;
      for (const part of record.parts) addGeometry(part, color, objectStyle, record);
    });
    for (const box of anchors.values()) bounds.union(box);
    bounds.getCenter(boundsCentre);
    bounds.getSize(boundsHalfSize).multiplyScalar(0.5);
    updateDrawables();
    draw();
  }

  function drawNow() {
    if (!camera) return;
    fitClippingPlanes();
    renderer.render(scene, camera);
  }

  function draw() {
    if (forExport || frameRequest !== undefined) return;
    frameRequest = requestAnimationFrame(() => {
      frameRequest = undefined;
      drawNow();
      changeListener?.();
    });
  }

  function setSelection(references, color) {
    const next = new Set(references.map(resolveKey));
    if (color === selectionColor && next.size === selectedKeys.size && [...next].every((key) => selectedKeys.has(key))) return;
    const redraw = next.size || selectedKeys.size;
    selectionColor = color;
    selectedKeys = next;
    if (redraw) { updateDrawables(); draw(); }
  }

  function resize(w, h) {
    width = Math.max(1, Math.round(w));
    height = Math.max(1, Math.round(h));
    renderer.setSize(width, height, false);
    for (const material of materials.values()) if (material.isLineMaterial) material.resolution.set(width, height);
    updateCamera();
    draw();
  }

  function frame(selection) {
    const chosen = selection?.length ? selection.map(resolveKey) : [...anchors.keys()];
    const bounds = new THREE.Box3();
    chosen.forEach((key) => { if (anchors.has(key)) bounds.union(anchors.get(key)); });
    if (bounds.isEmpty()) return;
    const target = bounds.getCenter(new THREE.Vector3());
    const diagonal = Math.max(1, bounds.getSize(new THREE.Vector3()).length());
    const direction = camera.position.clone().sub(vector(snapshot().target)).normalize();
    setCamera({ ...snapshot(), target: target.toArray(),
      position: target.clone().addScaledVector(direction, diagonal * 1.65).toArray(), verticalSize: diagonal * 1.1 });
  }

  function pointerRay(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    const ray = new THREE.Raycaster();
    const span = camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom
      : 2 * camera.position.distanceTo(vector(snapshot().target)) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    ray.params.Line2 = { threshold: 6 };
    ray.params.Points.threshold = span / Math.max(1, rect.height) * 6;
    ray.setFromCamera(pointer, camera);
    return ray;
  }

  function pick(event) {
    const ray = pointerRay(event);
    const candidates = items.filter(({ userData, material }) => !userData.boundary && material.opacity > 0);
    const hits = ray.intersectObjects(candidates, false);
    const surface = hits.find(({ object }) => object.isMesh);
    const depthTolerance = !surface ? 0 : camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom / height
      : 2 * surface.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / height;
    const primitive = hits.find(({ object, distance }) => !object.isMesh &&
      (!surface || distance <= surface.distance + depthTolerance));
    return (primitive ?? surface)?.object.userData.record;
  }

  function annotationPosition(event) {
    const ray = pointerRay(event);
    const hit = ray.intersectObjects(items.filter(({ material }) => material.opacity > 0), false)[0];
    if (hit) return hit.point.toArray();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), vector(snapshot().target));
    return ray.ray.intersectPlane(plane, new THREE.Vector3())?.toArray();
  }

  function project(position) {
    const p = vector(position).project(camera);
    return [(p.x + 1) * width / 2, (1 - p.y) * height / 2];
  }

  function pickAnnotation(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    const x = (event.clientX - rect.left) * width / rect.width;
    const y = (event.clientY - rect.top) * height / rect.height;
    return annotationHits.findLast(({ bounds, segment }) => {
      if (bounds) return x >= bounds[0] && x <= bounds[2] && y >= bounds[1] && y <= bounds[3];
      const [[ax, ay], [bx, by]] = segment;
      const dx = bx - ax, dy = by - ay;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(x - ax - t * dx, y - ay - t * dy) <= 7;
    })?.key;
  }

  function overlay(context, { annotationId, selectionColor, pending } = {}) {
    annotationHits = [];
    const fontSize = Math.max(11, Math.min(width, height) * 0.025);
    context.font = fontSize + 'px Arial';
    context.textBaseline = 'middle';
    for (const [index, annotation] of (data.annotations ?? []).entries()) {
      const key = annotationKey(annotation, index);
      const bounds = annotation.object && anchors.get(resolveKey(annotation.object));
      if (annotation.object && (!bounds || bounds.isEmpty())) continue;
      const at = annotation.at ?? (bounds && bounds.getCenter(new THREE.Vector3()).toArray());
      const highlight = annotationId === key ? selectionColor : undefined;
      context.strokeStyle = context.fillStyle = annotation.color ?? '#24372e';
      context.lineWidth = Math.max(1, fontSize * 0.09);
      if (annotation.from && annotation.to) {
        const from = project(annotation.from);
        const to = project(annotation.to);
        annotationHits.push({ key, segment: [from, to] });
        const shaft = new Path2D();
        shaft.moveTo(...from);
        shaft.lineTo(...to);
        outlineAnnotationPath(context, shaft, highlight, context.lineWidth);
        let head;
        if (annotation.type === 'arrow') {
          const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
          head = new Path2D();
          head.moveTo(...to);
          for (const offset of [-0.55, 0.55]) head.lineTo(to[0] - 10 * Math.cos(angle + offset), to[1] - 10 * Math.sin(angle + offset));
          head.closePath();
          outlineAnnotationPath(context, head, highlight);
        }
        context.stroke(shaft);
        if (head) context.fill(head);
      }
      if (at) {
        const [x, y] = project(at);
        const labelWidth = annotation.text ? context.measureText(annotation.text).width + 10 : 6;
        const rectangle = [x - 5, y - fontSize / 2 - 7, x + labelWidth, y + 7];
        annotationHits.push({ key, bounds: rectangle });
        if (annotation.type === 'point' || annotation.object) {
          const dot = new Path2D();
          dot.arc(x, y, 2.5, 0, Math.PI * 2);
          outlineAnnotationPath(context, dot, highlight);
          context.fill(dot);
        }
        if (annotation.text) {
          context.save();
          if (highlight) context.lineJoin = 'round';
          context.globalAlpha = highlight ? 1 : data.style?.backgroundOpacity ?? 1;
          context.strokeStyle = highlight ?? data.style?.background ?? '#f2f2f2';
          context.lineWidth = highlight ? 3 : 4;
          context.strokeText(annotation.text, x + 7, y - 4);
          context.restore();
          context.fillText(annotation.text, x + 7, y - 4);
        }
      }
    }
    if (colorAnalysis?.legend) {
      const analysis = colorAnalysis;
      const entries = Object.entries(analysis.categories ?? {});
      if (analysis.range) entries.push([String(analysis.range[0]), analysis.from ?? '#d7dfd0'], [String(analysis.range[1]), analysis.to ?? '#b4513a']);
      let y = height - (entries.length + 1) * fontSize * 1.4;
      let x = fontSize;
      context.fillStyle = '#263a31';
      if (analysis.legend === 'compact') {
        const rowHeight = fontSize * 1.5;
        const rows = [[]];
        const measure = (label) => context.measureText(analysis.labels?.[label] ?? label).width + fontSize * 2;
        let rowWidth = 0;
        for (const entry of entries) {
          const entryWidth = measure(entry[0]);
          if (rowWidth && rowWidth + entryWidth > width - 2 * fontSize) {
            rows.push([]);
            rowWidth = 0;
          }
          rows.at(-1).push(entry);
          rowWidth += entryWidth;
        }
        y = height - fontSize - (rows.length - 1) * rowHeight;
        for (const row of rows) {
          x = fontSize;
          for (const [label, color] of row) {
            context.fillStyle = color;
            context.fillRect(x, y - fontSize * 0.35, fontSize * 0.7, fontSize * 0.7);
            context.fillStyle = '#263a31';
            context.fillText(analysis.labels?.[label] ?? label, x + fontSize, y);
            x += measure(label);
          }
          y += rowHeight;
        }
      } else {
        context.fillText(analysis.attribute, x, y);
        for (const [label, color] of entries) {
          y += fontSize * 1.35;
          context.fillStyle = color;
          context.fillRect(x, y - fontSize * 0.38, fontSize * 0.8, fontSize * 0.76);
          context.fillStyle = '#263a31';
          context.fillText(label, x + fontSize + 3, y);
        }
      }
    }
    if (pending) {
      const [x, y] = project(pending);
      context.fillStyle = '#444';
      context.fillRect(x - 3, y - 3, 6, 6);
    }
  }

  setCamera(settings);
  return {
    canvas: renderer.domElement, resize, drawNow, setCamera, snapshot, setRecords, setSelection, frame, pick, connectControls, overlay,
    annotationPosition, pickAnnotation,
    onChange(callback) { changeListener = callback; },
    setNavigationEnabled(enabled) { navigationEnabled = enabled; if (controls) controls.enabled = enabled; },
    dispose() {
      if (frameRequest !== undefined) cancelAnimationFrame(frameRequest);
      controls?.dispose(); clear(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}

export async function renderViewImage(view, records, width, height, upAxis) {
  const stage = createScene(upAxis, { forExport: true });
  try {
    stage.resize(width, height);
    stage.setCamera(view.camera);
    stage.setRecords(records, view);
    stage.drawNow();
    const result = document.createElement('canvas');
    result.width = width;
    result.height = height;
    const context = result.getContext('2d');
    context.drawImage(stage.canvas, 0, 0);
    stage.overlay(context);
    return result;
  } finally {
    stage.dispose();
  }
}

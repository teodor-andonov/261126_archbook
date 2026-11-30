import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { defaultCamera } from '../tools/project/views.js';
import { createSelectionHighlight } from './selection-highlight.js';

const colors = ['#829f93', '#c4795c', '#798ea2', '#a99a79', '#a78eae', '#789f9e'];
export const objectKey = ({ modelId, id }) => JSON.stringify([modelId, id]);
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

function recordColor(record, index, view) {
  const { analysis, style = {} } = view;
  const value = record.attributes?.[analysis?.attribute];
  if (analysis?.categories?.[value]) return analysis.categories[value];
  if (typeof value === 'number' && analysis?.range?.length === 2) {
    const [min, max] = analysis.range;
    const t = THREE.MathUtils.clamp((value - min) / (max - min || 1), 0, 1);
    return new THREE.Color(analysis.from ?? '#d7dfd0').lerp(new THREE.Color(analysis.to ?? '#b4513a'), t);
  }
  if (style.mode === 'white') return '#f4f5f1';
  if (style.mode === 'clay') return '#d6baaa';
  if (style.mode === 'random') return colors[index % colors.length];
  if (style.mode === 'uniform') return style.surface ?? '#b6b6b6';
  return record.attributes?.color ?? style.surface ?? '#b6b6b6';
}

export function createScene(upAxis = 'Z', canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#777777', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 2.0);
  sun.position.set(100, -160, 260);
  scene.add(sun);
  const objects = new THREE.Group();
  scene.add(objects);
  const anchors = new Map();
  let camera;
  let controls;
  let changeListener;
  let navigationEnd;
  let navigationEnabled = true;
  let annotationHits = [];
  let width = 1, height = 1;
  let settings = defaultCamera;
  let data = {};
  let selection;
  let selectionColor;
  let selectedKeys = new Set();
  let selectionHighlight;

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

  function setCamera(value) {
    settings = { ...defaultCamera, ...value };
    const old = controls;
    const orthographic = settings.projection === 'orthographic';
    if (camera && Boolean(camera.isOrthographicCamera) !== orthographic) {
      selectionHighlight?.dispose();
      selectionHighlight = undefined;
    }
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
    controls.addEventListener('change', () => { draw(); changeListener?.(); });
    controls.addEventListener('end', () => navigationEnd?.());
  }

  function clear() {
    for (const item of [...objects.children]) {
      item.removeFromParent();
      item.geometry.dispose();
      item.material.dispose();
    }
    anchors.clear();
  }

  function addGeometry(part, color, style, record) {
    const key = objectKey(record);
    const bounds = anchors.get(key) ?? new THREE.Box3();
    if (part.positions?.length && part.indices?.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox);
      const alpha = style.opacity ?? 1;
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        color, roughness: 0.78, side: THREE.DoubleSide, flatShading: true, opacity: alpha, transparent: alpha < 1,
      }));
      mesh.userData.record = record;
      mesh.userData.selectionKey = key;
      objects.add(mesh);
      if (!part.lines?.length && style.edges !== false) {
        const opacity = style.edgeOpacity ?? 0.72;
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 22),
          new THREE.LineBasicMaterial({ color: style.edge ?? '#444444', transparent: opacity < 1, opacity }));
        edges.userData.selectionKey = key;
        objects.add(edges);
      }
    }
    for (const kind of ['lines', 'points']) {
      if (!part[kind]?.length || (kind === 'lines' && part.positions?.length && style.edges === false)) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(part[kind], 3));
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox);
      const item = kind === 'points'
        ? new THREE.Points(geometry, new THREE.PointsMaterial({ color, size: 5, sizeAttenuation: false }))
        : new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
          color: style.edge ?? color, opacity: style.edgeOpacity ?? 1, transparent: style.edgeOpacity < 1,
        }));
      item.userData.record = record;
      item.userData.selectionKey = key;
      objects.add(item);
    }
    anchors.set(key, bounds);
  }

  function setRecords(records, view = {}, interactive = {}) {
    clear();
    data = view;
    const opacity = view.style?.backgroundOpacity;
    renderer.setClearColor(view.style?.background ?? '#f2f2f2',
      Number.isFinite(opacity) ? THREE.MathUtils.clamp(opacity, 0, 1) : 1);
    const wanted = Array.isArray(view.models) ? new Set(view.models) : null;
    const hidden = new Set([...(view.hidden ?? []), ...(interactive.hidden ?? [])].map((ref) => typeof ref === 'string' ? ref : objectKey(ref)));
    const selected = new Set((interactive.selection ?? []).map(objectKey));
    records.forEach((record, index) => {
      const key = objectKey(record);
      if ((wanted && !wanted.has(record.modelId)) || hidden.has(key) ||
          (interactive.isolated && !selected.has(key)) || !(view.filters ?? []).every((rule) => filterRecord(record, rule))) return;
      const highlight = (view.highlights ?? []).some((item) => objectKey(item) === key);
      const color = highlight ? '#2563eb' : recordColor(record, index, view);
      for (const part of record.parts) addGeometry(part, color, view.style ?? {}, record);
    });
    draw();
  }

  function draw() {
    if (!camera) return;
    const selected = selectedKeys.size && objects.children.filter((item) => selectedKeys.has(item.userData.selectionKey) &&
      item.visible && item.material.visible && item.material.opacity > 0);
    if (selected?.length) {
      selectionHighlight ??= createSelectionHighlight(renderer, scene, camera, width, height);
      selectionHighlight.draw(camera, selected, selectionColor);
    } else renderer.render(scene, camera);
  }

  function setSelection(references, color) {
    if (references === selection && color === selectionColor) return;
    selectionColor = color;
    if (references !== selection) {
      selection = references;
      selectedKeys = new Set(references.map(objectKey));
    }
    if (references.length || selectionHighlight) draw();
  }

  function resize(w, h) {
    width = Math.max(1, Math.round(w));
    height = Math.max(1, Math.round(h));
    renderer.setSize(width, height, false);
    selectionHighlight?.resize(width, height);
    updateCamera();
    draw();
  }

  function frame(selection) {
    const chosen = selection?.length ? selection.map(objectKey) : [...anchors.keys()];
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
    ray.params.Line.threshold = 1;
    ray.params.Points.threshold = 2;
    ray.setFromCamera(pointer, camera);
    return ray;
  }

  function pick(event) {
    return pointerRay(event).intersectObjects(objects.children).map(({ object }) => object.userData.record).find(Boolean);
  }

  function annotationPosition(event) {
    const ray = pointerRay(event);
    const hit = ray.intersectObjects(objects.children)[0];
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
      const bounds = annotation.object && anchors.get(objectKey(annotation.object));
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
    if (data.analysis?.legend) {
      const analysis = data.analysis;
      const entries = Object.entries(analysis.categories ?? {});
      if (analysis.range) entries.push([String(analysis.range[0]), analysis.from ?? '#d7dfd0'], [String(analysis.range[1]), analysis.to ?? '#b4513a']);
      let y = height - (entries.length + 1) * fontSize * 1.4;
      const x = fontSize;
      context.fillStyle = '#263a31';
      context.fillText(analysis.attribute, x, y);
      for (const [label, color] of entries) {
        y += fontSize * 1.35;
        context.fillStyle = color;
        context.fillRect(x, y - fontSize * 0.38, fontSize * 0.8, fontSize * 0.76);
        context.fillStyle = '#263a31';
        context.fillText(label, x + fontSize + 3, y);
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
    canvas: renderer.domElement, resize, draw, setCamera, snapshot, setRecords, setSelection, frame, pick, connectControls, overlay,
    annotationPosition, pickAnnotation,
    onChange(callback) { changeListener = callback; },
    onNavigationEnd(callback) { navigationEnd = callback; },
    setNavigationEnabled(enabled) { navigationEnabled = enabled; if (controls) controls.enabled = enabled; },
    dispose() { controls?.dispose(); clear(); selectionHighlight?.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}

export async function renderViewImage(view, records, width, height, upAxis) {
  const stage = createScene(upAxis);
  try {
    stage.resize(width, height);
    stage.setCamera(view.camera);
    stage.setRecords(records, view);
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

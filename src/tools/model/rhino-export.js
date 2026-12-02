import { openCascade, rhinoModule } from './engines.js';

const units = { mm: 'Millimeters', cm: 'Centimeters', m: 'Meters', in: 'Inches', ft: 'Feet' };

function point(rhino, p) {
  return rhino.Point3d.create(p.X(), p.Y(), p.Z());
}

function knotValues(count, knot, multiplicity) {
  const expanded = [];
  for (let index = 1; index <= count; index++) {
    const value = knot(index);
    for (let repeat = 0; repeat < multiplicity(index); repeat++) expanded.push(value);
  }
  return expanded.slice(1, -1);
}

function setKnots(knots, values) {
  if (knots.count !== values.length) throw new Error('Unsupported periodic or unclamped spline representation.');
  values.forEach((value, index) => knots.set(index, value));
}

function nurbsCurve(rhino, spline, dimension, own) {
  if (spline.IsPeriodic()) spline.SetNotPeriodic();
  const curve = own(new rhino.NurbsCurve(dimension, spline.IsRational(), spline.Degree() + 1, spline.NbPoles()));
  setKnots(own(curve.knots), knotValues(spline.NbKnots(), (i) => spline.Knot(i), (i) => spline.Multiplicity(i)));
  const points = own(curve.points);
  for (let i = 1; i <= spline.NbPoles(); i++) {
    const pole = own(spline.Pole(i));
    const p = own(rhino.Point3d.create(pole.X(), pole.Y(), dimension === 3 ? pole.Z() : 0));
    if (!points.setPoint(i - 1, p, spline.Weight(i))) throw new Error('Unable to write NURBS control point.');
  }
  return curve;
}

function circularFrame(oc, rhino, evaluate, start, own) {
  const first = evaluate(start);
  const quarter = evaluate(start + Math.PI / 2);
  const opposite = evaluate(start + Math.PI);
  const center = own(new oc.gp_Pnt(
    (first.X() + opposite.X()) / 2,
    (first.Y() + opposite.Y()) / 2,
    (first.Z() + opposite.Z()) / 2,
  ));
  const plane = own(rhino.Plane.createFromPoints(own(point(rhino, center)),
    own(point(rhino, first)), own(point(rhino, quarter))));
  return { plane, radius: center.Distance(first) };
}

function revolutionSurface(oc, rhino, adapt, type, { UMin, UMax, VMin, VMax }, own) {
  const at = (u, v) => own(adapt.Value(u, v));
  const { plane } = circularFrame(oc, rhino, (u) => at(u, (VMin + VMax) / 2), UMin, own);
  const origin = own(rhino.Plane.pointAt(plane, 0, 0)), normal = own(rhino.Plane.normal(plane));
  const end = own(rhino.Point3d.create(origin.X + normal.X, origin.Y + normal.Y, origin.Z + normal.Z));
  const axis = own(rhino.Line.create(origin, end));
  const profilePoint = (v) => own(point(rhino, at(UMin, v)));
  let profile;
  if (type === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder || type === oc.GeomAbs_SurfaceType.GeomAbs_Cone) {
    const line = own(rhino.Line.create(profilePoint(VMin), profilePoint(VMax)));
    profile = own(new rhino.LineCurve(line, VMin, VMax));
  } else {
    const meridian = circularFrame(oc, rhino, (v) => at(UMin, v), VMin, own);
    const circle = own(rhino.Circle.create(meridian.plane, meridian.radius));
    const arc = own(rhino.Arc.create(circle, Math.min(VMax - VMin, 2 * Math.PI)));
    profile = own(new rhino.ArcCurve(arc, VMin, VMax));
  }
  // Rotation starts from the meridian at UMin. Retain the STEP angles as
  // the surface domain so the original 2D trim curves still apply.
  const surface = own(rhino.RevSurface.create(profile, axis, 0, Math.min(UMax - UMin, 2 * Math.PI)));
  if (!surface?.setDomain(0, own(rhino.Interval.create(UMin, UMax)))) {
    throw new Error('Could not preserve the parameter domain of the Rhino surface of revolution.');
  }
  return surface;
}

function makeSurface(oc, rhino, face, own) {
  let source = own(oc.BRep_Tool.Surface(face));
  if (typeof source.NbUPoles !== 'function') {
    const adapt = own(new oc.BRepAdaptor_Surface(face, true));
    const type = adapt.GetType();
    const kinds = oc.GeomAbs_SurfaceType;
    const bounds = oc.BRepTools.UVBounds(face);
    if ([kinds.GeomAbs_Cylinder, kinds.GeomAbs_Cone, kinds.GeomAbs_Sphere, kinds.GeomAbs_Torus].includes(type)) {
      return revolutionSurface(oc, rhino, adapt, type, bounds, own);
    }
    if (type !== kinds.GeomAbs_Plane) {
      const name = Object.keys(kinds).find((key) => kinds[key] === type)?.replace('GeomAbs_', '');
      throw new Error('Unsupported STEP face surface type: ' + (name ?? type.value));
    }
    const { UMin, UMax, VMin, VMax } = bounds;
    const result = own(rhino.NurbsSurface.create(3, false, 2, 2, 2, 2));
    setKnots(own(result.knotsU), [UMin, UMax]);
    setKnots(own(result.knotsV), [VMin, VMax]);
    const points = own(result.points);
    for (const [i, u] of [UMin, UMax].entries()) {
      for (const [j, v] of [VMin, VMax].entries()) {
        points.setControlPoint(i, j, own(point(rhino, own(adapt.Value(u, v)))));
      }
    }
    return result;
  }

  if (source.IsUPeriodic() || source.IsVPeriodic()) {
    const { UMin, UMax, VMin, VMax } = oc.BRepTools.UVBounds(face);
    // Clamp a copy to the trimmed domain while retaining its UV coordinates.
    source = own(source.Copy());
    source.Segment(UMin, UMax, VMin, VMax);
  }
  const nu = source.NbUPoles(), nv = source.NbVPoles();
  const result = own(rhino.NurbsSurface.create(3, source.IsURational() || source.IsVRational(),
    source.UDegree() + 1, source.VDegree() + 1, nu, nv));
  setKnots(own(result.knotsU), knotValues(source.NbUKnots(), (i) => source.UKnot(i), (i) => source.UMultiplicity(i)));
  setKnots(own(result.knotsV), knotValues(source.NbVKnots(), (i) => source.VKnot(i), (i) => source.VMultiplicity(i)));
  const points = own(result.points);
  for (let u = 1; u <= nu; u++) {
    for (let v = 1; v <= nv; v++) {
      const p = own(point(rhino, own(source.Pole(u, v))));
      points.setControlPoint(u - 1, v - 1, own(rhino.ControlPoint.create(p, source.Weight(u, v))));
    }
  }
  return result;
}

function explore(oc, shape, enumName, cast, own) {
  const enumeration = oc.TopAbs_ShapeEnum;
  const explorer = own(new oc.TopExp_Explorer(shape, enumeration[enumName], enumeration.TopAbs_SHAPE));
  const items = [];
  for (; explorer.More(); explorer.Next()) items.push(own(oc.TopoDS[cast](own(explorer.Current()))));
  return items;
}

function convertEdgeCurve(oc, rhino, geom, first, last, own, reverse = false) {
  const clipped = own(new oc.Geom_TrimmedCurve(geom, first, last, true, true));
  if (reverse) clipped.Reverse();
  const spline = own(oc.GeomConvert.CurveToBSplineCurve(clipped));
  return nurbsCurve(rhino, spline, 3, own);
}

function convertStandaloneCurve(oc, rhino, shape, own) {
  const edges = explore(oc, shape, 'TopAbs_EDGE', 'Edge', own);
  if (!edges.length) throw new Error('STEP object does not contain any supported faces or curves.');
  const curves = edges.map((edge) => {
    if (oc.BRep_Tool.Degenerated(edge)) throw new Error('Degenerate edge cannot be exported as a Rhino curve.');
    const { returnValue, First, Last } = oc.BRep_Tool.Curve(edge);
    const reversed = edge.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED;
    return convertEdgeCurve(oc, rhino, own(returnValue), First, Last, own, reversed);
  });
  let curve = curves[0];
  if (curves.length > 1) {
    curve = own(new rhino.PolyCurve());
    for (const segment of curves) {
      if (!curve.appendSegment(segment)) throw new Error('Could not append a Rhino curve segment.');
    }
    if (curve.hasGap) throw new Error('STEP curve segments do not form a continuous Rhino curve.');
  }
  if (!curve.isValid) throw new Error('Converted Rhino curve is invalid: ' + curve.isValidWithLog()[1]);
  return curve;
}

function convertBrep(oc, rhino, faceShapes, own) {
  const reversed = oc.TopAbs_Orientation.TopAbs_REVERSED;
  const forward = oc.TopAbs_Orientation.TopAbs_FORWARD;
  const brep = own(new rhino.Brep());
  const vertices = own(brep.vertices), edges = own(brep.edges), faces = own(brep.faces);
  const loops = own(brep.loops), trims = own(brep.trims);
  const vertexPositions = [];
  const knownEdges = [];
  const vertexAt = (pt, tolerance) => {
    const coordinates = [pt.X(), pt.Y(), pt.Z()];
    let index = vertexPositions.findIndex((other) => Math.hypot(...other.map((value, axis) => value - coordinates[axis])) < 1e-7);
    if (index < 0) {
      index = vertexPositions.push(coordinates) - 1;
      own(vertices.add(own(point(rhino, pt)), tolerance));
    }
    return index;
  };
  for (const face of faceShapes) {
    const reverseFace = face.Orientation() === reversed;
    face.Orientation(forward);
    const surface = makeSurface(oc, rhino, face, own);
    const rhinoFace = own(faces.add(brep.addSurface(surface)));
    rhinoFace.orientationIsReversed = reverseFace;
    const outer = own(oc.BRepTools.OuterWire(face));
    for (const wire of explore(oc, face, 'TopAbs_WIRE', 'Wire', own)) {
      const loopType = wire.IsSame(outer) ? rhino.BrepLoopType.Outer : rhino.BrepLoopType.Inner;
      const loop = own(loops.add(loopType, rhinoFace));
      for (const edge of explore(oc, wire, 'TopAbs_EDGE', 'Edge', own)) {
        const reverseEdge = edge.Orientation() === reversed;
        const pcurve = own(new oc.BRepAdaptor_Curve2d(edge, face));
        const trimmed = own(new oc.Geom2d_TrimmedCurve(own(pcurve.Curve()), pcurve.FirstParameter(), pcurve.LastParameter(), true, true));
        if (reverseEdge) trimmed.Reverse();
        const trimCurve = nurbsCurve(rhino, own(oc.Geom2dConvert.CurveToBSplineCurve(trimmed)), 2, own);
        const trimIndex = brep.addTrimCurve(trimCurve);
        if (oc.BRep_Tool.Degenerated(edge)) {
          const [sourceVertex] = explore(oc, edge, 'TopAbs_VERTEX', 'Vertex', own);
          const index = vertexAt(own(oc.BRep_Tool.Pnt(sourceVertex)), oc.BRep_Tool.Tolerance(sourceVertex));
          const vertex = own(vertices.get(index));
          const iso = surface.isIsoparametric(trimCurve);
          own(trims.addSingularTrim(vertex, loop, iso, trimIndex)).setTolerances(1e-7, 1e-7);
          continue;
        }
        let known = knownEdges.find((entry) => edge.IsSame(entry.source));
        if (!known) {
          const { returnValue, First, Last } = oc.BRep_Tool.Curve(edge);
          const geom = own(returnValue);
          const converted = convertEdgeCurve(oc, rhino, geom, First, Last, own);
          const tolerance = oc.BRep_Tool.Tolerance(edge);
          const start = vertexAt(own(geom.Value(First)), tolerance);
          const end = vertexAt(own(geom.Value(Last)), tolerance);
          const rhinoEdge = own(edges.add(start, end, brep.addEdgeCurve(converted), tolerance));
          known = { source: edge, rhinoEdge };
          knownEdges.push(known);
        }
        own(trims.add(known.rhinoEdge, reverseEdge, loop, trimIndex)).setTolerances(1e-7, 1e-7);
      }
    }
  }
  brep.setTolerancesBoxesAndFlags(false, false, false, false, true, true, true, true);
  if (!brep.isValid) throw new Error('Converted Rhino BRep is invalid: ' + brep.isValidWithLog()[1]);
  return brep;
}

function writeUserText(attributes, value, prefix = '') {
  for (const [key, field] of Object.entries(value)) {
    const path = prefix ? prefix + '__' + key : key;
    if (field && typeof field === 'object' && !Array.isArray(field) && Object.keys(field).length) {
      writeUserText(attributes, field, path);
    } else if (field !== undefined) {
      attributes.setUserString(path, typeof field === 'string' ? field : JSON.stringify(field));
    }
  }
}

export async function exportRhino(entries, unit, upAxis) {
  const [{ oc, replicad }, rhino] = await Promise.all([openCascade(), rhinoModule()]);
  const document = new rhino.File3dm();
  const layers = document.layers;
  const layerIndexes = new Map();
  function layerIndex(path) {
    const segments = path.split('::').filter(Boolean);
    let parent;
    let key = '';
    for (const name of segments) {
      key = key ? key + '::' + name : name;
      if (!layerIndexes.has(key)) {
        const color = { r: 0, g: 0, b: 0, a: 255 };
        const index = parent ? layers.addLayer(name, color, parent.id) : layers.addLayer(name, color);
        if (index < 0) throw new Error('Could not create Rhino layer ' + key);
        const saved = layers.findIndex(index);
        try { layerIndexes.set(key, { index, id: saved.id }); }
        finally { saved.delete(); }
      }
      parent = layerIndexes.get(key);
    }
    return parent?.index;
  }
  const failures = [];
  let exportedCount = 0;
  try {
    document.settings.modelUnitSystem = rhino.UnitSystem[units[unit] ?? 'Millimeters'];
    for await (const { step, record, failure } of entries) {
      const { id, name } = record;
      if (failure) {
        failures.push({ id, name, message: failure });
        continue;
      }
      const owned = [];
      const own = (value) => { owned.push(value); return value; };
      try {
        const shape = own(await replicad.importSTEP(new Blob([step])));
        const faces = explore(oc, shape.wrapped, 'TopAbs_FACE', 'Face', own);
        const geometry = faces.length ? convertBrep(oc, rhino, faces, own) : convertStandaloneCurve(oc, rhino, shape.wrapped, own);
        if (upAxis === 'Y') {
          const rotation = own(rhino.Transform.rotation(Math.PI / 2, own(rhino.Vector3d.create(1, 0, 0)), own(rhino.Point3d.create(0, 0, 0))));
          if (!geometry.transform(rotation)) throw new Error('Could not convert project Y-up geometry to Rhino Z-up.');
        }
        const attributes = own(new rhino.ObjectAttributes());
        attributes.name = record.name ?? record.id;
        const index = typeof record.layer === 'string' ? layerIndex(record.layer) : undefined;
        if (index !== undefined) attributes.layerIndex = index;
        writeUserText(attributes, record);
        const objects = own(document.objects);
        const objectId = faces.length ? objects.addBrep(geometry, attributes) : objects.addCurve(geometry, attributes);
        if (!objectId || objectId === '00000000-0000-0000-0000-000000000000') {
          throw new Error('Could not add the geometry to the Rhino document.');
        }
        exportedCount++;
      } catch (error) {
        failures.push({ id, name, message: String(error?.message ?? error) });
      } finally {
        for (const value of owned.reverse()) value?.delete?.();
      }
    }
    if (!exportedCount) return { exportedCount, failures };
    const options = new rhino.File3dmWriteOptions();
    try {
      options.version = 8;
      const data = document.toByteArray(options);
      if (!data?.length) throw new Error('Could not serialize the Rhino document.');
      return { data, exportedCount, failures };
    } finally {
      options.delete();
    }
  } finally {
    document.delete();
  }
}

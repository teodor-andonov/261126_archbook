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

function makeSurface(oc, rhino, face, own) {
  const source = own(oc.BRep_Tool.Surface(face));
  if (typeof source.NbUPoles !== 'function') {
    const adapt = own(new oc.BRepAdaptor_Surface(face, true));
    if (adapt.GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) {
      throw new Error('3DM export currently supports planes and NURBS faces. Convert analytic or periodic surfaces to NURBS before export.');
    }
    const { UMin, UMax, VMin, VMax } = oc.BRepTools.UVBounds(face);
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

  if (source.IsUPeriodic() || source.IsVPeriodic()) throw new Error('Periodic NURBS surfaces are outside the current 3DM converter.');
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
        if (oc.BRep_Tool.Degenerated(edge)) throw new Error('Degenerate edge cannot be exported as a precise Rhino BRep.');
        const reverseEdge = edge.Orientation() === reversed;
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
        const pcurve = own(new oc.BRepAdaptor_Curve2d(edge, face));
        const trimmed = own(new oc.Geom2d_TrimmedCurve(own(pcurve.Curve()), pcurve.FirstParameter(), pcurve.LastParameter(), true, true));
        if (reverseEdge) trimmed.Reverse();
        const trimCurve = nurbsCurve(rhino, own(oc.Geom2dConvert.CurveToBSplineCurve(trimmed)), 2, own);
        own(trims.add(known.rhinoEdge, reverseEdge, loop, brep.addTrimCurve(trimCurve))).setTolerances(1e-7, 1e-7);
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
  try {
    document.settings.modelUnitSystem = rhino.UnitSystem[units[unit] ?? 'Millimeters'];
    for await (const { step, record } of entries) {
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
        writeUserText(attributes, record);
        const objects = own(document.objects);
        if (faces.length) objects.addBrep(geometry, attributes);
        else objects.addCurve(geometry, attributes);
      } catch (error) {
        throw new Error('3DM export failed for ' + record.id + ': ' + (error?.message ?? error), { cause: error });
      } finally {
        for (const value of owned.reverse()) value?.delete?.();
      }
    }
    const options = new rhino.File3dmWriteOptions();
    try {
      options.version = 8;
      return document.toByteArray(options);
    } finally {
      options.delete();
    }
  } finally {
    document.delete();
  }
}

import * as THREE from 'three';
import type { Annotation } from '../types';
import { makeLabel, hexColor } from './buildLabel';

function rightAngleMark(a: THREE.Vector3, v: THREE.Vector3, b: THREE.Vector3, size = 0.12): THREE.Object3D {
  const da = a.clone().sub(v).normalize().multiplyScalar(size);
  const db = b.clone().sub(v).normalize().multiplyScalar(size);
  const geo = new THREE.BufferGeometry().setFromPoints([
    v.clone().add(da), v.clone().add(da).add(db), v.clone().add(db)
  ]);
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x333333 }));
}

function angleMark(a: THREE.Vector3, v: THREE.Vector3, b: THREE.Vector3, label?: string, radius = 0.3): THREE.Object3D {
  const group = new THREE.Group();
  const da = a.clone().sub(v).normalize();
  const db = b.clone().sub(v).normalize();
  const pts = Array.from({ length: 33 }, (_, i) =>
    v.clone().add(da.clone().lerp(db, i / 32).normalize().multiplyScalar(radius))
  );
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x333333 })));
  if (label) {
    const lObj = makeLabel(label);
    lObj.position.copy(v.clone().add(da.clone().add(db).normalize().multiplyScalar(radius * 1.4)));
    group.add(lObj);
  }
  return group;
}

function arcSector(ann: Annotation, vmap: Map<string, THREE.Vector3>): THREE.Object3D | null {
  const center = ann.center ? vmap.get(ann.center) : null;
  if (!center) return null;
  const r = ann.radius ?? 1;
  const a0 = ((ann.from_angle ?? 0) * Math.PI) / 180;
  const a1 = ((ann.to_angle ?? 180) * Math.PI) / 180;
  const pn = new THREE.Vector3(...(ann.plane_normal ?? [0, 1, 0])).normalize();
  const up = Math.abs(pn.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(pn, up).normalize();
  const w = new THREE.Vector3().crossVectors(pn, u).normalize();
  const pts = Array.from({ length: 65 }, (_, i) => {
    const a = a0 + (i / 64) * (a1 - a0);
    return center.clone().add(u.clone().multiplyScalar(r * Math.cos(a))).add(w.clone().multiplyScalar(r * Math.sin(a)));
  });
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  if (ann.style === 'dashed') {
    const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: hexColor(ann.color), dashSize: 0.15, gapSize: 0.08 }));
    line.computeLineDistances();
    return line;
  }
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: hexColor(ann.color) }));
}

function tickMark(ann: Annotation, vmap: Map<string, THREE.Vector3>): THREE.Object3D | null {
  if (!ann.edge) return null;
  const a = vmap.get(ann.edge[0]), b = vmap.get(ann.edge[1]);
  if (!a || !b) return null;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  const perp = new THREE.Vector3(0, 1, 0).cross(dir).normalize().multiplyScalar(0.1);
  if (perp.length() < 1e-6) perp.set(0.1, 0, 0);
  const count = ann.count ?? 1;
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const c = mid.clone().add(dir.clone().multiplyScalar((i - (count - 1) / 2) * 0.08));
    const geo = new THREE.BufferGeometry().setFromPoints([c.clone().sub(perp), c.clone().add(perp)]);
    group.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x333333 })));
  }
  return group;
}

function parallelMark(ann: Annotation, vmap: Map<string, THREE.Vector3>): THREE.Object3D | null {
  if (!ann.edge) return null;
  const a = vmap.get(ann.edge[0]), b = vmap.get(ann.edge[1]);
  if (!a || !b) return null;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  const perp = new THREE.Vector3(0, 1, 0).cross(dir).normalize().multiplyScalar(0.12);
  if (perp.length() < 1e-6) perp.set(0.12, 0, 0);
  const rank = ann.rank ?? 1;
  const group = new THREE.Group();
  for (let r = 0; r < rank; r++) {
    const base = mid.clone().add(dir.clone().multiplyScalar((r - (rank - 1) / 2) * 0.12));
    const tip = base.clone().add(dir.clone().multiplyScalar(0.1));
    [[base.clone().add(perp), tip], [base.clone().sub(perp), tip]].forEach(pts => {
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x333333 })));
    });
  }
  return group;
}

export function buildAnnotation(ann: Annotation, vmap: Map<string, THREE.Vector3>): THREE.Object3D | null {
  switch (ann.type) {
    case 'right_angle_mark': {
      const a = vmap.get(ann.a!), v = vmap.get(ann.vertex!), b = vmap.get(ann.b!);
      return a && v && b ? rightAngleMark(a, v, b) : null;
    }
    case 'angle_mark': {
      const a = vmap.get(ann.a!), v = vmap.get(ann.vertex!), b = vmap.get(ann.b!);
      return a && v && b ? angleMark(a, v, b, ann.label, ann.radius) : null;
    }
    case 'distance_label': {
      const a = vmap.get(ann.from!), b = vmap.get(ann.to!);
      if (!a || !b || !ann.label) return null;
      const lObj = makeLabel(ann.label);
      lObj.position.copy(a.clone().add(b).multiplyScalar(0.5));
      return lObj;
    }
    case 'tick_mark':     return tickMark(ann, vmap);
    case 'parallel_mark': return parallelMark(ann, vmap);
    case 'arc_sector':    return arcSector(ann, vmap);
    default: return null;
  }
}

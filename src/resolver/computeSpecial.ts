import * as THREE from 'three';
import type { Vertex } from '../types';

type VMap = Map<string, THREE.Vector3>;

function circumcenter3(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): THREE.Vector3 {
  const ac = c.clone().sub(a);
  const ab = b.clone().sub(a);
  const abXac = ab.clone().cross(ac);
  const d = abXac.lengthSq() * 2;
  if (d < 1e-12) return a.clone().add(b).add(c).divideScalar(3);
  const x = abXac.clone().cross(ab).multiplyScalar(ac.lengthSq())
    .add(ac.clone().cross(abXac).multiplyScalar(ab.lengthSq()))
    .divideScalar(d);
  return a.clone().add(x);
}

function det3(m: number[][]): number {
  return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
    - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
    + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
}

export function computeSpecial(v: Vertex, map: VMap): THREE.Vector3 | null {
  const get = (id: string) => map.get(id) ?? null;
  const allReady = (ids: string[]) => ids.every(id => map.has(id));

  switch (v.compute) {
    case 'centroid': {
      const ids = v.of ?? [];
      if (!allReady(ids)) return null;
      const sum = new THREE.Vector3();
      ids.forEach(id => sum.add(get(id)!));
      return sum.divideScalar(ids.length);
    }
    case 'circumcenter': {
      const ids = v.of ?? [];
      if (ids.length < 3 || !allReady(ids)) return null;
      return circumcenter3(get(ids[0])!, get(ids[1])!, get(ids[2])!);
    }
    case 'incenter': {
      const ids = v.of ?? [];
      if (ids.length < 3 || !allReady(ids)) return null;
      const [a, b, c] = ids.map(id => get(id)!);
      const la = b.distanceTo(c), lb = a.distanceTo(c), lc = a.distanceTo(b);
      const sum = la + lb + lc;
      return a.clone().multiplyScalar(la / sum)
        .add(b.clone().multiplyScalar(lb / sum))
        .add(c.clone().multiplyScalar(lc / sum));
    }
    case 'apex_regular': {
      const ids = v.base ?? [];
      if (!allReady(ids)) return null;
      const pts = ids.map(id => get(id)!);
      const center = new THREE.Vector3();
      pts.forEach(p => center.add(p));
      center.divideScalar(pts.length);
      const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize();
      if (n.y < 0) n.negate();
      return center.clone().add(n.multiplyScalar(v.height ?? 1));
    }
    case 'sphere_center': {
      const ids = v.of ?? [];
      if (ids.length < 4 || !allReady(ids)) return null;
      const pts = ids.map(id => get(id)!);
      const p0 = pts[0];
      const A: number[][] = [], rhs: number[] = [];
      for (let i = 1; i < pts.length; i++) {
        const pi = pts[i];
        A.push([2 * (pi.x - p0.x), 2 * (pi.y - p0.y), 2 * (pi.z - p0.z)]);
        rhs.push(pi.lengthSq() - p0.lengthSq());
      }
      const D = det3(A);
      if (Math.abs(D) < 1e-12) return new THREE.Vector3();
      const b = rhs.slice(0, 3);
      const Dx = det3([[b[0], A[0][1], A[0][2]], [b[1], A[1][1], A[1][2]], [b[2], A[2][1], A[2][2]]]);
      const Dy = det3([[A[0][0], b[0], A[0][2]], [A[1][0], b[1], A[1][2]], [A[2][0], b[2], A[2][2]]]);
      const Dz = det3([[A[0][0], A[0][1], b[0]], [A[1][0], A[1][1], b[1]], [A[2][0], A[2][1], b[2]]]);
      return new THREE.Vector3(Dx / D, Dy / D, Dz / D);
    }
    case 'on_circle': {
      if (!v.center || !map.has(v.center)) return null;
      const o = get(v.center)!;
      const r = v.radius ?? 1;
      const a = ((v.angle ?? 0) * Math.PI) / 180;
      const pn = new THREE.Vector3(...(v.plane_normal ?? [0, 1, 0])).normalize();
      const up = Math.abs(pn.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const u = new THREE.Vector3().crossVectors(pn, up).normalize();
      const w = new THREE.Vector3().crossVectors(pn, u).normalize();
      return o.clone().add(u.multiplyScalar(r * Math.cos(a))).add(w.multiplyScalar(r * Math.sin(a)));
    }
    default:
      return null;
  }
}

import * as THREE from 'three';
import type { Vertex } from '../types';

type VMap = Map<string, THREE.Vector3>;

export function computeIntersect(v: Vertex, map: VMap): THREE.Vector3 | null {
  const get = (id: string) => map.get(id) ?? null;
  const need = (...ids: (string | undefined)[]) => ids.every(id => id && map.has(id));

  switch (v.compute) {
    case 'intersect_line_plane': {
      if (!need(v.line?.[0], v.line?.[1], v.plane?.[0], v.plane?.[1], v.plane?.[2])) return null;
      const [la, lb] = [get(v.line![0])!, get(v.line![1])!];
      const [pa, pb, pc] = [get(v.plane![0])!, get(v.plane![1])!, get(v.plane![2])!];
      const n = new THREE.Vector3().crossVectors(pb.clone().sub(pa), pc.clone().sub(pa));
      const d = lb.clone().sub(la);
      const denom = d.dot(n);
      if (Math.abs(denom) < 1e-12) return la.clone();
      return la.clone().add(d.clone().multiplyScalar(pa.clone().sub(la).dot(n) / denom));
    }
    case 'intersect_line_line': {
      if (!need(v.line1?.[0], v.line1?.[1], v.line2?.[0], v.line2?.[1])) return null;
      const [a, b] = [get(v.line1![0])!, get(v.line1![1])!];
      const [c, d] = [get(v.line2![0])!, get(v.line2![1])!];
      const d1 = b.clone().sub(a);
      const d2 = d.clone().sub(c);
      const d1xd2 = d1.clone().cross(d2);
      const denom = d1xd2.lengthSq();
      if (denom < 1e-12) return a.clone().add(c).multiplyScalar(0.5);
      const t = c.clone().sub(a).cross(d2).dot(d1xd2) / denom;
      return a.clone().add(d1.clone().multiplyScalar(t));
    }
    case 'intersect_edge_face': {
      if (!need(v.edge?.[0], v.edge?.[1], v.face?.[0], v.face?.[1], v.face?.[2])) return null;
      const [ea, eb] = [get(v.edge![0])!, get(v.edge![1])!];
      const [fa, fb, fc] = [get(v.face![0])!, get(v.face![1])!, get(v.face![2])!];
      const n = new THREE.Vector3().crossVectors(fb.clone().sub(fa), fc.clone().sub(fa));
      const dir = eb.clone().sub(ea);
      const denom = dir.dot(n);
      if (Math.abs(denom) < 1e-12) return ea.clone();
      return ea.clone().add(dir.clone().multiplyScalar(fa.clone().sub(ea).dot(n) / denom));
    }
    default:
      return null;
  }
}

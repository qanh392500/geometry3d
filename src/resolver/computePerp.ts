import * as THREE from 'three';
import type { Vertex } from '../types';

type VMap = Map<string, THREE.Vector3>;

export function computePerp(v: Vertex, map: VMap): THREE.Vector3 | null {
  const get = (id: string) => map.get(id) ?? null;
  const need = (...ids: (string | undefined)[]) => ids.every(id => id && map.has(id));

  switch (v.compute) {
    case 'foot_to_plane': {
      if (!need(v.from, v.plane?.[0], v.plane?.[1], v.plane?.[2])) return null;
      const s = get(v.from!)!;
      const [a, b, c] = [get(v.plane![0])!, get(v.plane![1])!, get(v.plane![2])!];
      const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      const t = a.clone().sub(s).dot(n) / n.dot(n);
      return s.clone().add(n.clone().multiplyScalar(t));
    }
    case 'foot_to_line': {
      if (!need(v.from, v.line?.[0], v.line?.[1])) return null;
      const s = get(v.from!)!;
      const [a, b] = [get(v.line![0])!, get(v.line![1])!];
      const d = b.clone().sub(a);
      return a.clone().add(d.clone().multiplyScalar(s.clone().sub(a).dot(d) / d.dot(d)));
    }
    case 'reflect_over_plane': {
      if (!need(v.point, v.plane?.[0], v.plane?.[1], v.plane?.[2])) return null;
      const p = get(v.point!)!;
      const [q1, q2, q3] = [get(v.plane![0])!, get(v.plane![1])!, get(v.plane![2])!];
      const n = new THREE.Vector3().crossVectors(q2.clone().sub(q1), q3.clone().sub(q1));
      const t = q1.clone().sub(p).dot(n) / n.dot(n);
      return p.clone().add(n.clone().multiplyScalar(2 * t));
    }
    case 'reflect_over_line': {
      if (!need(v.point, v.line?.[0], v.line?.[1])) return null;
      const p = get(v.point!)!;
      const [a, b] = [get(v.line![0])!, get(v.line![1])!];
      const d = b.clone().sub(a).normalize();
      const foot = a.clone().add(d.clone().multiplyScalar(p.clone().sub(a).dot(d)));
      return foot.clone().multiplyScalar(2).sub(p);
    }
    default:
      return null;
  }
}

import * as THREE from 'three';
import type { Vertex } from '../types';

type VMap = Map<string, THREE.Vector3>;

export function computeBasic(v: Vertex, map: VMap): THREE.Vector3 | null {
  const get = (id: string) => map.get(id) ?? null;
  const need = (...ids: (string | undefined)[]) => ids.every(id => id && map.has(id));

  switch (v.compute) {
    case 'midpoint': {
      if (!need(v.of?.[0], v.of?.[1])) return null;
      return get(v.of![0])!.clone().add(get(v.of![1])!).multiplyScalar(0.5);
    }
    case 'divide_segment': {
      if (!need(v.from, v.to)) return null;
      const t = (v.m ?? 1) / ((v.m ?? 1) + (v.n ?? 1));
      return get(v.from!)!.clone().add(get(v.to!)!.clone().sub(get(v.from!)!).multiplyScalar(t));
    }
    case 'translate': {
      if (!need(v.from)) return null;
      return get(v.from!)!.clone().add(new THREE.Vector3(...(v.vector ?? [0, 0, 0])));
    }
    case 'scale_from': {
      if (!need(v.point, v.center)) return null;
      const o = get(v.center!)!;
      return o.clone().add(get(v.point!)!.clone().sub(o).multiplyScalar(v.k ?? 1));
    }
    case 'rotate': {
      if (!need(v.point, v.axis_point)) return null;
      const axisP = get(v.axis_point!)!;
      const axisDir = new THREE.Vector3(...(v.axis_dir ?? [0, 1, 0])).normalize();
      const local = get(v.point!)!.clone().sub(axisP);
      local.applyAxisAngle(axisDir, ((v.angle ?? 0) * Math.PI) / 180);
      return local.add(axisP);
    }
    case 'along_edge': {
      if (!need(v.from, v.to)) return null;
      const a = get(v.from!)!, b = get(v.to!)!;
      return a.clone().add(b.clone().sub(a).multiplyScalar(v.t ?? 0.5));
    }
    default:
      return null;
  }
}

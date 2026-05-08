import * as THREE from 'three';
import type { Scene, Vertex } from '../types';
import { computeBasic } from './computeBasic';
import { computePerp } from './computePerp';
import { computeIntersect } from './computeIntersect';
import { computeSpecial } from './computeSpecial';

type VMap = Map<string, THREE.Vector3>;

function computeVertex(v: Vertex, map: VMap): THREE.Vector3 | null {
  return computeBasic(v, map)
    ?? computePerp(v, map)
    ?? computeIntersect(v, map)
    ?? computeSpecial(v, map);
}

export function resolveScene(scene: Scene): VMap {
  const map: VMap = new Map();

  for (const v of scene.vertices) {
    if (v.x !== undefined && v.y !== undefined && v.z !== undefined) {
      map.set(v.id, new THREE.Vector3(v.x, v.y, v.z));
    }
  }

  const computed = scene.vertices.filter(v => v.compute);
  const MAX_PASSES = computed.length + 2;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let progress = false;
    for (const v of computed) {
      if (map.has(v.id)) continue;
      const result = computeVertex(v, map);
      if (result) { map.set(v.id, result); progress = true; }
    }
    if (!progress) break;
  }

  return map;
}

import * as THREE from 'three';
import { makeLabel, hexColor } from './buildLabel';

export function buildEdge(
  from: THREE.Vector3, to: THREE.Vector3,
  style: string, color?: string, width?: number, label?: string
): THREE.Object3D {
  const group = new THREE.Group();
  const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
  const col = hexColor(color ?? (style === 'solid' ? '#1a1a2e' : '#555555'));

  let line: THREE.Line;
  if (style === 'dashed') {
    const mat = new THREE.LineDashedMaterial({ color: col, dashSize: 0.15, gapSize: 0.08, linewidth: width ?? 1 });
    line = new THREE.Line(geo, mat);
    line.computeLineDistances();
  } else if (style === 'dotted') {
    const mat = new THREE.LineDashedMaterial({ color: col, dashSize: 0.03, gapSize: 0.1, linewidth: width ?? 1, transparent: true, opacity: 0.5 });
    line = new THREE.Line(geo, mat);
    line.computeLineDistances();
  } else {
    line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, linewidth: width ?? 1 }));
  }
  group.add(line);

  if (label) {
    const lObj = makeLabel(label);
    lObj.position.copy(from.clone().add(to).multiplyScalar(0.5));
    group.add(lObj);
  }
  return group;
}

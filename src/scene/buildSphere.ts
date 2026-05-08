import * as THREE from 'three';
import type { Scene } from '../types';
import { makeLabel } from './buildLabel';

export function buildSphere(center: THREE.Vector3, radius: number, label?: string): THREE.Group {
  const group = new THREE.Group();

  // Mặt cầu trong suốt
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0x4a90d9, transparent: true, opacity: 0.08, side: THREE.DoubleSide })
  );
  mesh.position.copy(center);
  group.add(mesh);

  // Hàm vẽ vòng tròn trong mặt phẳng
  const addCircle = (pts: THREE.Vector3[], dashed = false) => {
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    if (dashed) {
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0x555555, dashSize: 0.15, gapSize: 0.08 }));
      line.computeLineDistances();
      group.add(line);
    } else {
      group.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x1a1a2e })));
    }
  };

  const ring = (fn: (a: number) => THREE.Vector3, n = 64) =>
    Array.from({ length: n + 1 }, (_, i) => fn((i / n) * Math.PI * 2));

  // Xích đạo (mặt phẳng xOz)
  addCircle(ring(a => new THREE.Vector3(center.x + radius * Math.cos(a), center.y, center.z + radius * Math.sin(a))));
  // Kinh tuyến 1 (mặt phẳng xOy)
  addCircle(ring(a => new THREE.Vector3(center.x + radius * Math.cos(a), center.y + radius * Math.sin(a), center.z)));
  // Kinh tuyến 2 (mặt phẳng zOy) — dashed
  addCircle(ring(a => new THREE.Vector3(center.x, center.y + radius * Math.sin(a), center.z + radius * Math.cos(a))), true);

  if (label) {
    const lObj = makeLabel(label, new THREE.Vector3(0.15, 0.15, 0.1));
    lObj.position.copy(center);
    group.add(lObj);
  }

  return group;
}

export function detectSphere(scene: Scene, vmap: Map<string, THREE.Vector3>): { center: THREE.Vector3; radius: number; label: string } | null {
  // Cách 1: vertex compute = sphere_center
  const sv = scene.vertices.find(v => v.compute === 'sphere_center');
  if (sv) {
    const c = vmap.get(sv.id);
    if (c) {
      const others = (sv.of ?? []).map(id => vmap.get(id)).filter(Boolean) as THREE.Vector3[];
      return { center: c, radius: others.length > 0 ? c.distanceTo(others[0]) : 1, label: sv.id };
    }
  }

  // Cách 2: nhiều on_circle cùng center + cùng radius
  const onCircle = scene.vertices.filter(v => v.compute === 'on_circle');
  if (onCircle.length >= 4) {
    const first = onCircle[0];
    if (onCircle.every(v => v.center === first.center && v.radius === first.radius) && first.center) {
      const c = vmap.get(first.center);
      if (c) return { center: c, radius: first.radius ?? 1, label: first.center };
    }
  }

  return null;
}

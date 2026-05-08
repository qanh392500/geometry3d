import * as THREE from 'three';

// Trả về BufferGeometry (không tạo material) — để merge vào HiddenLineMesh
export function buildFaceGeometry(pts: THREE.Vector3[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(
    new Float32Array(pts.flatMap(p => [p.x, p.y, p.z])), 3
  ));
  // Fan triangulation từ đỉnh 0
  const indices: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) indices.push(0, i, i + 1);
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

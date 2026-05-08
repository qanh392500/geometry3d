import * as THREE from 'three';
import type { Scene } from '../types';
import { buildFaceGeometry } from './buildFace';
import { buildEdge } from './buildEdge';
import { buildAnnotation } from './buildAnnotations';
import { buildSphere, detectSphere } from './buildSphere';
import { makeLabel } from './buildLabel';
import { createHiddenLineMesh, mergeFaceGeometries } from './HiddenLineMesh';

export function buildScene(scene: Scene, vmap: Map<string, THREE.Vector3>): THREE.Scene {
  const threeScene = new THREE.Scene();
  threeScene.background = new THREE.Color(scene.style?.background ?? '#f8f9fa');

  // --- Hình cầu: xử lý riêng, giữ nguyên ---
  const sphereInfo = detectSphere(scene, vmap);
  if (sphereInfo) {
    console.log('[Renderer] Hình cầu — tâm:', sphereInfo.label, 'R:', sphereInfo.radius);
    threeScene.add(buildSphere(sphereInfo.center, sphereInfo.radius, sphereInfo.label));

    // Bỏ qua tất cả vertices/edges/faces sinh ra bởi AI để xấp xỉ cầu
    // Chỉ giữ annotations
    for (const ann of scene.annotations ?? []) {
      const obj = buildAnnotation(ann, vmap);
      if (obj) threeScene.add(obj);
    }
    return threeScene;
  }

  // --- Gộp tất cả faces thành 1 geometry cho HiddenLineMesh ---
  const faceGeos: THREE.BufferGeometry[] = [];
  for (const face of scene.faces) {
    const pts = face.vertices.map(id => vmap.get(id)).filter(Boolean) as THREE.Vector3[];
    if (pts.length >= 3) faceGeos.push(buildFaceGeometry(pts));
  }

  if (faceGeos.length > 0) {
    const merged = mergeFaceGeometries(faceGeos);
    if (merged) {
      // 3-pass rendering: tự động phân biệt nét liền/đứt theo GPU depth
      const hlm = createHiddenLineMesh(merged, '#1a1a2e', '#888888', 0.45);
      threeScene.add(hlm);

      // Mặt trong suốt (faces màu) — vẫn giữ để thấy chiều sâu
      for (const face of scene.faces) {
        const pts = face.vertices.map(id => vmap.get(id)).filter(Boolean) as THREE.Vector3[];
        if (pts.length < 3) continue;
        const geo = buildFaceGeometry(pts);
        const mat = new THREE.MeshBasicMaterial({
          color: face.color ? parseInt(face.color.replace('#', ''), 16) : 0x4a90d9,
          transparent: true,
          opacity: face.opacity ?? 0.12,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 0;
        threeScene.add(mesh);
      }
    }
  }

  // --- Edges đặc biệt: có màu khác hoặc có label (đường cao, thiết diện...) ---
  // Những edge này vẫn cần vẽ rõ ràng vì mang thông tin ngữ nghĩa
  for (const edge of scene.edges) {
    if (!edge.color && !edge.label) continue; // bỏ qua edge thường (đã có HiddenLineMesh lo)
    const from = vmap.get(edge.from), to = vmap.get(edge.to);
    if (!from || !to) continue;
    threeScene.add(buildEdge(from, to, edge.style ?? 'solid', edge.color, edge.width, edge.label));
  }

  addLabelsAndAnnotations(threeScene, scene, vmap);
  return threeScene;
}

function addLabelsAndAnnotations(
  threeScene: THREE.Scene,
  scene: Scene,
  vmap: Map<string, THREE.Vector3>
) {
  // Labels
  for (const v of scene.vertices) {
    if (v.show_label === false) continue;
    const pos = vmap.get(v.id);
    if (!pos) continue;
    const offset = v.label_offset
      ? new THREE.Vector3(...v.label_offset)
      : new THREE.Vector3(0.15, 0.15, 0.1);
    const lObj = makeLabel(v.label ?? v.id, offset);
    lObj.position.copy(pos);
    threeScene.add(lObj);
  }

  // Annotations
  for (const ann of scene.annotations ?? []) {
    const obj = buildAnnotation(ann, vmap);
    if (obj) threeScene.add(obj);
  }
}

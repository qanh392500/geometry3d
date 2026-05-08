import * as THREE from 'three';

export function createHiddenLineMesh(
  geometry: THREE.BufferGeometry,
  visibleColor = '#1a1a2e',
  hiddenColor = '#888888',
  hiddenOpacity = 0.45,
  thresholdAngle = 1,
): THREE.Group {
  const group = new THREE.Group();
  const edges = new THREE.EdgesGeometry(geometry, thresholdAngle);

  // Pass 1: occluder — chỉ ghi depth buffer, không hiện màu
  const occluderMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const occluder = new THREE.Mesh(geometry, occluderMat);
  occluder.renderOrder = 0;

  // Pass 2: hidden lines — depthFunc=Greater → chỉ hiện khi bị che
  const hiddenMat = new THREE.LineDashedMaterial({
    color: new THREE.Color(hiddenColor),
    dashSize: 0.15,
    gapSize: 0.08,
    opacity: hiddenOpacity,
    transparent: true,
    depthFunc: THREE.GreaterDepth,
    depthWrite: false,
  });
  const hiddenLines = new THREE.LineSegments(edges, hiddenMat);
  hiddenLines.renderOrder = 1;
  hiddenLines.computeLineDistances();

  // Pass 3: visible lines — depthTest chuẩn → chỉ hiện khi không bị che
  const visibleMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(visibleColor),
    depthTest: true,
    depthWrite: false,
  });
  const visibleLines = new THREE.LineSegments(edges, visibleMat);
  visibleLines.renderOrder = 2;

  group.add(occluder, hiddenLines, visibleLines);
  return group;
}

// Gộp nhiều BufferGeometry (từ các face polygon) thành 1 geometry duy nhất
export function mergeFaceGeometries(faceGeos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (faceGeos.length === 0) return null;

  const allPositions: number[] = [];
  const allIndices: number[] = [];
  let vertexOffset = 0;

  for (const geo of faceGeos) {
    const pos = geo.getAttribute('position');
    const idx = geo.getIndex();

    for (let i = 0; i < pos.count; i++) {
      allPositions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }

    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        allIndices.push(idx.getX(i) + vertexOffset);
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        allIndices.push(i + vertexOffset);
      }
    }

    vertexOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(new Float32Array(allPositions), 3));
  merged.setIndex(allIndices);
  merged.computeVertexNormals();
  return merged;
}

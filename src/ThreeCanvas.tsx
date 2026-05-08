import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Scene } from './types';
import { resolveScene } from './resolver/index';
import { buildScene } from './scene/index';

interface Props {
  scene: Scene | null;
}

export default function ThreeCanvas({ scene }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{
    renderer: THREE.WebGLRenderer;
    labelRenderer: CSS2DRenderer;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    animId: { value: number };
  } | null>(null);
  const sceneObjRef = useRef<THREE.Scene | null>(null);

  // Init Three.js once
  useEffect(() => {
    const mount = mountRef.current!;
    const w = mount.clientWidth;
    const h = mount.clientHeight;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(w, h);
    mount.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(w, h);
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.top = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';
    mount.appendChild(labelRenderer.domElement);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 1000);
    camera.position.set(6, 5, 8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;

    const animId = { value: 0 };
    const animate = () => {
      animId.value = requestAnimationFrame(animate);
      controls.update();
      const s = sceneObjRef.current;
      if (s) {
        renderer.render(s, camera);
        labelRenderer.render(s, camera);
      }
    };
    animate();

    const onResize = () => {
      const w2 = mount.clientWidth;
      const h2 = mount.clientHeight;
      camera.aspect = w2 / h2;
      camera.updateProjectionMatrix();
      renderer.setSize(w2, h2);
      labelRenderer.setSize(w2, h2);
    };
    window.addEventListener('resize', onResize);

    stateRef.current = { renderer, labelRenderer, camera, controls, animId };

    return () => {
      cancelAnimationFrame(animId.value);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      mount.removeChild(labelRenderer.domElement);
    };
  }, []);

  // Update scene when prop changes
  useEffect(() => {
    if (!scene || !stateRef.current) return;

    // Dispose scene cũ: xóa geometry, material, CSS2DObject khỏi DOM
    if (sceneObjRef.current) {
      const old = sceneObjRef.current;
      old.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else (obj.material as THREE.Material)?.dispose();
        }
        // CSS2DObject: xóa element khỏi DOM
        const el = (obj as unknown as { element?: HTMLElement }).element;
        if (el?.parentNode) el.parentNode.removeChild(el);
      });
      old.clear();
    }

    const vmap = resolveScene(scene);
    const threeScene = buildScene(scene, vmap);
    sceneObjRef.current = threeScene;

    // Position camera based on scene camera settings
    const cam = scene.camera;
    const { camera, controls } = stateRef.current;
    const azDeg = cam?.azimuth ?? 45;
    const elDeg = cam?.elevation ?? 30;
    const azRad = (azDeg * Math.PI) / 180;
    const elRad = (elDeg * Math.PI) / 180;

    // Compute bounding sphere to set distance
    const box = new THREE.Box3();
    vmap.forEach(v => box.expandByPoint(v));
    const center = new THREE.Vector3();
    box.getCenter(center);
    const size = box.getSize(new THREE.Vector3()).length();
    const dist = cam?.distance ?? Math.max(size * 2.2, 5);

    camera.position.set(
      center.x + dist * Math.cos(elRad) * Math.sin(azRad),
      center.y + dist * Math.sin(elRad),
      center.z + dist * Math.cos(elRad) * Math.cos(azRad)
    );
    controls.target.copy(center);
    controls.update();
  }, [scene]);

  return (
    <div
      ref={mountRef}
      style={{ width: '100%', height: '100%', position: 'relative', background: '#f8f9fa' }}
    />
  );
}

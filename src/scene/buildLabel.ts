import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import * as THREE from 'three';

export function makeLabel(text: string, offsetVec?: THREE.Vector3): CSS2DObject {
  const div = document.createElement('div');
  div.textContent = text;
  div.style.cssText = `
    background: transparent;
    color: #1a1a2e;
    font-size: 13px;
    font-weight: 600;
    font-family: 'Times New Roman', serif;
    pointer-events: none;
    user-select: none;
    text-shadow: 0 0 3px white, 0 0 3px white;
  `;
  const label = new CSS2DObject(div);
  label.position.copy(offsetVec ?? new THREE.Vector3(0.15, 0.15, 0.1));
  return label;
}

export function hexColor(color?: string): number {
  if (!color) return 0x333333;
  if (color.startsWith('#')) return parseInt(color.slice(1), 16);
  const map: Record<string, number> = {
    red: 0xe74c3c, blue: 0x3498db, green: 0x27ae60,
    orange: 0xe67e22, purple: 0x9b59b6, black: 0x000000,
    white: 0xffffff, gray: 0x888888,
  };
  return map[color.toLowerCase()] ?? 0x333333;
}

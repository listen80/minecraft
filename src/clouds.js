/* ============================================================
 * 云层：高空扁平白块缓慢漂移，出界后绕回世界另一侧
 * ============================================================ */

import THREE from './three.js';
import { scene } from './render.js';
import { SX, SZ, SY } from './config.js';

const clouds = [];
const group = new THREE.Group();
const mat = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0.78, fog: false
});

let started = false;

function makeCloud(cx, cz) {
  const cloud = new THREE.Group();
  const blobs = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < blobs; i++) {
    const w = 3 + Math.random() * 3;
    const d = 2 + Math.random() * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), mat);
    b.position.set(i * 2.2 - 1, 0, (Math.random() - 0.5) * 1.6);
    cloud.add(b);
  }
  cloud.position.set(cx, SY + 5 + Math.random() * 4, cz);
  cloud.userData.speed = 0.6 + Math.random() * 0.5;
  group.add(cloud);
  clouds.push(cloud);
}

export function initClouds() {
  if (started) return;
  started = true;
  for (let i = 0; i < 10; i++) {
    makeCloud(Math.random() * SX, Math.random() * SZ);
  }
  scene.add(group);
}

export function updateClouds(dt) {
  for (const c of clouds) {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > SX + 8) c.position.x = -8;
  }
}

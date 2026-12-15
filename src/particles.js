/* ============================================================
 * 挖放粒子：对象池小方块，出生即带初速度，受重力、衰减生命后回收
 * ============================================================ */

import THREE from './three.js';
import { scene } from './render.js';
import { PARTICLE } from './config.js';

const geo = new THREE.BoxGeometry(PARTICLE.SIZE, PARTICLE.SIZE, PARTICLE.SIZE);
const matCache = new Map();

function material(color) {
  if (!matCache.has(color)) {
    matCache.set(color, new THREE.MeshBasicMaterial({ color, transparent: true }));
  }
  return matCache.get(color);
}

const pool = [];
const active = [];

function obtain(color) {
  let p = pool.pop();
  if (!p) {
    p = { mesh: new THREE.Mesh(geo, material(color)), vel: new THREE.Vector3(), life: 0 };
    scene.add(p.mesh);
  }
  p.mesh.material = material(color);
  return p;
}

// 在方块中心爆出 count 个碎块
export function spawnParticles(bx, by, bz, color, count = 8) {
  const cx = bx + 0.5, cy = by + 0.5, cz = bz + 0.5;
  for (let i = 0; i < count; i++) {
    if (active.length >= PARTICLE.MAX) break;
    const p = obtain(color);
    p.mesh.visible = true;
    p.mesh.position.set(cx, cy, cz);
    p.vel.set(
      (Math.random() - 0.5) * 3.2,
      Math.random() * 3.0 + 1.0,
      (Math.random() - 0.5) * 3.2
    );
    p.life = PARTICLE.LIFE * (0.6 + Math.random() * 0.6);
    active.push(p);
  }
}

export function updateParticles(dt) {
  for (let i = active.length - 1; i >= 0; i--) {
    const p = active[i];
    p.life -= dt;
    if (p.life <= 0) {
      p.mesh.visible = false;
      active.splice(i, 1);
      pool.push(p);
      continue;
    }
    p.vel.y -= PARTICLE.GRAVITY * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    const k = p.life / PARTICLE.LIFE;
    p.mesh.material.opacity = Math.max(0, k);
    p.mesh.scale.setScalar(Math.max(0.2, k));
  }
}

// 方块 → 代表色（供粒子取色）
export function blockColor(type) {
  const map = {
    1: '#5aa832', 2: '#8a5a34', 3: '#8a8a8a', 4: '#7f7f7f',
    5: '#6b4a2a', 6: '#a97c46', 7: '#2f7d32', 8: '#dbcf9a',
    [10]: '#b4473a', [11]: '#cfeef2', [12]: '#3a3a3a', [13]: '#9a8a7a',
    [15]: '#a97c46', [16]: '#7f7f7f'
  };
  return map[type] || '#999999';
}

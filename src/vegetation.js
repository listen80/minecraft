/* ============================================================
 * 低矮植被：草地 / 沙顶生成草簇与花，交叉面片 InstancedMesh 渲染
 * 世界重建时整体重建；不参与碰撞，纯视觉层
 * ============================================================ */

import THREE from './three.js';
import { scene } from './render.js';
import { SX, SZ, VEGETATION } from './config.js';
import { surface, getBlock, columnIndex } from './world.js';
import { seeded } from './util.js';

// 方块 ID：草方块 1、沙子 8（与 config.js BLOCKS 编号一致）
const GRASS_ID = 1;
const SAND_ID = 8;

let mesh = null;

function dispose() {
  if (mesh) {
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh = null;
  }
}

// 扫描全图，收集草簇 / 花的实例位姿与颜色
export function buildVegetation(seed) {
  dispose();

  const tufts = [];
  for (let x = 0; x < SX; x++) {
    for (let z = 0; z < SZ; z++) {
      const h = surface[columnIndex(x, z)];
      if (!h || h <= 0) continue;
      const top = getBlock(x, h, z);
      if (top !== GRASS_ID && top !== SAND_ID) continue;
      if (getBlock(x, h + 1, z) !== 0) continue;          // 头顶已占则不长
      const r = seeded(x, z, seed + 101);
      // 草地长草簇为主、少量花；沙地只长稀疏干草
      const chance = top === SAND_ID ? 0.10 : 0.22;
      if (r > chance) continue;

      const flower = top === GRASS_ID && seeded(x, z, seed + 102) > 0.72;
      tufts.push({
        x, z, y: h + 1,
        flower,
        shade: seeded(x, z, seed + 103),
        yaw: seeded(x, z, seed + 104) * Math.PI
      });
    }
  }

  if (tufts.length === 0) return;
  const clipped = tufts.slice(0, VEGETATION.MAX);
  const count = clipped.length * 2;                       // 每簇两片交叉面片

  const geo = new THREE.PlaneGeometry(VEGETATION.PLANE_W, VEGETATION.PLANE_H);
  geo.translate(0, VEGETATION.PLANE_H / 2, 0);
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: false, side: THREE.DoubleSide, transparent: true, opacity: 0.95
  });
  mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const scale = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const color = new THREE.Color();

  let i = 0;
  for (const t of clipped) {
    const palette = t.flower ? VEGETATION.FLOWER : VEGETATION.GRASS;
    color.setHex(palette[Math.floor(t.shade * palette.length) % palette.length]);
    const s = 0.85 + t.shade * 0.3;
    scale.set(s, s, s);
    pos.set(t.x + 0.5, t.y + 0.02, t.z + 0.5);

    for (let k = 0; k < 2; k++) {
      q.setFromAxisAngle(up, t.yaw + k * Math.PI / 2);
      m.compose(pos, q, scale);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color);
      i++;
    }
  }
  mesh.count = i;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = true;
  scene.add(mesh);
}

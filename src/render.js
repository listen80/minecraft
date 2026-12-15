/* ============================================================
 * 渲染：场景/相机/渲染器、图集材质、分块网格合并与局部重建
 * ============================================================ */

import THREE from './three.js';
import { SX, SY, SZ, AIR, BLOCKS, CX, CZ, SKY } from './config.js';
import { world, blockIndex, getBlock } from './world.js';
import { atlasCanvas } from './atlas.js';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 46, 104);

export const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 260);
camera.rotation.order = 'YXZ';

export const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById('scene'),
  antialias: true
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);

const atlasTexture = new THREE.CanvasTexture(atlasCanvas);
atlasTexture.magFilter = THREE.NearestFilter;
atlasTexture.minFilter = THREE.NearestFilter;
atlasTexture.generateMipmaps = false;
atlasTexture.flipY = false;
atlasTexture.colorSpace = THREE.SRGBColorSpace;

const material = new THREE.MeshBasicMaterial({
  map: atlasTexture,
  vertexColors: true,
  fog: true
});

// 六个面：角点按「左下、右下、右上、左上」排列，保证法线朝外
const FACES = [
  { dir: [1, 0, 0], shade: 0.82, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], shade: 0.64, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.5, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, -1], shade: 0.72, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { dir: [0, 0, 1], shade: 0.9, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }
];

const CHUNKS_X = Math.ceil(SX / CX), CHUNKS_Z = Math.ceil(SZ / CZ);
const chunkMeshes = new Map();                            // "cx,cz" -> Mesh

function buildChunk(cx, cz) {
  const x0 = cx * CX, x1 = Math.min(SX, x0 + CX);
  const z0 = cz * CZ, z1 = Math.min(SZ, z0 + CZ);
  const positions = [], uvs = [], colors = [], indices = [];
  const inset = 0.0015;

  for (let x = x0; x < x1; x++) {
    for (let z = z0; z < z1; z++) {
      for (let y = 0; y < SY; y++) {
        const type = world[blockIndex(x, y, z)];
        if (type === AIR) continue;
        const def = BLOCKS[type];
        if (!def) continue;

        for (const face of FACES) {
          // 相邻方块不透明就跳过这个面
          if (getBlock(x + face.dir[0], y + face.dir[1], z + face.dir[2]) !== AIR) continue;

          const tile = face.dir[1] === 1 ? def.top : face.dir[1] === -1 ? def.bottom : def.side;
          const tx = tile % 4, ty = (tile / 4) | 0;
          const u0 = tx / 4 + inset, u1 = (tx + 1) / 4 - inset;
          const v0 = ty / 4 + inset, v1 = (ty + 1) / 4 - inset;
          const shade = face.shade;
          const base = positions.length / 3;

          for (let i = 0; i < 4; i++) {
            const c = face.corners[i];
            positions.push(x + c[0], y + c[1], z + c[2]);
            uvs.push(
              i === 1 || i === 2 ? u1 : u0,
              i === 2 || i === 3 ? v0 : v1
            );
            colors.push(shade, shade, shade);
          }
          indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  const key = cx + ',' + cz;
  const old = chunkMeshes.get(key);
  if (old) {
    scene.remove(old);
    old.geometry.dispose();
    chunkMeshes.delete(key);
  }
  if (positions.length === 0) return;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = true;
  chunkMeshes.set(key, mesh);
  scene.add(mesh);
}

export function buildAllChunks() {
  for (let cx = 0; cx < CHUNKS_X; cx++) {
    for (let cz = 0; cz < CHUNKS_Z; cz++) buildChunk(cx, cz);
  }
}

// 编辑点所在块必须重建；仅当贴在某侧边界时，才需顺带重建该方向邻块
// （贴边方块朝邻块一侧的外露面，几何数据落在邻块网格里）
export function rebuildAround(x, z) {
  const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
  const x0 = cx * CX, z0 = cz * CZ;
  const x1 = Math.min(SX, x0 + CX), z1 = Math.min(SZ, z0 + CZ);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (dx < 0 && x !== x0) continue;
      if (dx > 0 && x !== x1 - 1) continue;
      if (dz < 0 && z !== z0) continue;
      if (dz > 0 && z !== z1 - 1) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx >= 0 && nx < CHUNKS_X && nz >= 0 && nz < CHUNKS_Z) buildChunk(nx, nz);
    }
  }
}

/* 选中方块的线框 */
export const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0x101820, transparent: true, opacity: 0.55 })
);
highlight.visible = false;
scene.add(highlight);

// 请求指针锁定（部分浏览器在非用户手势下会抛错，兜底处理）
export function lockPointer() {
  try { renderer.domElement.requestPointerLock?.(); } catch (_) { /* 忽略 */ }
}

// 窗口缩放时更新相机与渲染器尺寸
export function handleResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}

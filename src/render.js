/* ============================================================
 * 渲染：场景/相机/渲染器、图集材质、分块网格合并与局部重建
 * 实心方块与透明方块（水/玻璃）分别建网格，透明层后置关闭深度写入
 * ============================================================ */

import THREE from './three.js';
import { SX, SY, SZ, AIR, BLOCKS, CX, CZ, SKY, WATER, GLASS, OPAQUE, SKY_DAY, SKY_NIGHT } from './config.js';
import { world, blockIndex, getBlock } from './world.js';
import { atlasCanvas } from './atlas.js';

export const scene = new THREE.Scene();
const dayColor = new THREE.Color(SKY_DAY);
const nightColor = new THREE.Color(SKY_NIGHT);
const skyColor = new THREE.Color(SKY);
scene.background = skyColor;
scene.fog = new THREE.Fog(SKY, 46, 104);

// f: 0 = 夜晚，1 = 白天；按亮度插值天空与雾色
export function setSky(f) {
  skyColor.copy(nightColor).lerp(dayColor, f);
  scene.fog.color.copy(skyColor);
}

export const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 260);
camera.rotation.order = 'YXZ';

export const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById('scene'),
  antialias: true
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);

export const atlasTexture = new THREE.CanvasTexture(atlasCanvas);
atlasTexture.magFilter = THREE.NearestFilter;
atlasTexture.minFilter = THREE.NearestFilter;
atlasTexture.generateMipmaps = false;
atlasTexture.flipY = false;
atlasTexture.colorSpace = THREE.SRGBColorSpace;

const opaqueMaterial = new THREE.MeshBasicMaterial({
  map: atlasTexture,
  vertexColors: true,
  fog: true
});

const transparentMaterial = new THREE.MeshBasicMaterial({
  map: atlasTexture,
  vertexColors: true,
  fog: true,
  transparent: true,
  opacity: 0.72,
  depthWrite: false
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
// "cx,cz" -> { opaque: Mesh|null, transparent: Mesh|null }
const chunkMeshes = new Map();

// 透明方块（水/玻璃）进入透明层
const isTransparent = (type) => type === WATER || type === GLASS;

// 面是否需要绘制：按相邻方块是否实心判断
function faceVisible(type, neighbor) {
  if (type === WATER) return neighbor === AIR;
  if (type === GLASS) return neighbor !== GLASS && !OPAQUE.has(neighbor);
  return !OPAQUE.has(neighbor);
}

function makeMesh(positions, uvs, colors, indices, material, transparent) {
  if (positions.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = true;
  if (transparent) mesh.renderOrder = 1;
  return mesh;
}

function buildChunk(cx, cz) {
  const x0 = cx * CX, x1 = Math.min(SX, x0 + CX);
  const z0 = cz * CZ, z1 = Math.min(SZ, z0 + CZ);
  const inset = 0.0015;

  const o = { pos: [], uv: [], col: [], idx: [] };
  const t = { pos: [], uv: [], col: [], idx: [] };

  for (let x = x0; x < x1; x++) {
    for (let z = z0; z < z1; z++) {
      for (let y = 0; y < SY; y++) {
        const type = world[blockIndex(x, y, z)];
        if (type === AIR) continue;
        const def = BLOCKS[type];
        if (!def) continue;

        const buf = isTransparent(type) ? t : o;

        for (const face of FACES) {
          const neighbor = getBlock(x + face.dir[0], y + face.dir[1], z + face.dir[2]);
          if (!faceVisible(type, neighbor)) continue;

          const tile = face.dir[1] === 1 ? def.top : face.dir[1] === -1 ? def.bottom : def.side;
          const tx = tile % 4, ty = (tile / 4) | 0;
          const u0 = tx / 4 + inset, u1 = (tx + 1) / 4 - inset;
          const v0 = ty / 4 + inset, v1 = (ty + 1) / 4 - inset;
          const shade = face.shade;
          const base = buf.pos.length / 3;

          for (let i = 0; i < 4; i++) {
            const c = face.corners[i];
            buf.pos.push(x + c[0], y + c[1], z + c[2]);
            buf.uv.push(
              i === 1 || i === 2 ? u1 : u0,
              i === 2 || i === 3 ? v0 : v1
            );
            buf.col.push(shade, shade, shade);
          }
          buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  const key = cx + ',' + cz;
  const old = chunkMeshes.get(key);
  if (old) {
    for (const m of [old.opaque, old.transparent]) {
      if (m) { scene.remove(m); m.geometry.dispose(); }
    }
    chunkMeshes.delete(key);
  }

  const opaque = makeMesh(o.pos, o.uv, o.col, o.idx, opaqueMaterial, false);
  const transparent = makeMesh(t.pos, t.uv, t.col, t.idx, transparentMaterial, true);
  if (opaque) scene.add(opaque);
  if (transparent) scene.add(transparent);
  chunkMeshes.set(key, { opaque, transparent });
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

// 性能采样：非空气方块数、分块网格数、渲染器绘制调用/三角形/存活几何体
// 在 renderer.render 之后调用，renderer.info 才反映上一帧
export function getRenderStats() {
  let blocks = 0;
  for (let i = 0; i < world.length; i++) if (world[i] !== AIR) blocks++;
  let meshes = 0;
  chunkMeshes.forEach((c) => { if (c.opaque) meshes++; if (c.transparent) meshes++; });
  return {
    blocks,
    meshes,
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries
  };
}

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

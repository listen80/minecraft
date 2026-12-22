/* ============================================================
 * 渲染：场景/相机/渲染器、图集材质、分块网格合并与局部重建
 * 实心方块与透明方块（水/玻璃）分别建网格，透明层后置关闭深度写入
 * ============================================================ */

import THREE from './three.js';
import { SX, SY, SZ, AIR, BLOCKS, SKY, WATER, GLASS, OPAQUE, HALF, SHAPES, SKY_DAY, SKY_NIGHT, FOG, FOV, VIEW } from './config.js';
import { world, blockIndex, getBlock, chunkKey, chunkBounds, chunkOfX, chunkOfZ, CHUNKS_X, CHUNKS_Z } from './world.js';
import { atlasCanvas } from './atlas.js';
import { state } from './state.js';

export const scene = new THREE.Scene();
const dayColor = new THREE.Color(SKY_DAY);
const nightColor = new THREE.Color(SKY_NIGHT);
const skyColor = new THREE.Color(SKY);
scene.background = skyColor;
scene.fog = new THREE.Fog(SKY, FOG.NEAR, FOG.FAR);

// f: 0 = 夜晚，1 = 白天；按亮度插值天空与雾色
export function setSky(f) {
  skyColor.copy(nightColor).lerp(dayColor, f);
  scene.fog.color.copy(skyColor);
}

// 水下雾：收紧能见度并染蓝；出水恢复常规雾距（颜色由 setSky 每帧回写）
export function applyFog(underwater) {
  if (underwater) {
    scene.fog.near = FOG.WATER_NEAR;
    scene.fog.far = FOG.WATER_FAR;
    scene.fog.color.setHex(FOG.WATER_COLOR);
  } else {
    scene.fog.near = FOG.NEAR;
    scene.fog.far = FOG.FAR;
  }
}

export const camera = new THREE.PerspectiveCamera(FOV.BASE, innerWidth / innerHeight, 0.05, 260);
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

// "cx,cz" -> { opaque: Mesh|null, transparent: Mesh|null }
const chunkMeshes = new Map();

// 透明方块（水/玻璃）进入透明层
const isTransparent = (type) => type === WATER || type === GLASS;

// 面是否需要绘制：按相邻方块是否整立方实心判断
function faceVisible(type, neighbor) {
  if (type === WATER) return neighbor === AIR;
  if (type === GLASS) return neighbor !== GLASS && !OPAQUE.has(neighbor);
  return !OPAQUE.has(neighbor);
}

// 角落 AO 亮度档位（0 最暗 → 3 最亮），与面基础明暗相乘
const AO_LEVEL = [0.5, 0.72, 0.86, 1.0];

// 某顶点的 AO：由面外侧两个相邻邻块与对角邻块的实心度决定
function cornerAO(x, y, z, face, c) {
  const nAxis = face.dir[0] !== 0 ? 0 : face.dir[1] !== 0 ? 1 : 2;
  const tang = nAxis === 0 ? [1, 2] : nAxis === 1 ? [0, 2] : [0, 1];
  const s = face.dir[nAxis];
  const ct0 = c[tang[0]], ct1 = c[tang[1]];
  const base = [0, 0, 0];
  base[nAxis] = s;
  const o1 = base.slice(); o1[tang[0]] = ct0 ? 1 : -1; o1[tang[1]] = ct1;
  const o2 = base.slice(); o2[tang[0]] = ct0; o2[tang[1]] = ct1 ? 1 : -1;
  const oc = base.slice(); oc[tang[0]] = ct0 ? 1 : -1; oc[tang[1]] = ct1 ? 1 : -1;
  const solid = o => OPAQUE.has(getBlock(x + o[0], y + o[1], z + o[2])) ? 1 : 0;
  const a = solid(o1), b = solid(o2), d = solid(oc);
  const level = a && b ? 0 : 3 - (a + b + d);
  return AO_LEVEL[level];
}

const UV_INSET = 0.0015;

// 同一形状内，某面是否被相邻盒子贴合覆盖（剔除盒子之间的内部共面）
function siblingCovers(box, face, boxes) {
  const nAxis = face.dir[0] !== 0 ? 0 : face.dir[1] !== 0 ? 1 : 2;
  const s = face.dir[nAxis];
  const tang = nAxis === 0 ? [1, 2] : nAxis === 1 ? [0, 2] : [0, 1];
  const plane = s > 0 ? box[3 + nAxis] : box[nAxis];
  for (const S of boxes) {
    if (S === box) continue;
    const sPlane = s > 0 ? S[nAxis] : S[3 + nAxis];
    if (sPlane !== plane) continue;
    const ta = tang[0], tb = tang[1];
    const ovA = Math.min(box[3 + ta], S[3 + ta]) - Math.max(box[ta], S[ta]);
    const ovB = Math.min(box[3 + tb], S[3 + tb]) - Math.max(box[tb], S[tb]);
    if (ovA > 0.01 && ovB > 0.01) return true;
  }
  return false;
}

// 把一个局部盒子的外露面写入缓冲；半高方块由多个盒子拼成
function emitBox(buf, type, def, x, y, z, box, boxes) {
  const [bx0, by0, bz0, bx1, by1, bz1] = box;
  const ao = !isTransparent(type);
  for (const face of FACES) {
    if (siblingCovers(box, face, boxes)) continue;
    const neighbor = getBlock(x + face.dir[0], y + face.dir[1], z + face.dir[2]);
    if (!faceVisible(type, neighbor)) continue;

    const tile = face.dir[1] === 1 ? def.top : face.dir[1] === -1 ? def.bottom : def.side;
    const tx = tile % 4, ty = (tile / 4) | 0;
    const u0 = tx / 4 + UV_INSET, u1 = (tx + 1) / 4 - UV_INSET;
    const v0 = ty / 4 + UV_INSET, v1 = (ty + 1) / 4 - UV_INSET;
    const base = buf.pos.length / 3;

    for (let i = 0; i < 4; i++) {
      const c = face.corners[i];
      buf.pos.push(x + (c[0] ? bx1 : bx0), y + (c[1] ? by1 : by0), z + (c[2] ? bz1 : bz0));
      buf.uv.push(i === 1 || i === 2 ? u1 : u0, i === 2 || i === 3 ? v0 : v1);
      let shade = face.shade;
      if (ao) shade *= cornerAO(x, y, z, face, c);
      buf.col.push(shade, shade, shade);
    }
    buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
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

function disposeChunk(key) {
  const old = chunkMeshes.get(key);
  if (!old) return;
  for (const m of [old.opaque, old.transparent]) {
    if (m) { scene.remove(m); m.geometry.dispose(); }
  }
  chunkMeshes.delete(key);
}

function buildChunk(cx, cz) {
  const [x0, z0, x1, z1] = chunkBounds(cx, cz);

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
        const boxes = HALF.has(type) ? SHAPES[type] : [[0, 0, 0, 1, 1, 1]];
        for (const box of boxes) emitBox(buf, type, def, x, y, z, box, boxes);
      }
    }
  }

  const key = chunkKey(cx, cz);
  disposeChunk(key);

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

// 视距同步：半径内区块缺则装载，半径外区块卸载回收网格（世界数据保留，回到视距内重建）
export function syncChunks(px, pz) {
  const pcx = chunkOfX(px), pcz = chunkOfZ(pz);
  const r = state.renderRadius || VIEW.CHUNK_RADIUS;
  for (let cx = 0; cx < CHUNKS_X; cx++) {
    for (let cz = 0; cz < CHUNKS_Z; cz++) {
      const key = chunkKey(cx, cz);
      const inside = Math.abs(cx - pcx) <= r && Math.abs(cz - pcz) <= r;
      if (inside) {
        if (!chunkMeshes.has(key)) buildChunk(cx, cz);
      } else if (chunkMeshes.has(key)) {
        disposeChunk(key);
      }
    }
  }
}

// 当前已装载的区块网格数（不含透明/实心拆分）
export function loadedChunkCount() {
  return chunkMeshes.size;
}

// 编辑点所在块必须重建；仅当贴在某侧边界时，才需顺带重建该方向邻块
// （贴边方块朝邻块一侧的外露面，几何数据落在邻块网格里）
export function rebuildAround(x, z) {
  const cx = chunkOfX(x), cz = chunkOfZ(z);
  const [x0, z0, x1, z1] = chunkBounds(cx, cz);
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
    chunks: chunkMeshes.size,
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries
  };
}

// 请求指针锁定；部分浏览器不支持或会异步拒绝，统一兜底，不抛未捕获异常
// 返回是否找到了锁定方法（真正成功与否由 pointerlockchange 回报）
export function lockPointer() {
  const el = renderer.domElement;
  const req = el.requestPointerLock || el.webkitRequestPointerLock;
  if (typeof req !== 'function') {
    state.pointerLockSupported = false;
    return false;
  }
  state.pointerLockSupported = true;
  try {
    const ret = req.call(el);
    // 新版浏览器返回 Promise；拒绝时吞掉，避免未捕获的 Promise 报错
    if (ret && typeof ret.catch === 'function') ret.catch(() => {});
  } catch (_) { state.pointerLockSupported = false; return false; }
  return true;
}

// 窗口缩放时更新相机与渲染器尺寸
export function handleResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}

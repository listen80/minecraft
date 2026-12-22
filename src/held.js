/* ============================================================
 * 手持方块：第一人称下在相机右前方显示当前选中方块
 * 复用图集纹理按面取格；切换第三人称时隐藏
 * ============================================================ */

import THREE from './three.js';
import { camera, scene, atlasTexture } from './render.js';
import { state } from './state.js';
import { player } from './player.js';
import { BLOCKS, PLAYER, HELD } from './config.js';

const FACES = [
  { dir: [1, 0, 0], shade: 0.82, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], shade: 0.64, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.5, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, -1], shade: 0.72, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { dir: [0, 0, 1], shade: 0.9, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }
];

const S = HELD.SIZE;
const group = new THREE.Group();
scene.add(camera);
camera.add(group);

const BASE_POS = HELD.BASE_POS;
const BASE_ROT = HELD.BASE_ROT;
group.position.set(BASE_POS.x, BASE_POS.y, BASE_POS.z);
group.rotation.set(BASE_ROT.x, BASE_ROT.y, BASE_ROT.z);

let mesh = null;
let lastType = -1;
let walkPhase = 0;

function buildMesh(type) {
  const def = BLOCKS[type];
  if (!def) return;
  const pos = [], uv = [], col = [], idx = [];
  const inset = 0.0015;

  for (const f of FACES) {
    const tile = f.dir[1] === 1 ? def.top : f.dir[1] === -1 ? def.bottom : def.side;
    const tx = tile % 4, ty = (tile / 4) | 0;
    const u0 = tx / 4 + inset, u1 = (tx + 1) / 4 - inset;
    const v0 = ty / 4 + inset, v1 = (ty + 1) / 4 - inset;
    const base = pos.length / 3;
    for (let i = 0; i < 4; i++) {
      const c = f.corners[i];
      pos.push((c[0] - 0.5) * S, (c[1] - 0.5) * S, (c[2] - 0.5) * S);
      uv.push(i === 1 || i === 2 ? u1 : u0, i === 2 || i === 3 ? v0 : v1);
      col.push(f.shade, f.shade, f.shade);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);

  if (mesh) { group.remove(mesh); mesh.geometry.dispose(); }
  mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: atlasTexture, vertexColors: true, fog: false
  }));
  group.add(mesh);
}

export function updateHeld(dt) {
  const third = state.camMode === 'third';
  group.visible = !third;
  if (!group.visible) { lastType = -1; return; }
  if (state.selected !== lastType) {
    buildMesh(state.selected);
    lastType = state.selected;
  }

  // 行走步频摆动 + 挖掘时手持方块下压敲击节奏
  const horiz = Math.hypot(player.vel.x, player.vel.z);
  const moving = horiz > HELD.MOVE_MIN && !player.fly && !state.inWater;
  if (moving) walkPhase += dt * HELD.WALK_FREQ * Math.min(1, horiz / PLAYER.WALK_SPEED);
  const bob = moving ? Math.sin(walkPhase * 2) : 0;
  const chop = state.mining ? Math.sin(performance.now() * HELD.CHOP_FREQ) * HELD.CHOP_AMP : 0;

  group.position.set(
    BASE_POS.x + bob * HELD.BOB_X,
    BASE_POS.y + bob * HELD.BOB_Y - chop * HELD.CHOP_LIFT,
    BASE_POS.z
  );
  group.rotation.set(BASE_ROT.x + chop * HELD.CHOP_ROT, BASE_ROT.y, BASE_ROT.z);
}

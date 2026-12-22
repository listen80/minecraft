/* ============================================================
 * 玩家：状态、移动/重力/碰撞、DDA 体素射线，以及挖放方块操作
 * 水可穿过并有浮力/游泳；玻璃等实心方块参与碰撞
 * ============================================================ */

import THREE from './three.js';
import { SX, SY, SZ, AIR, WATER, SOLID, HALF, SHAPES, PLAYER, RAY_DIST, SEA_LEVEL, THIRD, MINE_TIME, FOV } from './config.js';
import { getBlock, setBlock, surface, columnIndex } from './world.js';
import { state } from './state.js';
import { camera, highlight } from './render.js';
import { spawnParticles, blockColor } from './particles.js';
import { playBreak, playPlace, playMine } from './audio.js';

export const player = {
  pos: new THREE.Vector3(SX / 2 + 0.5, 20, SZ / 2 + 0.5),
  vel: new THREE.Vector3(),
  onGround: false,
  fly: false
};

// 出生点放到地表上方（出生点若在水下则抬到海平面之上）
export function resetPlayer() {
  const x = Math.floor(SX / 2), z = Math.floor(SZ / 2);
  const top = surface[columnIndex(x, z)];
  // 清掉出生点身体列的树干/树叶，避免偶发生成的树把玩家嵌在里面
  for (let y = top + 1; y <= top + 3; y++) setBlock(x, y, z, AIR);
  const y = Math.max(top, SEA_LEVEL) + 2.2;
  player.pos.set(x + 0.5, y, z + 0.5);
  player.vel.set(0, 0, 0);
  player.onGround = false;
  player.fly = false;
}

(function spawn() {
  resetPlayer();
})();

// 取某格实心方块的世界坐标碰撞盒；非实心返回 null
function blockBoxes(type, x, y, z) {
  if (HALF.has(type)) return SHAPES[type].map(b => [x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]]);
  if (SOLID.has(type)) return [[x, y, z, x + 1, y + 1, z + 1]];
  return null;
}

// 玩家 AABB 与盒子是否相交
function aabbHit(px0, px1, py0, py1, pz0, pz1, b) {
  return px1 > b[0] && px0 < b[3] && py1 > b[1] && py0 < b[4] && pz1 > b[2] && pz0 < b[5];
}

function blockedAt(px, py, pz) {
  const px0 = px - PLAYER.HALF_WIDTH, px1 = px + PLAYER.HALF_WIDTH;
  const py0 = py - PLAYER.EYE_HEIGHT, py1 = py + PLAYER.HEAD_ROOM;
  const pz0 = pz - PLAYER.HALF_WIDTH, pz1 = pz + PLAYER.HALF_WIDTH;
  const minX = Math.floor(px0), maxX = Math.floor(px1);
  const minY = Math.floor(py0), maxY = Math.floor(py1);
  const minZ = Math.floor(pz0), maxZ = Math.floor(pz1);
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        const boxes = blockBoxes(getBlock(x, y, z), x, y, z);
        if (!boxes) continue;
        for (const b of boxes) {
          // 顶面不高于脚底的盒子视作地面支撑，不计侧面/头部碰撞（保留旧脚底行剔除语义）
          if (b[4] <= py0 + 0.02) continue;
          if (aabbHit(px0, px1, py0, py1, pz0, pz1, b)) return true;
        }
      }
    }
  }
  return false;
}

// 脚底支撑：水平足迹覆盖、顶面不高于脚底的最高盒子顶面
function supportTop() {
  const p = player.pos;
  const feet = p.y - PLAYER.EYE_HEIGHT;
  const px0 = p.x - PLAYER.HALF_WIDTH, px1 = p.x + PLAYER.HALF_WIDTH;
  const pz0 = p.z - PLAYER.HALF_WIDTH, pz1 = p.z + PLAYER.HALF_WIDTH;
  const minX = Math.floor(px0), maxX = Math.floor(px1);
  const minZ = Math.floor(pz0), maxZ = Math.floor(pz1);
  const y0 = Math.floor(feet) - 1, y1 = Math.floor(feet);
  let top = -Infinity;
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let y = y0; y <= y1; y++) {
        const boxes = blockBoxes(getBlock(x, y, z), x, y, z);
        if (!boxes) continue;
        for (const b of boxes) {
          if (px1 > b[0] && px0 < b[3] && pz1 > b[2] && pz0 < b[5] && b[4] <= feet + 0.01 && b[4] > top) top = b[4];
        }
      }
    }
  }
  return top;
}

// 指定水平位置脚下是否有支撑（潜行贴边防滑落用）
function supportAt(x, z) {
  const feet = player.pos.y - PLAYER.EYE_HEIGHT;
  const px0 = x - PLAYER.HALF_WIDTH, px1 = x + PLAYER.HALF_WIDTH;
  const pz0 = z - PLAYER.HALF_WIDTH, pz1 = z + PLAYER.HALF_WIDTH;
  const minX = Math.floor(px0), maxX = Math.floor(px1);
  const minZ = Math.floor(pz0), maxZ = Math.floor(pz1);
  const y0 = Math.floor(feet) - 1, y1 = Math.floor(feet);
  for (let bx = minX; bx <= maxX; bx++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let by = y0; by <= y1; by++) {
        const boxes = blockBoxes(getBlock(bx, by, bz), bx, by, bz);
        if (!boxes) continue;
        for (const b of boxes) {
          if (px1 > b[0] && px0 < b[3] && pz1 > b[2] && pz0 < b[5] && b[4] <= feet + 0.01) return true;
        }
      }
    }
  }
  return false;
}

// 被低矮台阶（≤0.5 格）挡住时尝试抬腿上去；1 格高墙抬不上去
function tryStepUp() {
  const p = player.pos;
  const savedY = p.y;
  p.y += 0.5;
  if (!blockedAt(p.x, p.y, p.z)) {
    const top = supportTop();
    if (top > -Infinity) p.y = top + PLAYER.EYE_HEIGHT;
    return true;
  }
  p.y = savedY;
  return false;
}

// 判断玩家身体是否处于水中
function checkWater() {
  const px = Math.floor(player.pos.x), py = Math.floor(player.pos.y), pz = Math.floor(player.pos.z);
  return getBlock(px, py, pz) === WATER ||
    getBlock(px, py - 1, pz) === WATER ||
    getBlock(px, py + 1, pz) === WATER;
}

// 单轴尝试移动，被挡住就退回
function moveAxis(axis, amount) {
  if (amount === 0) return true;
  const p = player.pos;
  const before = p[axis];
  p[axis] = before + amount;
  if (blockedAt(p.x, p.y, p.z)) {
    // 水平方向被低矮台阶挡住时，尝试抬腿上去；竖直方向直接退回
    if (axis !== 'y' && tryStepUp()) return true;
    p[axis] = before;
    return false;
  }
  return true;
}

/* 体素射线（DDA），返回命中的方块与命中面的法线；水不作为目标 */
export function raycastVoxel(origin, dir, maxDist = RAY_DIST) {
  let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
  const step = [dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0, dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0, dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0];
  const inv = [dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity, dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity, dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity];

  let tMax = [
    step[0] > 0 ? (x + 1 - origin.x) * inv[0] : step[0] < 0 ? (origin.x - x) * inv[0] : Infinity,
    step[1] > 0 ? (y + 1 - origin.y) * inv[1] : step[1] < 0 ? (origin.y - y) * inv[1] : Infinity,
    step[2] > 0 ? (z + 1 - origin.z) * inv[2] : step[2] < 0 ? (origin.z - z) * inv[2] : Infinity
  ];

  let normal = [0, 0, 0];
  let dist = 0;

  while (dist <= maxDist) {
    const hit = getBlock(x, y, z);
    if (hit !== AIR && hit !== WATER && y >= 0) {
      return { x, y, z, normal };
    }
    if (tMax[0] < tMax[1] && tMax[0] < tMax[2]) {
      x += step[0]; dist = tMax[0]; tMax[0] += inv[0]; normal = [-step[0], 0, 0];
    } else if (tMax[1] < tMax[2]) {
      y += step[1]; dist = tMax[1]; tMax[1] += inv[1]; normal = [0, -step[1], 0];
    } else {
      z += step[2]; dist = tMax[2]; tMax[2] += inv[2]; normal = [0, 0, -step[2]];
    }
  }
  return null;
}

// 复用的临时向量，避免每帧 new Vector3 造成 GC 抖动
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _back = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function updatePlayer(dt) {
  state.inWater = checkWater();

  _forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  _right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

  // 键鼠按键 + 触控摇杆向量（触屏摇杆经 state.touch 写入）
  let mf = (state.keys['KeyW'] ? 1 : 0) - (state.keys['KeyS'] ? 1 : 0) + state.touch.forward;
  let mr = (state.keys['KeyD'] ? 1 : 0) - (state.keys['KeyA'] ? 1 : 0) + state.touch.right;
  mf = Math.max(-1, Math.min(1, mf));
  mr = Math.max(-1, Math.min(1, mr));

  _wish.set(0, 0, 0)
    .addScaledVector(_forward, mf)
    .addScaledVector(_right, mr);
  if (_wish.lengthSq() > 0) _wish.normalize();

  // 键位职责拆分：Ctrl=奔跑（仅向前），Shift=潜行（蹲，地面）；飞行下降仍由 Shift 承担
  const ctrl = state.keys['ControlLeft'] || state.keys['ControlRight'];
  const shift = state.keys['ShiftLeft'] || state.keys['ShiftRight'];
  const sneak = shift && !player.fly && !state.inWater && player.onGround;
  const sprint = ctrl && !player.fly && !state.inWater && mf > 0;
  state.sneaking = sneak;
  state.sprinting = sprint;

  const baseSpeed = player.fly ? PLAYER.FLY_SPEED : (state.inWater ? PLAYER.SWIM_SPEED : PLAYER.WALK_SPEED);
  const mult = sneak ? PLAYER.SNEAK_MULT : sprint ? PLAYER.SPRINT_MULT : 1;
  const speed = baseSpeed * mult;

  // 潜行贴边防滑落：目标位置脚下无支撑则取消该水平分量
  if (sneak && player.onGround) {
    const nx = player.pos.x + _wish.x * speed * dt;
    const nz = player.pos.z + _wish.z * speed * dt;
    if (!supportAt(nx, player.pos.z)) _wish.x = 0;
    if (!supportAt(player.pos.x, nz)) _wish.z = 0;
  }

  // 记录水平速度，供摆臂等动画按步频使用
  player.vel.x = _wish.x * speed;
  player.vel.z = _wish.z * speed;

  if (player.fly) {
    const vy = (state.keys['Space'] ? 1 : 0) - (shift ? 1 : 0);
    player.vel.y = vy * PLAYER.FLY_RISE;
  } else if (state.inWater) {
    // 入水：弱重力缓慢下沉，空格向上划水
    player.vel.y -= PLAYER.SWIM_GRAVITY * dt;
    if (state.keys['Space']) player.vel.y = PLAYER.SWIM_RISE;
    player.vel.y = Math.max(player.vel.y, PLAYER.MAX_SINK_SPEED);
  } else {
    player.vel.y -= PLAYER.GRAVITY * dt;
    player.vel.y = Math.max(player.vel.y, PLAYER.MAX_FALL_SPEED);
    if (state.keys['Space'] && player.onGround) {
      player.vel.y = PLAYER.JUMP_SPEED;
      player.onGround = false;
    }
  }

  const dx = _wish.x * speed * dt;
  const dz = _wish.z * speed * dt;
  const dy = player.vel.y * dt;

  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dy)) / PLAYER.STEP_LENGTH));
  const sx = dx / steps, sy = dy / steps, sz = dz / steps;

  player.onGround = false;
  for (let i = 0; i < steps; i++) {
    moveAxis('x', sx);
    moveAxis('z', sz);
    const moved = moveAxis('y', sy);
    if (!moved) {
      if (sy < 0) player.onGround = true;
      player.vel.y = 0;
    }
  }

  // 脚底支撑判定：按形状盒顶面落地（含半高台阶/楼梯）
  const feetNow = player.pos.y - PLAYER.EYE_HEIGHT;
  const groundTop = supportTop();
  if (groundTop > -Infinity && feetNow - groundTop <= 0.02) player.onGround = true;

  // 世界边界钳制，防止走到网格外
  player.pos.x = Math.max(PLAYER.EDGE_MARGIN, Math.min(SX - PLAYER.EDGE_MARGIN, player.pos.x));
  player.pos.z = Math.max(PLAYER.EDGE_MARGIN, Math.min(SZ - PLAYER.EDGE_MARGIN, player.pos.z));
  player.pos.y = Math.min(SY + 2, player.pos.y);

  // 掉出世界兜底
  if (player.pos.y < PLAYER.FALL_RESET) {
    resetPlayer();
  }

  camera.rotation.set(state.pitch, state.yaw, 0);

  // 动态 FOV：奔跑/飞行时轻微拉大，平滑回位
  const targetFov = FOV.BASE + (sprint ? FOV.SPRINT : 0) + (player.fly ? FOV.FLY : 0);
  camera.fov += (targetFov - camera.fov) * Math.min(1, FOV.LERP * dt);
  camera.updateProjectionMatrix();

  if (state.camMode === 'third') {
    // 第三人称：相机绕到玩家身后，右肩过肩偏移，遇实心方块收近避免穿墙
    _back.set(-_forward.x, 0, -_forward.z);
    let dist = THIRD.DIST;
    const hit = raycastVoxel(player.pos, _back, THIRD.DIST);
    if (hit) {
      const hx = hit.x + 0.5 - player.pos.x;
      const hy = hit.y + 0.5 - player.pos.y;
      const hz = hit.z + 0.5 - player.pos.z;
      dist = Math.max(THIRD.MIN_DIST, Math.hypot(hx, hy, hz) - 0.25);
    }
    _camPos.copy(player.pos)
      .addScaledVector(_back, dist)
      .addScaledVector(_right, THIRD.SHOULDER)
      .addScaledVector(_up, THIRD.LIFT);
    camera.position.copy(_camPos);
  } else {
    camera.position.copy(player.pos);
  }
}

export function updateTarget() {
  _lookDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  state.target = raycastVoxel(camera.position, _lookDir, RAY_DIST);
  if (state.target) {
    state.targetType = getBlock(state.target.x, state.target.y, state.target.z);
    highlight.visible = true;
    highlight.position.set(state.target.x + 0.5, state.target.y + 0.5, state.target.z + 0.5);
  } else {
    state.targetType = AIR;
    highlight.visible = false;
  }
}

/* 方块操作 */

// 移除当前目标方块，撒粒子并播音效
function removeTargetBlock() {
  if (!state.target) return;
  const { x, y, z } = state.target;
  if (y <= 0) return;                                   // 保护最底层
  const type = getBlock(x, y, z);
  if (setBlock(x, y, z, AIR)) {
    spawnParticles(x, y, z, blockColor(type), 10);
    playBreak();
    state.dirty = true;
    state.editX = x;
    state.editZ = z;
  }
}

// 长按挖掘：累计进度，达到硬度后破坏
let mineTick = 0;
export function updateMining(dt) {
  if (!state.mining || !state.target) {
    state.mineProgress = 0;
    state.mineKey = '';
    return;
  }
  const t = state.target;
  const key = `${t.x},${t.y},${t.z}`;
  if (key !== state.mineKey) {
    state.mineKey = key;
    state.mineProgress = 0;
  }
  const type = getBlock(t.x, t.y, t.z);
  if (type === AIR || type === WATER) return;
  const need = MINE_TIME[type] ?? 0.5;
  state.mineProgress += dt;
  mineTick += dt;
  if (mineTick > 0.15) { playMine(); mineTick = 0; }
  if (state.mineProgress >= need) {
    removeTargetBlock();
    state.mineProgress = 0;
    state.mineKey = '';
  }
}

export function placeBlock() {
  if (!state.target) return;
  const nx = state.target.x + state.target.normal[0];
  const ny = state.target.y + state.target.normal[1];
  const nz = state.target.z + state.target.normal[2];
  if (nx < 0 || nx >= SX || nz < 0 || nz >= SZ || ny < 0 || ny >= SY) return;
  const existing = getBlock(nx, ny, nz);
  if (existing !== AIR && existing !== WATER) return;    // 空气或水中都可放置

  // 不允许把方块放进自己身体里
  const px = player.pos.x, py = player.pos.y, pz = player.pos.z;
  const overlapX = nx + 1 > px - PLAYER.HALF_WIDTH && nx < px + PLAYER.HALF_WIDTH;
  const overlapZ = nz + 1 > pz - PLAYER.HALF_WIDTH && nz < pz + PLAYER.HALF_WIDTH;
  const overlapY = ny + 1 > py - PLAYER.EYE_HEIGHT && ny < py + PLAYER.HEAD_ROOM;
  if (overlapX && overlapY && overlapZ) return;

  if (setBlock(nx, ny, nz, state.selected)) {
    spawnParticles(nx, ny, nz, blockColor(state.selected), 6);
    playPlace();
    state.dirty = true;
    state.editX = nx;
    state.editZ = nz;
  }
}

// 清空按键状态（指针解锁时调用，避免按键卡住）
export function resetKeys() {
  for (const k of Object.keys(state.keys)) state.keys[k] = false;
}

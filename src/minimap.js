/* ============================================================
 * 小地图：顶视地形缩略图 + 玩家方位箭头
 * 地形图层节流刷新；箭头随玩家位置/朝向低频重绘
 * ============================================================ */

import { SX, SZ, SEA_LEVEL } from './config.js';
import { surface, getBlock, columnIndex } from './world.js';
import { state } from './state.js';
import { player } from './player.js';

const SIZE = 120;
let canvas = null;
let ctx = null;
let terrainAt = 0;
let arrowAt = 0;

// 顶部方块 → 缩略图配色
function colorFor(x, z) {
  const h = surface[columnIndex(x, z)];
  if (h <= SEA_LEVEL) return '#3d7fb8';
  const top = getBlock(x, h, z);
  switch (top) {
    case 1: return '#5aa84a';   // 草
    case 2: return '#8a6a48';   // 泥
    case 3: case 4: return '#8a8d90'; // 石/圆石
    case 5: return '#7a5230';   // 原木
    case 7: return '#3f7d3a';   // 树叶
    case 8: return '#e3cf8f';   // 沙
    case 10: return '#b5655a';  // 砖
    case 14: return '#eef2f5';  // 雪
    default: return '#9aa0a6';
  }
}

function drawTerrain() {
  if (!ctx) return;
  const sx = SIZE / SX, sz = SIZE / SZ;
  for (let x = 0; x < SX; x++) {
    for (let z = 0; z < SZ; z++) {
      ctx.fillStyle = colorFor(x, z);
      ctx.fillRect(x * sx, z * sz, sx + 0.5, sz + 0.5);
    }
  }
}

function drawArrow() {
  if (!ctx) return;
  const px = (player.pos.x / SX) * SIZE;
  const pz = (player.pos.z / SZ) * SIZE;
  const fx = -Math.sin(state.yaw);
  const fz = -Math.cos(state.yaw);
  const ang = Math.atan2(fx, fz);

  ctx.save();
  ctx.translate(px, pz);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = 'rgba(0,0,0,.7)';
  ctx.lineWidth = 1.5;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function initMinimap() {
  canvas = document.getElementById('minimap');
  if (!canvas) return;
  canvas.width = SIZE;
  canvas.height = SIZE;
  ctx = canvas.getContext('2d');
  drawTerrain();
  drawArrow();
}

// 节流刷新：地形 1.5s，箭头 0.25s
export function updateMinimap(now) {
  if (!ctx) return;
  if (now - terrainAt > 1500) {
    drawTerrain();
    terrainAt = now;
  }
  if (now - arrowAt > 250) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    drawTerrain();
    drawArrow();
    arrowAt = now;
  }
}

// 世界重建后立即重绘地形
export function redrawMinimap() {
  terrainAt = 0;
  arrowAt = 0;
  if (ctx) { drawTerrain(); drawArrow(); }
}

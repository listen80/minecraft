/* ============================================================
 * 程序化像素贴图图集（64x64 Canvas）
 * 各方块贴图在启动时绘制一次，渲染与快捷栏都复用这张画布
 * ============================================================ */

import { TILE, ATLAS_SIZE, TILE_PX } from './config.js';
import { seeded } from './util.js';

const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = atlasCanvas.height = ATLAS_SIZE;
const actx = atlasCanvas.getContext('2d');

function drawTile(index, painter) {
  const ox = (index % 4) * TILE_PX;
  const oy = Math.floor(index / 4) * TILE_PX;
  painter(ox, oy);
}

// 用噪声调色板铺满一格
function noiseTile(index, palette, seed, scale = 1) {
  drawTile(index, (ox, oy) => {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const v = seeded(Math.floor(x / scale), Math.floor(y / scale), seed);
        actx.fillStyle = palette[Math.floor(v * palette.length) % palette.length];
        actx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  });
}

noiseTile(TILE.GRASS_TOP, ['#5aa832', '#65b83a', '#4f9a2b', '#71c245', '#63b236'], 3);
noiseTile(TILE.DIRT, ['#8a5a34', '#7d5030', '#96643b', '#6f472a', '#83552f'], 7);
noiseTile(TILE.STONE, ['#8a8a8a', '#7d7d7d', '#949494', '#727272', '#888'], 11);
noiseTile(TILE.SAND, ['#dbcf9a', '#e6dba9', '#cfc28c', '#e2d6a2'], 17);
noiseTile(TILE.LEAVES, ['#2f7d32', '#276b2a', '#358a38', '#1f5c22', '#3a9140'], 23);
noiseTile(TILE.COBBLE, ['#7f7f7f', '#6d6d6d', '#8f8f8f', '#5f5f5f'], 29, 2);

// 草方块侧面：泥土 + 顶部草皮
drawTile(TILE.GRASS_SIDE, (ox, oy) => {
  const dirt = ['#8a5a34', '#7d5030', '#96643b', '#6f472a'];
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      actx.fillStyle = dirt[Math.floor(seeded(x, y, 7) * dirt.length)];
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  const grass = ['#5aa832', '#65b83a', '#4f9a2b'];
  for (let x = 0; x < TILE_PX; x++) {
    const h = 4 + Math.floor(seeded(x, 0, 5) * 3);
    for (let y = 0; y < h; y++) {
      actx.fillStyle = grass[Math.floor(seeded(x, y, 9) * grass.length)];
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
});

// 原木侧面：竖向纹理
drawTile(TILE.WOOD_SIDE, (ox, oy) => {
  const wood = ['#6b4a2a', '#5d3f24', '#79552f', '#523719'];
  for (let x = 0; x < TILE_PX; x++) {
    const shade = wood[Math.floor(seeded(x, 0, 13) * wood.length)];
    for (let y = 0; y < TILE_PX; y++) {
      actx.fillStyle = seeded(x, y, 19) > 0.82 ? '#4a3018' : shade;
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
});

// 原木顶面：年轮
drawTile(TILE.WOOD_TOP, (ox, oy) => {
  const c = oy + TILE_PX / 2, cx = ox + TILE_PX / 2;
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const d = Math.hypot(ox + x + 0.5 - cx, oy + y + 0.5 - c);
      const ring = Math.floor(d / 2) % 2 === 0;
      actx.fillStyle = ring ? '#8a6234' : '#6b4a2a';
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
});

// 木板：横向板材
drawTile(TILE.PLANK, (ox, oy) => {
  const plank = ['#a97c46', '#9c7040', '#b3854d'];
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const board = Math.floor(y / 4);
      const line = y % 4 === 3;
      actx.fillStyle = line ? '#7d5730' : plank[Math.floor(seeded(x, board, 31) * plank.length)];
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
});

// 砖块
drawTile(TILE.BRICK, (ox, oy) => {
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const row = Math.floor(y / 4);
      const offset = row % 2 === 0 ? 0 : 4;
      const brickX = Math.floor(((x + offset) % 8) / 1);
      const mortar = y % 4 === 3 || brickX === 0;
      actx.fillStyle = mortar ? '#b8b0a6' : (seeded(x, y, 37) > 0.85 ? '#9e4034' : '#b4473a');
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
});

// 水
drawTile(TILE.WATER, (ox, oy) => {
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      actx.fillStyle = seeded(x, y, 41) > 0.7 ? '#3b7fd4' : '#2f6fc4';
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
});

// 玻璃：浅青底 + 亮边框 + 斜向高光
drawTile(TILE.GLASS, (ox, oy) => {
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const border = x === 0 || y === 0 || x === TILE_PX - 1 || y === TILE_PX - 1;
      actx.fillStyle = border ? '#cfeef2' : 'rgba(198, 233, 239, 0.35)';
      actx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  actx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (let i = 2; i < 7; i++) actx.fillRect(ox + i, oy + TILE_PX - 1 - i, 1, 1);
});

// 矿石：石质底 + 散落矿物斑
function oreTile(index, oreColor, darkColor, seed) {
  drawTile(index, (ox, oy) => {
    const stone = ['#8a8a8a', '#7d7d7d', '#949494', '#727272'];
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        actx.fillStyle = stone[Math.floor(seeded(x, y, seed) * stone.length)];
        actx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
    for (let i = 0; i < 7; i++) {
      const bx = Math.floor(seeded(i, 1, seed) * (TILE_PX - 3));
      const by = Math.floor(seeded(i, 2, seed) * (TILE_PX - 3));
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          actx.fillStyle = seeded(bx + dx, by + dy, seed + 5) > 0.4 ? oreColor : darkColor;
          actx.fillRect(ox + bx + dx, oy + by + dy, 1, 1);
        }
      }
    }
  });
}
oreTile(TILE.COAL_ORE, '#3a3a3a', '#222222', 43);
oreTile(TILE.IRON_ORE, '#c9a08a', '#a88268', 47);
noiseTile(TILE.SNOW, ['#f4f8fb', '#e8f0f6', '#ffffff', '#dde9f0'], 53);

export { atlasCanvas };

/* ============================================================
 * Three.js 加载入口：优先用仓库自带副本（离线可用），失败再退回 CDN
 * 导出模块命名空间对象，供其余模块 `import THREE from './three.js'` 使用
 * ============================================================ */

const THREE = await (async () => {
  try {
    return await import('../lib/three.module.js');
  } catch (err) {
    console.warn('本地 three.js 加载失败，改用 CDN', err);
    return import('https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js');
  }
})();

export default THREE;

/* ============================================================
 * 无头回归探针：起本地静态服务 → 启动无头 Chrome（CDP）
 * 打开页面后校验启动态、进入世界、F3 面板、区块装载、存档往返，
 * 并收集未捕获异常与控制台报错。
 *
 * 用法：node scripts/regression.cjs
 * 环境变量：PORT（静态服务端口，默认 8137）、CDP_PORT（默认 9336）、
 *           CHROME_PATH（覆盖浏览器可执行文件路径）
 * 退出码：0 全部通过；1 断言失败或存在异常/报错
 * 依赖：系统已装 Chrome / Edge；Node >= 18（内置 fetch 与 WebSocket）
 * ============================================================ */

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 8137);
const CDP_PORT = Number(process.env.CDP_PORT || 9336);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

/* ---------- 静态服务 ---------- */

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const full = path.join(root, urlPath);
  if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

/* ---------- 浏览器定位 ---------- */

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/* ---------- CDP 客户端 ---------- */

let ws = null;
let msgId = 0;
const pending = new Map();
const exceptions = [];
const consoleErrors = [];

function cdpSend(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++msgId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalExpr(expression) {
  const r = await cdpSend('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result && r.result.exceptionDetails) exceptions.push(r.result.exceptionDetails);
  return r.result && r.result.result ? r.result.result.value : undefined;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(predicate, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await predicate();
    if (ok) return true;
    await sleep(100);
  }
  throw new Error(`等待超时：${label}`);
}

/* ---------- 断言 ---------- */

const checks = [];
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail: detail === undefined ? '' : String(detail) });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : ` — ${detail}`}`);
}

async function main() {
  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  console.log(`静态服务：http://127.0.0.1:${PORT}/`);

  const chromePath = findChrome();
  if (!chromePath) throw new Error('未找到 Chrome / Edge，可设置 CHROME_PATH 环境变量');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-cdp-'));
  console.log(`浏览器：${chromePath}`);

  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${userDir}`,
    '--allow-file-access-from-files',
    '--window-size=1280,800',
    'about:blank'
  ], { stdio: 'ignore' });

  let target = null;
  try {
    // 等待 CDP 端口就绪，再取页面 target
    await waitFor(async () => {
      try {
        const v = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
        return v.ok;
      } catch (_) { return false; }
    }, 8000, 'CDP 端口就绪');

    await waitFor(async () => {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
      target = list.find((t) => t.type === 'page');
      return !!target;
    }, 5000, '页面 target');

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        const ex = d.exception || {};
        const frames = (d.stackTrace && d.stackTrace.callFrames || [])
          .map((f) => `${f.url}:${f.lineNumber}:${f.functionName || '<anonymous>'}`)
          .join(' <- ');
        exceptions.push(`${ex.description || ex.value || d.text || 'Uncaught'}${frames ? ' @ ' + frames : ''}`);
      } else if (msg.method === 'Console.messageAdded') {
        const m = msg.params.message;
        if (m.type === 'error') consoleErrors.push(m.text);
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry;
        if (e.level === 'error') consoleErrors.push(e.text);
      }
    });

    await cdpSend('Runtime.enable');
    await cdpSend('Console.enable');
    await cdpSend('Log.enable');
    await cdpSend('Page.enable');

    await cdpSend('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
    await waitFor(async () => await evalExpr('!!window.__mc'), 10000, '游戏模块加载完成');
    await sleep(400);

    // 启动态
    check('探针句柄 __mc 可用', await evalExpr('!!window.__mc'));
    check('快捷栏 14 格', await evalExpr('document.querySelectorAll("#hotbar .slot").length') === 14);
    check('种子已生成', await evalExpr('__mc.state.seed > 0'), await evalExpr('__mc.state.seed'));
    const stats0 = await evalExpr('JSON.stringify(__mc.getRenderStats())');
    const s0 = JSON.parse(stats0);
    check('世界已生成（非空气方块 > 0）', s0.blocks > 0, `${s0.blocks} 格`);
    check('区块全量装载（16 块）', await evalExpr('__mc.loadedChunkCount()') === 16, `${s0.chunks} 块`);
    check('初始未进入世界', await evalExpr('__mc.state.entered') === false);

    // 视距卸载/回载：同步中心挪出世界 → 全部卸载；挪回中心 → 全部重建
    await evalExpr('__mc.syncChunks(-100, -100)');
    const unloaded = await evalExpr('__mc.loadedChunkCount()');
    check('视距外区块卸载回收', unloaded === 0, `${unloaded} 块`);
    await evalExpr('__mc.syncChunks(28, 28)');
    const reloaded = await evalExpr('__mc.loadedChunkCount()');
    check('回到视距内区块回载', reloaded === 16, `${reloaded} 块`);

    // 点击开始探索（无头环境指针锁定会失败，走兜底进入路径）
    await evalExpr('document.getElementById("play").click()');
    await sleep(600);
    check('点击开始后 entered=true', await evalExpr('__mc.state.entered') === true);
    check('开始遮罩已隐藏', await evalExpr('document.getElementById("overlay").hidden') === true);

    // F3 调试面板
    await evalExpr('document.dispatchEvent(new KeyboardEvent("keydown", { code: "F3", bubbles: true }))');
    await sleep(150);
    check('F3 切换调试开关', await evalExpr('__mc.state.debug') === true);
    check('调试面板可见', await evalExpr('!document.getElementById("debug").hidden') === true);
    check('面板含群系行', await evalExpr('document.getElementById("debug").textContent.includes("群系")') === true);

    // 存档往返：导出 JSON → 校验导入
    const roundTrip = await evalExpr(`(() => {
      const text = __mc.exportSaveText();
      const r = __mc.importSaveText(text);
      return JSON.stringify({ ok: r.ok, len: text.length });
    })()`);
    const rt = JSON.parse(roundTrip);
    check('存档 JSON 往返一致', rt.ok === true, `${rt.len} 字符`);

    // P8：小地图 / 背包面板 / 触控控件
    check('小地图画布已挂载', await evalExpr('!!document.getElementById("minimap")'));
    check('背包面板初始收起', await evalExpr('document.getElementById("inventory").hidden') === true);
    const touchDiag = await evalExpr(`JSON.stringify({ maxTouch: navigator.maxTouchPoints, coarse: matchMedia('(pointer: coarse)').matches, hidden: document.getElementById('touchUI').hidden })`);
    check('触屏控件首次触摸前隐藏', await evalExpr('document.getElementById("touchUI").hidden') === true, touchDiag);
    check('植被实例网格已生成', await evalExpr(`__mc.scene.children.some(o => o.isInstancedMesh && o.count > 0)`) === true);

    // 视距滑杆：切近景区块收缩，切回全图回载
    await evalExpr('const s=document.getElementById("viewRadius"); s.value=1; s.dispatchEvent(new Event("input"));');
    await sleep(150);
    const chunksNear = await evalExpr('__mc.loadedChunkCount()');
    check('视距滑杆切近景后区块收缩', chunksNear <= 9, `${chunksNear} 块`);
    const rebuildDiag = await evalExpr(`(() => { try { const s=document.getElementById("viewRadius"); s.value=2; s.dispatchEvent(new Event("input")); return 'ok'; } catch(e) { return e.name + ': ' + e.message + ' || ' + (e.stack||'').split('\\n').slice(0,3).join(' / '); } })()`);
    await sleep(150);
    const chunksFull = await evalExpr('__mc.loadedChunkCount()');
    check('视距滑杆切回全图区块回载', chunksFull === 16, `${chunksFull} 块 · ${rebuildDiag}`);

    await sleep(300);
    check('无未捕获异常', exceptions.length === 0, exceptions.map((e) => e.text || e.description).join(' | '));
    check('无控制台报错', consoleErrors.length === 0, consoleErrors.join(' | '));
  } finally {
    if (ws) { try { ws.close(); } catch (_) { /* 忽略 */ } }
    chrome.kill();
    server.close();
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) { /* 忽略 */ }
  }

  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} 项通过`);
  process.exit(failed.length > 0 || exceptions.length > 0 || consoleErrors.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('回归探针失败：', err.message);
  try { server.close(); } catch (_) { /* 忽略 */ }
  process.exit(1);
});

/* ============================================================
 * 语法检查：对 src/ 下全部 JS 模块逐个跑 `node --check`
 * 用法：node scripts/syntax-check.mjs
 * 退出码：0 全部通过；1 存在语法错误（交付前必跑）
 * ============================================================ */

import { readdirSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');

if (!existsSync(srcDir)) {
  console.error('未找到 src 目录：', srcDir);
  process.exit(1);
}

const files = readdirSync(srcDir)
  .filter((f) => extname(f) === '.js')
  .sort();

let failed = 0;
for (const file of files) {
  const full = join(srcDir, file);
  const res = spawnSync(process.execPath, ['--check', full], { encoding: 'utf8' });
  if (res.status === 0) {
    console.log(`OK   ${file}`);
  } else {
    failed++;
    console.error(`FAIL ${file}`);
    if (res.stderr) console.error(res.stderr.trim());
  }
}

if (failed > 0) {
  console.error(`\n${failed} 个模块语法检查未通过`);
  process.exit(1);
}
console.log(`\n${files.length} 个模块语法检查全部通过`);

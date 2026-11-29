#!/usr/bin/env node
/**
 * Kiểm tra tuân thủ design token cho nurse-web / nurse-app (audit UI/UX).
 *
 *  1. Cấm viết cỡ chữ bằng số trực tiếp — phải dùng thang cố định
 *     (app: tokens.type.*, web: var(--text-*)).
 *  2. Mã màu viết thẳng (ngoài #fff/#000) chỉ được GIẢM: số lượng không vượt baseline
 *     trong design-tokens.baseline.json. Khi đã dọn bớt, chạy với --update để hạ baseline.
 *
 * Dùng: node scripts/check-design-tokens.mjs <thư-mục-app> [--update]
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const appDir = resolve(process.argv[2] ?? '.');
const update = process.argv.includes('--update');
const srcDir = join(appDir, 'src');
const baselinePath = join(appDir, 'design-tokens.baseline.json');

const ALLOWED_HEX = new Set(['#FFF', '#FFFFFF', '#000', '#000000']);
const FONT_LITERAL_TSX = /fontSize:\s*(['"]?)\d+(\.\d+)?(px)?\1\s*[,}\n]/g;
const FONT_LITERAL_CSS = /font-size:\s*\d+(\.\d+)?px/g;
const HEX = /#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b/g;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx|css)$/.test(name)) out.push(p);
  }
  return out;
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

const fontViolations = [];
let hexCount = 0;

for (const file of walk(srcDir)) {
  let text = readFileSync(file, 'utf8');
  const rel = relative(appDir, file);
  if (file.endsWith('.css')) {
    // Bỏ khối :root đầu tiên — đó là nơi định nghĩa token.
    const rootStart = text.indexOf(':root');
    if (rootStart !== -1) {
      const rootEnd = text.indexOf('}', rootStart) + 1;
      text = text.slice(0, rootStart) + ' '.repeat(rootEnd - rootStart) + text.slice(rootEnd);
    }
    for (const m of text.matchAll(FONT_LITERAL_CSS)) fontViolations.push(`${rel}:${lineOf(text, m.index)}  ${m[0]}`);
  } else {
    for (const m of text.matchAll(FONT_LITERAL_TSX)) fontViolations.push(`${rel}:${lineOf(text, m.index)}  ${m[0].trim()}`);
  }
  for (const m of text.matchAll(HEX)) {
    if (!ALLOWED_HEX.has(m[0].toUpperCase())) hexCount += 1;
  }
}

const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : null;

if (update || !baseline) {
  writeFileSync(baselinePath, JSON.stringify({ hardcodedHexMax: hexCount }, null, 2) + '\n');
  console.log(`design-tokens: baseline mã màu = ${hexCount} (${relative(process.cwd(), baselinePath)})`);
}

let failed = false;
if (fontViolations.length) {
  failed = true;
  console.error(`✖ ${fontViolations.length} cỡ chữ viết bằng số — dùng tokens.type.* (app) hoặc var(--text-*) (web):`);
  for (const v of fontViolations.slice(0, 30)) console.error('   ' + v);
}
const max = baseline?.hardcodedHexMax ?? hexCount;
if (hexCount > max) {
  failed = true;
  console.error(`✖ Mã màu viết thẳng tăng từ ${max} lên ${hexCount} — dùng token màu thay vì mã hex.`);
} else if (hexCount < max && !update) {
  console.log(`ℹ Mã màu viết thẳng giảm còn ${hexCount} (baseline ${max}). Chạy với --update để hạ baseline.`);
}

if (failed) process.exit(1);
console.log(`✔ design-tokens: không có cỡ chữ lẻ; mã màu viết thẳng ${hexCount}/${max}.`);

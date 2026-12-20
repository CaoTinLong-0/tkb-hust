// Sinh các file TKB giả vào test/fixtures/out/ (dùng cho e2e và thử tay). Chạy: npm run fixtures
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { FIXTURES } from './build.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });
for (const f of FIXTURES) {
  writeFileSync(join(out, f.file), f.bytes(XLSX));
  console.log('Đã ghi', join('test/fixtures/out', f.file));
}

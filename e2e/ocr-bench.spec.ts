// Đo độ chính xác đọc mã từ ảnh trên nhiều kiểu ảnh chụp giống thật. Chạy: BENCH=1 npx playwright test e2e/ocr-bench.spec.ts
import { expect, test, type Browser } from '@playwright/test';

const CODES = ['IT3100', 'IT3011', 'IT3020', 'IT3030', 'IT3040', 'IT3070', 'IT3080', 'IT3090', 'IT3103', 'IT3150', 'IT3160', 'IT3170',
  'IT3180', 'IT3190', 'IT3210', 'IT3220', 'IT3230', 'IT3240', 'IT3280', 'IT3290', 'IT3292', 'IT3323', 'IT3420', 'IT3930', 'IT3940',
  'IT4015', 'IT4062', 'IT4409', 'MI1114', 'MI1124', 'MI1134', 'MI1144', 'MI2020', 'MI3052', 'PH1110', 'PH1120', 'PH1130', 'SSH1111',
  'SSH1121', 'SSH1131', 'SSH1141', 'SSH1151', 'EM1010', 'EM1170', 'ED3220', 'ED3280', 'FL1100', 'FL1101', 'PE1014', 'PE1024',
  'MIL1210', 'MIL1220', 'MIL1230', 'ET2060', 'EE2012', 'CH1012'];
const NAMES = ['Lập trình hướng đối tượng', 'Giải tích I', 'Vật lý đại cương I', 'Triết học Mác - Lênin', 'Kỹ thuật lập trình',
  'Cấu trúc dữ liệu và thuật toán', 'Mạng máy tính', 'Cơ sở dữ liệu', 'Tiếng Anh I', 'Giáo dục thể chất A', 'Đường lối QP-AN của ĐCSVN'];

const pick = (seed: number, n: number) => Array.from({ length: n }, (_, i) => CODES[(seed * 7 + i * 5) % CODES.length]);

function table(codes: string[], o: { font: number; dark?: boolean; zebra?: boolean; head?: string; family?: string }) {
  const bg = o.dark ? '#1f1f1f' : '#fff', fg = o.dark ? '#e8e8e8' : '#222', line = o.dark ? '#444' : '#ccc';
  return `<div id="shot" style="display:inline-block;padding:12px;background:${bg};color:${fg};font:${o.font}px ${o.family || 'Arial, sans-serif'}">
  <table style="border-collapse:collapse">
  <tr style="background:${o.head || (o.dark ? '#333' : '#eef2f7')};color:${o.head ? '#fff' : fg}"><th style="border:1px solid ${line};padding:4px 8px">STT</th><th style="border:1px solid ${line};padding:4px 8px">Mã HP</th><th style="border:1px solid ${line};padding:4px 8px">Tên học phần</th><th style="border:1px solid ${line};padding:4px 8px">TC</th><th style="border:1px solid ${line};padding:4px 8px">Kỳ học</th></tr>
  ${codes.map((c, i) => `<tr style="background:${o.zebra && i % 2 ? (o.dark ? '#2a2a2a' : '#f4f8fd') : 'transparent'}"><td style="border:1px solid ${line};padding:4px 8px;text-align:center">${i + 1}</td><td style="border:1px solid ${line};padding:4px 8px">${c}</td><td style="border:1px solid ${line};padding:4px 8px">${NAMES[i % NAMES.length]}</td><td style="border:1px solid ${line};padding:4px 8px;text-align:center">${2 + (i % 3)}</td><td style="border:1px solid ${line};padding:4px 8px;text-align:center">${1 + (i % 8)}</td></tr>`).join('')}
  </table></div>`;
}

function prose(codes: string[], font: number) {
  return `<div id="shot" style="display:inline-block;width:560px;padding:14px;background:#fff;color:#333;font:${font}px Georgia, serif;line-height:1.5">
  <p>Kỳ này mình định đăng ký: ${codes.slice(0, 4).map((c, i) => `${c} (${NAMES[i]})`).join(', ')}.</p>
  <ul>${codes.slice(4).map((c, i) => `<li><b>${c}</b> – ${NAMES[(i + 4) % NAMES.length]}</li>`).join('')}</ul></div>`;
}

const SCENARIOS: { name: string; html: string; dpr: number; codes: string[] }[] = [];
const add = (name: string, codes: string[], html: string, dpr = 1) => SCENARIOS.push({ name, html, dpr, codes });
let s = 1;
add('bảng 14px', pick(s++, 15), '', 1);
add('bảng 12px sọc', pick(s++, 15), '', 1);
add('bảng 13px tối', pick(s++, 15), '', 1);
add('bảng 13px retina', pick(s++, 15), '', 2);
add('bảng 12px tiêu đề màu', pick(s++, 15), '', 1);
add('bảng 11px Times', pick(s++, 15), '', 1);
add('đoạn văn 14px', pick(s++, 9), '', 1);
add('bảng 10px rất nhỏ', pick(s++, 15), '', 1);
add('bảng 13px tối retina', pick(s++, 15), '', 2);
add('bảng 12px tối xanh', pick(s++, 15), '', 1);
SCENARIOS[0].html = table(SCENARIOS[0].codes, { font: 14 });
SCENARIOS[1].html = table(SCENARIOS[1].codes, { font: 12, zebra: true });
SCENARIOS[2].html = table(SCENARIOS[2].codes, { font: 13, dark: true, zebra: true });
SCENARIOS[3].html = table(SCENARIOS[3].codes, { font: 13, zebra: true });
SCENARIOS[4].html = table(SCENARIOS[4].codes, { font: 12, head: '#1f5fbf' });
SCENARIOS[5].html = table(SCENARIOS[5].codes, { font: 11, family: '"Times New Roman", serif' });
SCENARIOS[6].html = prose(SCENARIOS[6].codes, 14);
SCENARIOS[7].html = table(SCENARIOS[7].codes, { font: 10 });
SCENARIOS[8].html = table(SCENARIOS[8].codes, { font: 13, dark: true });
SCENARIOS[9].html = table(SCENARIOS[9].codes, { font: 12, dark: true, zebra: true, head: '#3a10e5' });

async function shot(browser: Browser, html: string, dpr: number) {
  const ctx = await browser.newContext({ deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">${html}</body></html>`);
  const buf = await p.locator('#shot').screenshot();
  await ctx.close();
  return buf.toString('base64');
}

test.skip(!process.env.BENCH, 'chỉ chạy khi đo');
test('đo độ chính xác', async ({ page, browser }) => {
  test.setTimeout(300_000);
  await page.goto('/');
  let hit = 0, total = 0, wrong = 0;
  for (const sc of SCENARIOS) {
    const b64 = await shot(browser, sc.html, sc.dpr);
    const r = await page.evaluate(async ({ b64, known }) => {
      const { recognize } = await import('/src/ocr/ocr.ts' as string);
      const { extractCodes } = await import('/src/data/codes.ts' as string);
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const t0 = performance.now();
      const text = await recognize(new Blob([bytes], { type: 'image/png' }), () => {});
      const cv = (window as any).__ocrCanvas as HTMLCanvasElement | undefined;
      return { ...extractCodes(text, new Set(known)), ms: performance.now() - t0, text, img: cv?.toDataURL() ?? ',', w: cv?.width, h: cv?.height, dark: (window as any).__ocrDark, stat: (window as any).__ocrStat };
    }, { b64, known: CODES });
    const want = new Set(sc.codes);
    const got = r.found.filter((c: string) => want.has(c));
    const extra = r.found.filter((c: string) => !want.has(c));
    hit += got.length; total += want.size; wrong += extra.length;
    const miss = [...want].filter(c => !r.found.includes(c));
    console.log(`${sc.name.padEnd(24)} ${got.length}/${want.size}  sai ${extra.length}  ${Math.round(r.ms)}ms  thiếu: ${miss.join(' ')}${extra.length ? '  thừa: ' + extra.join(' ') : ''}`);
    if (process.env.BENCH === 'text' && miss.length) console.log('   ', r.w + 'x' + r.h, 'dark=' + r.dark, JSON.stringify(r.stat), JSON.stringify(r.text).slice(0, 300));
    if (process.env.BENCH_DIR) (await import('node:fs')).writeFileSync(process.env.BENCH_DIR + '/' + sc.name.replace(/\W+/g, '_') + '.png', Buffer.from(r.img.split(',')[1], 'base64'));
  }
  console.log(`TỔNG: ${hit}/${total} (${Math.round((100 * hit) / total)}%), mã sai: ${wrong}`);
  expect(total).toBeGreaterThan(0);
});

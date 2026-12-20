// Bảo mật: chữ trong file Excel (tên môn, ghi chú, phòng, loại lớp, chương trình, tên sheet) không được chạy như HTML/JS.
import { expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';
import { HEADER, toRow } from '../test/fixtures/data';
import { toBytes } from '../test/fixtures/build';

const P = (tag: string) => `<img src=x onerror="window.__xss=(window.__xss||[]).concat('${tag}')"><script>window.__xss=['script']</script>`;

test('file Excel chứa mã độc không chạy được', async ({ page }) => {
  const rows = [HEADER,
    toRow({ id: '160001', hp: 'IT3100', name: P('name'), en: P('en'), note: P('note') + ' K70', thu: '2', tg: '0645-0910', phong: P('room'), loai: 'LT', ql: P('prog'), school: P('school'), kl: P('kl'), tt: P('status') }),
    toRow({ id: '160002', kem: '160001', hp: 'IT3100', name: P('name2'), thu: '4', tg: '0645-0820', phong: 'D9-201', loai: P('type'), ql: P('prog') }),
  ];
  const bytes = toBytes(XLSX, [{ name: 'TKB', rows }]);
  await page.goto('/');
  await page.setInputFiles('#fileInput', { name: `x"><img src=x onerror=alert(1)>.xlsx`, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  await expect(page.locator('#fileInfo')).toContainText('2 lớp');
  await page.fill('#codeInput', 'IT3100');
  await page.click('#addForm button[type=submit]');
  // chương trình có tên độc -> chọn trong hộp chọn chương trình nếu được hỏi
  const choose = page.locator('#msg [data-add]');
  if (await choose.count()) await choose.first().click();
  await page.locator('button[data-act="toggle"]').first().click();
  await page.locator('.unit').first().hover();
  await page.locator('.unit').first().click();
  await page.locator('.unit').last().click();
  await page.click('[data-pact="cmp"]');
  await page.click('#autoBtn');
  await page.keyboard.type('/');
  await page.fill('#codeInput', 'IT31');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).__xss ?? null)).toBeNull();
  expect(await page.locator('img[src="x"], .course script').count()).toBe(0);
  // nội dung vẫn hiện dưới dạng chữ
  await expect(page.locator('.course .nm').first()).toContainText('<img src=x');
});

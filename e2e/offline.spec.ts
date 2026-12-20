// Quyền riêng tư: trang không gửi yêu cầu nào ra ngoài (font tự host, không CDN, không theo dõi).
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

test('mọi yêu cầu đều về cùng máy chủ; font Archivo tự host được dùng', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) outside.push(r.url());
  });
  await page.goto('/');
  await page.setInputFiles('#fileInput', fileURLToPath(new URL('../test/fixtures/out/standard.xlsx', import.meta.url)));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.evaluate(() => document.fonts.ready);
  const font = await page.evaluate(() => ({
    family: getComputedStyle(document.body).fontFamily,
    loaded: [...document.fonts].filter(f => f.family.includes('Archivo') && f.status === 'loaded').length,
    vi: document.fonts.check('800 15px "Archivo Variable"', 'Tự chọn thời khóa biểu'),
  }));
  expect(font.family).toContain('Archivo Variable');
  expect(font.loaded).toBeGreaterThan(0);
  expect(font.vi).toBe(true);
  expect(outside).toEqual([]);
});

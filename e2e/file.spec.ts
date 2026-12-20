// Giai đoạn 1: đọc file chắc chắn (xlsx, xls, csv, file lộn xộn, file lớn trong Web Worker).
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/** Mở danh sách lớp của các môn (môn mới thêm mặc định thu gọn). */
async function openAll(page: import('@playwright/test').Page) {
  const closed = page.locator('button[data-act="toggle"][aria-expanded="false"]');
  while (await closed.count()) await closed.first().click();
}

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

for (const f of ['standard.xlsx', 'standard.xls', 'standard.csv']) {
  test(`đọc ${f}`, async ({ page }) => {
    await page.goto('/');
    await page.setInputFiles('#fileInput', fixture(f));
    await expect(page.locator('#fileInfo')).toHaveText('16 lớp, 7 học phần · bấm để đổi file');
    await page.selectOption('#progSel', 'CT CHUẨN');
    await page.fill('#codeInput', 'SSH1111');
    await page.click('#addForm button[type=submit]');
    // tên học phần tiếng Việt không bị lỗi font, lớp Chủ nhật hiện trên lưới
    await expect(page.locator('.course .nm')).toHaveText('Triết học Mác - Lênin');
    await openAll(page);
    await page.click('[data-u="160040"]');
    await expect(page.locator('.gd').last().locator('.blk')).toHaveCount(1);
  });
}

test('file lộn xộn: báo sheet bị bỏ qua và cột phải đoán', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('messy.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('9 lớp');
  const msg = page.locator('#msg');
  await expect(msg).toContainText('Bỏ qua 1/2 sheet');
  await expect(msg).toContainText('«Hướng dẫn»');
  await expect(msg).toContainText('Sheet «TKB_2026»: không nhận ra tên cột');
  await expect(msg).toContainText('Đã bỏ 1 dòng trùng');
  // lớp buổi tối tính từ tiết hiện đúng giờ trên lưới
  await page.fill('#codeInput', 'IT4100');
  await page.click('#addForm button[type=submit]');
  await openAll(page);
  await page.click('[data-u="180011"]');
  await expect(page.locator('.blk')).toContainText('17:45–20:10');
});

test('file không có bảng lớp: báo lỗi rõ ràng', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', { name: 'rac.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b,c\n1,2,3\n') });
  await expect(page.locator('#msg')).toContainText('Không đọc được file: Không tìm thấy bảng lớp nào');
  await expect(page.locator('#loadBar')).toBeHidden();
});

test('file lớn đọc trong Web Worker: có thanh tiến độ, trang không bị treo', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  // đo khoảng nghỉ dài nhất giữa các khung hình trong lúc đọc file
  await page.evaluate(() => {
    const w = window as unknown as { maxGap: number; stop: boolean };
    w.maxGap = 0; w.stop = false;
    let last = performance.now();
    const tick = (t: number) => { w.maxGap = Math.max(w.maxGap, t - last); last = t; if (!w.stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.setInputFiles('#fileInput', fixture('large.xlsx'));
  await expect(page.locator('#loadBar')).toBeVisible();
  await expect(page.locator('#fileInfo')).toContainText('%');
  const gapWhileParsing = await page.evaluate(() => (window as unknown as { maxGap: number }).maxGap);
  await expect(page.locator('#fileInfo')).toContainText('10.000 lớp', { timeout: 60_000 });
  await expect(page.locator('#loadBar')).toBeHidden();
  const gapTotal = await page.evaluate(() => { const w = window as unknown as { maxGap: number; stop: boolean }; w.stop = true; return w.maxGap; });
  console.log(`khung hình chậm nhất: lúc đang đọc ${Math.round(gapWhileParsing)}ms, cả quá trình ${Math.round(gapTotal)}ms`);
  expect(gapWhileParsing).toBeLessThan(500);
});

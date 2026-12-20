import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/** Mở danh sách lớp của các môn (môn mới thêm mặc định thu gọn). */
async function openAll(page: import('@playwright/test').Page) {
  const closed = page.locator('button[data-act="toggle"][aria-expanded="false"]');
  while (await closed.count()) await closed.first().click();
}

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

test('mở file, thêm môn, chọn lớp, xem trước, nhớ sau khi tải lại', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');

  await page.selectOption('#progSel', 'CT CHUẨN');
  await page.fill('#codeInput', 'IT3100 MI1114');
  await page.click('#addForm button[type=submit]');
  await expect(page.locator('.course')).toHaveCount(2);
  // môn mới thêm mặc định thu gọn
  await expect(page.locator('.pickers')).toHaveCount(0);
  await expect(page.locator('button[data-act="toggle"][aria-expanded="false"]')).toHaveCount(2);
  await openAll(page);
  await expect(page.locator('.pickers')).toHaveCount(2);

  // chọn IT3100: bấm lớp bài tập 160002 (T4 sáng) -> tự chọn lớp lý thuyết 160001 (T2 sáng)
  await page.click('[data-u="160002"]');
  await expect(page.locator('#msg')).toContainText('Đã chọn kèm lớp lý thuyết 160001');
  await expect(page.locator('.blk:not(.ghost)')).toHaveCount(2);

  // rê lên lớp MI1114 160011 -> khung xem trước nét đứt
  await page.hover('[data-u="160011"]');
  await expect(page.locator('.blk.ghost')).toHaveCount(2);

  // chọn 160010 (T3, T5 sáng) không trùng; đổi IT3100 sang BT 160003 (T5 chiều) vẫn không trùng
  await page.click('[data-u="160010"]');
  await expect(page.locator('.unit.on')).toHaveCount(3);
  await expect(page.locator('.blk.clash')).toHaveCount(0);

  // chọn MI1114 160011 (T2 chiều, T4 chiều) không trùng với IT3100 160001, 160002
  await page.click('[data-u="160011"]');
  await expect(page.locator('.state.warn')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await expect(page.locator('.unit.on')).toHaveCount(3); // LT 160001, BT 160002, MI1114 160011
  await expect(page.locator('.blk:not(.ghost)')).toHaveCount(4);
});

test('lịch luôn hiển thị khi cuộn danh sách lớp', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
  await page.fill('#codeInput', 'IT3100 MI1114 PH1110 SSH1111 EM1010 IT3930');
  await page.click('#addForm button[type=submit]');
  await expect(page.locator('.course')).toHaveCount(6);
  await openAll(page);
  const before = await page.locator('#gridWrap').boundingBox();
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(200);
  const after = await page.locator('#gridWrap').boundingBox();
  const vh = page.viewportSize()!.height;
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  expect(after!.y).toBeGreaterThanOrEqual(0);
  expect(after!.y + after!.height).toBeLessThanOrEqual(vh + 1);
  expect(after!.y).toBeLessThan(before!.y);
});

test('mở lần đầu luôn là chế độ sáng; chuyển sang tối thì nhớ lựa chọn', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' }); // máy để chế độ tối
  await page.goto('/');
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = page.locator('[data-theme-set="light"]'), dark = page.locator('[data-theme-set="dark"]');
  await expect(light).toHaveAttribute('aria-pressed', 'true');
  expect(await bg()).toBe('rgb(255, 255, 255)');
  await dark.click();
  await expect(dark).toHaveAttribute('aria-pressed', 'true');
  expect(await bg()).toBe('rgb(16, 22, 47)');
  await page.reload();
  await expect(dark).toHaveAttribute('aria-pressed', 'true');
  expect(await bg()).toBe('rgb(16, 22, 47)');
  await light.click();
  await page.reload();
  expect(await bg()).toBe('rgb(255, 255, 255)');
});

// Khung giờ không muốn học: thêm, gộp, xóa, tô trên lịch, lọc lớp, tự xếp tránh, lưu lại.
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
  await page.click('#opts summary');
});

async function add(page: Page, days: number[], from: string, to: string) {
  for (const d of days) await page.click(`[data-busy-day="${d}"]`);
  await page.fill('#busyFrom', from);
  await page.fill('#busyTo', to);
  await page.click('#busyForm button[type=submit]');
}

test('thêm khung giờ: hiện trong danh sách, tô xám trên lịch, tải lại vẫn còn, xóa được', async ({ page }) => {
  await add(page, [5, 3], '15:00', '17:30');
  const items = page.locator('#busyList li');
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('T3, T5 · 15:00–17:30');
  await expect(page.locator('.busy-band')).toHaveCount(2);
  await expect(page.locator('.gd').nth(1).locator('.busy-band')).toHaveCount(1); // cột T3

  await add(page, [2], '15:00', '17:30'); // cùng giờ -> gộp thứ
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('T2, T3, T5 · 15:00–17:30');

  await page.reload();
  await expect(page.locator('.busy-band')).toHaveCount(3);
  await expect(page.locator('#busyCount')).toHaveText('đang đặt 1'); // thấy được khi phần tùy chọn đang đóng
  await page.click('#opts summary');
  await page.click('[data-busy-del="0"]');
  await expect(items).toHaveCount(0);
  await expect(page.locator('#busyCount')).toBeHidden();
  await expect(page.locator('.busy-band')).toHaveCount(0);
});

test('nhập sai thì báo lỗi và không thêm', async ({ page }) => {
  const err = page.locator('#busyErr');
  await page.click('#busyForm button[type=submit]');
  await expect(err).toHaveText('Chọn ít nhất một thứ.');
  await add(page, [3], '17:30', '15:00');
  await expect(err).toHaveText('Giờ kết thúc phải sau giờ bắt đầu.');
  await page.fill('#busyTo', '');
  await page.click('#busyForm button[type=submit]');
  await expect(err).toHaveText('Nhập đủ giờ bắt đầu và giờ kết thúc.');
  await expect(page.locator('#busyList li')).toHaveCount(0);
});

test('lọc và tự xếp tránh khung giờ; chạm mép không tính', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  const ids = page.locator('.unit .id');
  // 160010: T3, T5 06:45–09:10; 160011: T2, T4 12:30–14:55
  await add(page, [3], '09:10', '12:00');
  await page.check('input[data-f="hideOff"]');
  await expect(ids).toHaveText(['160010', '160011']);
  await add(page, [3], '09:05', '09:10'); // lấn 5 phút
  await expect(ids).toHaveText(['160011']);
  await page.uncheck('input[data-f="hideOff"]');
  await expect(page.locator('[data-u="160010"]')).toContainText('vào giờ bận');
  await expect(page.locator('[data-u="160011"]')).not.toContainText('vào giờ bận');

  await page.click('#autoBtn');
  await expect(page.locator('#autoTitle')).toHaveText('Phương án 1/1');
  await page.click('#autoApply');
  await expect(page.locator('[data-u="160011"]')).toHaveAttribute('aria-pressed', 'true');
});

test('nghỉ tối chặn lớp buổi tối', async ({ page }) => {
  await page.fill('#codeInput', 'EM1010');
  await page.click('#addForm button[type=submit]');
  await page.click('[data-off="4t"]');
  await page.click('#autoBtn');
  await expect(page.locator('#msg')).toContainText('EM1010 bị chặn: 1 lớp vào giờ bận');
});

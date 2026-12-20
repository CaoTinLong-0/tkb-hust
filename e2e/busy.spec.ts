// Khung giờ không muốn học: thêm, gộp, xóa, tô trên lịch, lọc lớp, tự xếp tránh, lưu lại.
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
  await page.click('#optsBtn');
});

async function add(page: Page, days: number[], from: string, to: string) {
  for (const d of days) await page.click(`[data-busy-day="${d}"]`);
  const min = (t: string) => String(+t.slice(0, 2) * 60 + +t.slice(3));
  await page.fill('#busyTo', '1320'); // mở rộng trước để hai đầu không chặn nhau
  await page.fill('#busyFrom', min(from));
  await page.fill('#busyTo', min(to));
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
  await page.click('#optsBtn');
  await page.click('[data-busy-del="0"]');
  await expect(items).toHaveCount(0);
  await expect(page.locator('#busyCount')).toBeHidden();
  await expect(page.locator('.busy-band')).toHaveCount(0);
});

test('chưa chọn thứ thì báo lỗi và không thêm', async ({ page }) => {
  await page.click('#busyForm button[type=submit]');
  await expect(page.locator('#busyErr')).toHaveText('Chọn ít nhất một thứ.');
  await expect(page.locator('#busyList li')).toHaveCount(0);
  await page.click('[data-busy-day="3"]');
  await expect(page.locator('#busyErr')).toBeHidden();
});

test('thanh kéo: kéo từng đầu, dời cả khung, bấm ngoài khung, bàn phím', async ({ page }) => {
  const time = page.locator('#busyTime');
  await expect(time).toHaveText('15:00 – 17:30');
  const rail = (await page.locator('.slider-rail').boundingBox())!;
  const x = (h: number) => rail.x + ((h * 60 - 360) / 960) * rail.width, y = rail.y + rail.height / 2;
  const drag = async (from: number, to: number) => {
    await page.mouse.move(x(from), y);
    await page.mouse.down();
    await page.mouse.move(x((from + to) / 2), y + 30); // lệch ra ngoài thanh vẫn kéo tiếp
    await page.mouse.move(x(to), y);
    await page.mouse.up();
  };
  await drag(17.5, 19);
  await expect(time).toHaveText('15:00 – 19:00');
  await drag(15, 13);
  await expect(time).toHaveText('13:00 – 19:00');
  await drag(16, 11);
  await expect(time).toHaveText('08:00 – 14:00');
  await drag(8, 21); // không vượt qua đầu kia
  await expect(time).toHaveText('13:45 – 14:00');
  await page.mouse.click(x(20), y);
  await expect(time).toHaveText('13:45 – 20:00');
  await page.mouse.move(x(10), y); // đã thả chuột: không kéo nữa
  await expect(time).toHaveText('13:45 – 20:00');

  await page.locator('#busyFrom').focus();
  await page.keyboard.press('ArrowRight');
  await expect(time).toHaveText('14:00 – 20:00');
  await expect(page.locator('#busyFrom')).toHaveAttribute('aria-valuetext', '14:00');
  await page.click('[data-busy-day="4"]');
  await page.click('#busyForm button[type=submit]');
  await expect(page.locator('#busyList li')).toContainText('T4 · 14:00–20:00');
});

test('lọc và tự xếp tránh khung giờ', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  const ids = page.locator('.unit .id');
  // 160010: T3, T5 06:45–09:10; 160011: T2, T4 12:30–14:55
  await add(page, [3], '09:15', '12:00');
  await page.check('input[data-f="hideOff"]');
  await expect(ids).toHaveText(['160010', '160011']);
  await add(page, [3], '09:00', '09:15'); // lấn 10 phút
  await expect(ids).toHaveText(['160011']);
  await page.uncheck('input[data-f="hideOff"]');
  await expect(page.locator('[data-u="160010"]')).toContainText('vào giờ bận');
  await expect(page.locator('[data-u="160010"]')).toHaveCSS('background-image', /repeating-linear-gradient/);
  await expect(page.locator('[data-u="160011"]')).toHaveCSS('background-image', 'none');
  await expect(page.locator('[data-u="160011"]')).not.toContainText('vào giờ bận');

  await page.click('#autoBtn');
  await expect(page.locator('#autoTitle')).toHaveText('Phương án 1/1');
  await page.click('#autoApply');
  await expect(page.locator('[data-u="160011"]')).toHaveAttribute('aria-pressed', 'true');
});

test('lớp đã chọn rơi vào giờ bận: cảnh báo trên lịch và ở môn', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  await page.click('[data-u="160010"]'); // T3, T5 06:45–09:10
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  const hit = page.locator('.blk.busy-hit');
  await expect(hit).toHaveCount(0);
  await add(page, [3], '08:00', '10:00');
  await expect(hit).toHaveCount(1); // chỉ buổi T3, không phải T5
  await expect(hit).toHaveCSS('background-image', /repeating-linear-gradient/);
  await expect(hit).toHaveAttribute('aria-label', /Thứ 3.*vào giờ bận/);
  await expect(page.locator('.state.soft')).toHaveText('Vào giờ bận: T3 06:45');
  await page.click('[data-busy-del="0"]');
  await expect(hit).toHaveCount(0);
  await expect(page.locator('.state.soft')).toHaveCount(0);
});

test('vừa trùng lịch vừa vào giờ bận: giữ viền đỏ của trùng lịch', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114 SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  await page.click('button[data-act="toggle"][data-k="SSH1111|CT CHUẨN"]');
  await page.click('[data-u="160010"]'); // T3, T5 06:45
  await page.click('[data-u="160051"]'); // T5 06:45 -> trùng
  // tìm và đọc màu trong một bước, vì lịch có thể vẽ lại bất cứ lúc nào
  const look = (sel: string) => page.evaluate(s => { const c = getComputedStyle(document.querySelector(s)!); return [c.borderTopColor, c.outlineColor]; }, sel);
  await expect(page.locator('.blk.clash')).toHaveCount(2);
  const red = await look('.blk.clash');
  await add(page, [3, 5], '06:00', '08:00');
  await expect(page.locator('.blk.clash.busy-hit')).toHaveCount(2);
  expect(await look('.blk.clash.busy-hit')).toEqual(red);
  expect(await look('.blk.busy-hit:not(.clash)')).not.toEqual(red);
});

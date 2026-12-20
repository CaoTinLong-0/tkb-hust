// Giai đoạn 4: giao diện tự chọn lớp.
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));
const open = (page: Page, hp: string) => page.click(`button[data-act="toggle"][data-k="${hp}|CT CHUẨN"]`);
const card = (page: Page, hp: string) => page.locator(`#c-${hp}\\|CT\\ CHUẨN`);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
});

test('kịch bản chính: thêm 3 môn, chọn tay, xem trước, trùng, tải lại', async ({ page }) => {
  await page.fill('#codeInput', 'IT3100 MI1114 SSH1111');
  await page.click('#addForm button[type=submit]');
  await expect(page.locator('.course')).toHaveCount(3);
  for (const hp of ['IT3100', 'MI1114', 'SSH1111']) await open(page, hp);

  // chọn tay 2 lớp
  await page.click('[data-u="160002"]'); // lớp bài tập, tự chọn lý thuyết 160001
  await page.click('[data-u="160010"]');
  await expect(page.locator('.blk:not(.ghost)')).toHaveCount(4);
  await expect(page.locator('#clashStat b')).toHaveText('0');

  // rê lên lớp của môn thứ 3 -> khung xem trước nét đứt, trùng thì viền đỏ
  await page.hover('[data-u="160051"]');
  await expect(page.locator('.blk.ghost')).toHaveCount(1);
  await expect(page.locator('.blk.ghost.clash')).toHaveCount(1);
  await page.hover('[data-u="160050"]'); // T3 06:45 cũng trùng MI1114 160010
  await expect(page.locator('.blk.ghost.clash')).toHaveCount(1);
  await page.hover('[data-u="160041"]'); // CN chiều, không trùng
  await expect(page.locator('.blk.ghost')).toHaveCount(1);
  await expect(page.locator('.blk.ghost.clash')).toHaveCount(0);

  // chọn lớp trùng -> cả hai môn hiện cảnh báo, thanh trạng thái đếm 1 chỗ trùng
  await page.click('[data-u="160051"]');
  await expect(card(page, 'MI1114').locator('.state.warn')).toContainText('trùng SSH1111');
  await expect(card(page, 'SSH1111').locator('.state.warn')).toContainText('trùng MI1114');
  await expect(page.locator('#clashStat b')).toHaveText('1');
  await expect(page.locator('#clashStat')).toHaveClass(/bad/);

  // bấm vào một buổi trên lưới -> mở môn đó
  await page.keyboard.press('Escape');
  await expect(page.locator('.pickers')).toHaveCount(0);
  await page.locator('.blk', { hasText: 'IT3100' }).first().click();
  await expect(card(page, 'IT3100').locator('.pickers')).toHaveCount(1);

  // tải lại vẫn còn nguyên lựa chọn
  await page.reload();
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await expect(page.locator('.course')).toHaveCount(3);
  await expect(page.locator('.blk:not(.ghost)')).toHaveCount(5);
  await expect(page.locator('#clashStat b')).toHaveText('1');
});

test('gợi ý theo tên không dấu, phím /, gần đây', async ({ page }) => {
  await page.keyboard.press('/');
  await expect(page.locator('#codeInput')).toBeFocused();
  await page.keyboard.type('giai tich');
  await expect(page.locator('#suggest li')).toHaveCount(1);
  await expect(page.locator('#suggest li')).toContainText('MI1114');
  await page.keyboard.press('Enter');
  await expect(page.locator('.course h3')).toContainText(['MI1114']);
  await expect(page.locator('#codeInput')).toHaveValue('');

  // gõ đầu mã, chọn bằng phím mũi tên
  await page.keyboard.type('ssh');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('.course h3')).toContainText(['MI1114', 'SSH1111']);

  // xóa môn -> hiện trong "Gần đây", bấm để thêm lại
  await page.click('button[data-act="del"][data-k="MI1114|CT CHUẨN"]');
  await expect(page.locator('#recent button')).toHaveText(['MI1114']);
  await page.click('#recent button');
  await expect(page.locator('.course')).toHaveCount(2);
});

test('sắp xếp, lọc theo thứ, tránh giờ bận', async ({ page }) => {
  await page.fill('#codeInput', 'SSH1111');
  await page.click('#addForm button[type=submit]');
  await open(page, 'SSH1111');
  const ids = page.locator('.unit .id');
  await expect(ids).toHaveText(['160040', '160041', '160050', '160051']);
  await page.selectOption('select[data-f="sortBy"]', 'time');
  await expect(ids).toHaveText(['160050', '160051', '160040', '160041']);
  await page.selectOption('select[data-f="sortBy"]', 'vacancy');
  await expect(ids.last()).toHaveText('160051'); // lớp đầy xuống cuối

  await page.click('.days [data-day="8"]');
  await expect(ids).toHaveText(['160040', '160041']);
  await expect(page.locator('.comp h4')).toContainText('ẩn 2 lớp theo bộ lọc');
  await page.click('.days [data-day="8"]');

  // nghỉ sáng CN -> "Tránh giờ bận" ẩn 160040
  await page.click('#optsBtn');
  await page.click('[data-off="8s"]');
  await page.check('input[data-f="hideOff"]');
  await expect(ids).not.toContainText(['160040']);
});

test('khóa lớp: "Bỏ chọn tất cả" giữ lớp đã khóa', async ({ page }) => {
  await page.fill('#codeInput', 'IT3100 MI1114');
  await page.click('#addForm button[type=submit]');
  await open(page, 'IT3100');
  await open(page, 'MI1114');
  await page.click('[data-u="160003"]');
  await page.click('[data-u="160011"]');
  const locks = card(page, 'IT3100').locator('button[data-act="lock"]');
  await locks.nth(0).click();
  await locks.nth(1).click();
  await expect(locks.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(locks.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.click('#clearBtn');
  await expect(page.locator('#msg')).toContainText('giữ 2 lớp đang khóa');
  await expect(page.locator('.unit.on .id')).toHaveText(['160001', '160003']);
});

test('chạm giữ trên điện thoại để xem trước', async ({ page }) => {
  await page.fill('#codeInput', 'SSH1111');
  await page.click('#addForm button[type=submit]');
  await open(page, 'SSH1111');
  const u = page.locator('[data-u="160041"]');
  await u.dispatchEvent('touchstart');
  await expect(page.locator('.blk.ghost')).toHaveCount(1);
  await u.dispatchEvent('touchend');
  await expect(page.locator('.blk.ghost')).toHaveCount(0);
  // chạm giữ không làm chọn lớp
  await u.dispatchEvent('click');
  await expect(page.locator('.unit.on')).toHaveCount(0);
});

test('ô tổng kết: số có hai chữ số (12/12) không tràn ra ngoài ô', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114');
  await page.click('#addForm button[type=submit]');
  await expect(page.locator('#clashStat')).toBeVisible();
  for (const width of [1400, 1000, 390, 320]) {
    await page.setViewportSize({ width, height: 860 });
    const over = await page.evaluate(async () => {
      await document.fonts.ready;
      const boxes = [...document.querySelectorAll<HTMLElement>('.sum .stat')];
      boxes.forEach((b, i) => { b.querySelector('b')!.textContent = ['24', '12', '12/12', '10'][i]; });
      return boxes.map(b => {
        const r = document.createRange();
        r.selectNodeContents(b);
        return r.getBoundingClientRect().right - b.getBoundingClientRect().right;
      }).filter(d => d > -2);
    });
    expect(over, `rộng ${width}px`).toEqual([]);
  }
});

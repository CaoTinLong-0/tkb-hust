// Giai đoạn 7: điện thoại (ngăn kéo, lưới cuộn ngang, nút 44px), bàn phím, aria.
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

test.describe('điện thoại', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('cột trái là ngăn kéo; lịch chiếm màn hình, cuộn ngang; nút >= 44px', async ({ page }) => {
    await page.goto('/');
    const side = page.locator('#side');
    // chưa có file: ngăn kéo mở sẵn
    await expect(side).toHaveClass(/open/);
    await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
    await expect(page.locator('#fileInfo')).toContainText('16 lớp');
    await page.selectOption('#progSel', 'CT CHUẨN');
    await page.fill('#codeInput', 'IT3100 MI1114');
    await page.click('#addForm button[type=submit]');
    await expect(page.locator('#drawerSum')).toHaveText('2 môn · 6 tín chỉ · 0/2 đủ lớp');
    await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
    await page.click('[data-u="160011"]');
    await expect(page.locator('#drawerSum')).toContainText('1/2 đủ lớp');

    // đóng ngăn kéo -> chỉ còn thanh kéo ở đáy, lịch thấy rõ
    await page.click('#drawerBtn');
    await expect(side).not.toHaveClass(/open/);
    await expect(page.locator('#drawerBtn')).toHaveAttribute('aria-expanded', 'false');
    await page.waitForTimeout(300);
    const box = (await side.boundingBox())!;
    expect(844 - box.y).toBeLessThanOrEqual(64);
    const grid = page.locator('#gridWrap');
    expect(await grid.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);

    // bấm buổi học trên lưới -> mở ngăn kéo tới môn đó
    await page.locator('.blk', { hasText: 'MI1114' }).first().click();
    await expect(side).toHaveClass(/open/);
    await expect(page.locator('#c-MI1114\\|CT\\ CHUẨN .pickers')).toHaveCount(1);

    // vùng bấm đủ lớn
    for (const sel of ['#drawerBtn', '#autoBtn', 'button[data-act="toggle"]', '.days .day', '[data-u="160011"]']) {
      const b = (await page.locator(sel).first().boundingBox())!;
      expect(b.height, sel).toBeGreaterThanOrEqual(44);
    }

    // biểu mẫu giờ bận: mọi nút, ô nhập đủ lớn và không tràn ngang
    await page.click('#drawerBtn');
    await page.click('#opts summary');
    await page.click('[data-busy-day="3"]');
    await page.click('#busyForm button[type=submit]');
    await expect(page.locator('#busyList li')).toHaveCount(1);
    const heights = await page.locator('#busyForm button, #busyForm input, #offDays button').evaluateAll(els => els.map(el => (el as HTMLElement).offsetHeight));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
    // chữ trong nút không chạm viền
    const room = await page.locator('#offDays button').evaluateAll(els => els.map(el => {
      const r = document.createRange();
      r.selectNodeContents(el);
      return (el as HTMLElement).clientWidth - r.getBoundingClientRect().width;
    }));
    expect(Math.min(...room)).toBeGreaterThanOrEqual(4);
    expect(await page.locator('#busyForm').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});

test('bàn phím: Tab tới buổi học trên lưới, Enter mở môn; nút chọn lớp có aria', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
  await page.fill('#codeInput', 'MI1114');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  const u = page.locator('[data-u="160011"]');
  await expect(u).toHaveAttribute('aria-pressed', 'false');
  await expect(u).toHaveAttribute('aria-label', /Chọn lớp 160011/);
  await u.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-u="160011"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pickers')).toHaveCount(0);
  const blk = page.locator('.blk[role="button"]').first();
  await expect(blk).toHaveAttribute('aria-label', /MI1114 Giải tích I, lớp 160011/);
  await blk.focus();
  await expect(blk).toBeFocused();
  const outline = await blk.evaluate(el => getComputedStyle(el).outlineStyle);
  expect(outline).toBe('solid');
  await page.keyboard.press('Enter');
  await expect(page.locator('.pickers')).toHaveCount(1);
});

for (const [name, width, height] of [['máy tính', 1400, 860], ['điện thoại', 390, 844]] as const) {
  test(`chân trang thấy được trên ${name}, không bị ngăn kéo che`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const side = page.locator('#side');
    if (width < 900) {
      await page.click('#drawerBtn'); // lần đầu ngăn kéo mở sẵn -> đóng lại
      await expect(side).not.toHaveClass(/open/);
    }
    await expect(page.locator('.foot')).toContainText('© 2026 CTL');
    await expect(page.locator('.foot a')).toHaveText(['Mã nguồn', 'Góp ý, báo lỗi']);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    // phần tử nằm trên cùng tại tâm mỗi link phải chính là link đó
    for (const link of await page.locator('.foot a').all()) {
      await expect.poll(() => link.evaluate(a => {
        const r = a.getBoundingClientRect();
        return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === a;
      })).toBe(true);
    }
    const last = (await page.locator('.foot p').last().boundingBox())!;
    // ngăn kéo đóng có hiệu ứng trượt: chờ tới vị trí cuối
    await expect.poll(async () => (width < 900 ? (await side.boundingBox())!.y : height)).toBeGreaterThanOrEqual(last.y + last.height);
  });
}

// Giai đoạn 5: tự xếp nhiều phương án, duyệt Trước/Sau, Áp dụng; báo môn bị chặn.
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
});

test('tự xếp: duyệt phương án, áp dụng, không trùng; giữ lớp đã chọn', async ({ page }) => {
  await page.fill('#codeInput', 'IT3100 MI1114 SSH1111 PH1110');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="IT3100|CT CHUẨN"]');
  await page.click('[data-u="160003"]'); // chọn tay (kèm lý thuyết 160001), phải giữ nguyên
  await page.click('#autoBtn');
  await expect(page.locator('#autoTitle')).toHaveText(/^Phương án 1\/\d+$/);
  await expect(page.locator('#autoStats')).toContainText('ngày lên trường');
  await expect(page.locator('#autoPrev')).toBeDisabled();
  // xem trước bằng khối nét đứt, chưa đổi lựa chọn
  await expect(page.locator('.blk.ghost').first()).toBeVisible();
  await expect(page.locator('.blk.ghost.clash')).toHaveCount(0);
  const first = await page.locator('.blk.ghost').allTextContents();
  const n = +(await page.locator('#autoTitle').textContent())!.split('/')[1];
  if (n > 1) {
    await page.click('#autoNext');
    await expect(page.locator('#autoTitle')).toHaveText(`Phương án 2/${n}`);
    await expect(page.locator('#autoPrev')).toBeEnabled();
    expect(await page.locator('.blk.ghost').allTextContents()).not.toEqual(first);
    await page.click('#autoPrev');
  }
  await page.click('#autoApply');
  await expect(page.locator('#autoBox')).toBeHidden();
  await expect(page.locator('.blk.ghost')).toHaveCount(0);
  await expect(page.locator('.state.warn')).toHaveCount(0); // đủ lớp, không trùng
  await expect(page.locator('#clashStat b')).toHaveText('0');
  await expect(page.locator('#c-IT3100\\|CT\\ CHUẨN .state.ok')).toHaveText([/160001/, /160003/]);
  expect((await page.locator('.blk:not(.ghost)').allTextContents()).sort()).toEqual(first.concat(
    await page.locator('.blk:not(.ghost)', { hasText: 'IT3100' }).allTextContents()).sort());
});

test('tự xếp: Hủy không đổi gì; lớp đã khóa giữ nguyên', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114 SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('#autoBtn');
  await expect(page.locator('#autoTitle')).toContainText('Phương án 1/');
  await page.click('#autoClose');
  await expect(page.locator('#autoBox')).toBeHidden();
  await expect(page.locator('.blk')).toHaveCount(0);
  await expect(page.locator('.state.warn')).toHaveCount(2);
});

test('không xếp được: chỉ ra môn bị chặn và lớp chặn', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114 SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  await page.click('[data-u="160010"]'); // T3, T5 06:45 -> trùng 160051 (T5 06:45)
  await page.click('#optsBtn');
  await page.click('[data-off="8s"]');
  await page.click('[data-off="8c"]');
  await page.click('#autoBtn');
  const msg = page.locator('#msg');
  await expect(msg).toContainText('SSH1111 bị chặn');
  await expect(msg).toContainText('1 lớp trùng với MI1114 (160010)');
  await expect(msg).toContainText('2 lớp vào giờ bận');
  await expect(msg).toContainText('1 lớp bị hủy'); // 160050
  await expect(page.locator('#autoBox')).toBeHidden();
});

test('tiêu chí ưu tiên được lưu', async ({ page }) => {
  await page.click('#optsBtn');
  await page.uncheck('[data-pref="avoidEarly"]');
  await page.reload();
  await page.click('#optsBtn');
  await expect(page.locator('[data-pref="avoidEarly"]')).not.toBeChecked();
  await expect(page.locator('[data-pref="fewDays"]')).toBeChecked();
});

test('đang xem phương án: bấm khối trên lịch mở đúng môn, chỉ đúng lớp; vẫn áp dụng được', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114 SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('#autoBtn');
  await expect(page.locator('#autoTitle')).toContainText('Phương án 1/');
  const blk = page.locator('.blk.ghost', { hasText: 'MI1114' }).first();
  const id = (await blk.getAttribute('data-unit'))!;
  await blk.click();
  const unit = page.locator(`.unit[data-u="${id}"]`);
  await expect(unit).toBeInViewport();
  await expect(unit).toHaveClass(/trying/);
  await expect(unit).toContainText('phương án đang xem');
  await expect(unit).toHaveAttribute('aria-pressed', 'false'); // chưa áp dụng thì chưa chọn
  await expect(page.locator('#autoTitle')).toContainText('Phương án 1/'); // vẫn đang xem
  // đổi phương án -> dấu chuyển theo lớp của phương án mới
  await page.click('#autoNext');
  const now = (await page.locator('.blk.ghost', { hasText: 'MI1114' }).first().getAttribute('data-unit'))!;
  await expect(page.locator('.unit.trying')).toHaveAttribute('data-u', now);
  // bàn phím cũng mở được
  await page.locator('.blk.ghost', { hasText: 'SSH1111' }).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.unit.trying')).toHaveCount(2);
  await page.click('#autoApply');
  await expect(page.locator('.unit.trying')).toHaveCount(0);
  await expect(page.locator(`.unit[data-u="${now}"]`)).toHaveAttribute('aria-pressed', 'true');
});

test('đang xem phương án mà tự chọn một lớp: các lớp còn lại vẫn giữ, áp dụng tiếp được', async ({ page }) => {
  const ghosts = () => page.locator('.blk.ghost').evaluateAll(bs => [...new Set(bs.map(b => (b as HTMLElement).dataset.unit!))].sort());
  const title = page.locator('#autoTitle');
  await page.fill('#codeInput', 'IT3100 MI1114 SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('#autoBtn');
  await expect(title).toContainText('Phương án 1/');
  const before = await ghosts();
  const mi = (await page.locator('.blk.ghost', { hasText: 'MI1114' }).first().getAttribute('data-unit'))!;
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  // chọn đúng lớp của phương án -> chỉ lớp đó thành đã chọn
  await page.click(`.unit[data-u="${mi}"]`);
  await page.mouse.move(5, 5);
  await expect(title).toContainText('Phương án 1/');
  await expect(page.locator(`.blk:not(.ghost)[data-unit="${mi}"]`).first()).toBeVisible();
  expect(await ghosts()).toEqual(before.filter(u => u !== mi));
  // bỏ chọn -> lớp của phương án hiện lại như cũ
  await page.click(`.unit[data-u="${mi}"]`);
  await page.mouse.move(5, 5);
  expect(await ghosts()).toEqual(before);
  // chọn lớp khác của môn đó -> thay phần MI1114, các môn kia giữ nguyên
  const other = page.locator(`.unit[data-k="MI1114|CT CHUẨN"]:not([data-u="${mi}"])`).first();
  const id = (await other.getAttribute('data-u'))!;
  await other.click();
  await page.mouse.move(5, 5);
  const rest = before.filter(u => u !== mi);
  expect(await ghosts()).toEqual(rest);
  await page.click('#autoApply');
  await expect(page.locator('#autoBox')).toBeHidden();
  await expect(page.locator('.blk.ghost')).toHaveCount(0);
  for (const u of [id, ...rest]) await expect(page.locator(`.blk[data-unit="${u}"]`).first()).toBeVisible();
  await expect(page.locator('.state.warn', { hasText: 'chưa chọn' })).toHaveCount(0);
});

test('đang xem phương án: xóa môn thì môn khác vẫn giữ; tự chọn đủ lớp thì khung tự đóng', async ({ page }) => {
  await page.fill('#codeInput', 'MI1114 SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('#autoBtn');
  await expect(page.locator('#autoTitle')).toContainText('Phương án 1/');
  await page.click('button[data-act="del"][data-k="SSH1111|CT CHUẨN"]');
  await expect(page.locator('.blk.ghost', { hasText: 'SSH1111' })).toHaveCount(0);
  await expect(page.locator('.blk.ghost', { hasText: 'MI1114' }).first()).toBeVisible();
  await page.click('button[data-act="toggle"][data-k="MI1114|CT CHUẨN"]');
  await page.click('.unit.trying');
  await expect(page.locator('#autoBox')).toBeHidden();
  await expect(page.locator('.blk:not(.ghost)', { hasText: 'MI1114' }).first()).toBeVisible();
});

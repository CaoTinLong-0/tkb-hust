// Giai đoạn 2: phương án LT+BT, lớp thí nghiệm, lọc theo khóa / học lại, lớp đầy / hủy.
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
});

test('phương án LT + BT và lớp thí nghiệm riêng', async ({ page }) => {
  await page.fill('#codeInput', 'IT3100 PH1110');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"][data-k="IT3100|CT CHUẨN"]');
  const it = page.locator('#c-IT3100\\|CT\\ CHUẨN');
  await expect(it.locator('.unit .id')).toHaveText(['160001 + 160002', '160001 + 160003', '160001 + 160004']);
  await page.click('button[data-act="toggle"][data-k="PH1110|CT CHUẨN"]');
  const ph = page.locator('#c-PH1110\\|CT\\ CHUẨN');
  await expect(ph.locator('.comp h4')).toHaveText([/Lớp học · 1 phương án/, /Lớp thí nghiệm · 2 phương án/]);
  // chọn đủ 2 thành phần thì môn mới "đủ lớp"
  await ph.locator('[data-u="160020"]').click();
  await expect(page.locator('#sum')).toContainText('0/2');
  await ph.locator('[data-u="160021"]').click();
  await expect(page.locator('#sum')).toContainText('1/2');
});

test('lọc theo khóa, ẩn lớp học lại, ẩn lớp đầy / hủy', async ({ page }) => {
  await expect(page.locator('#cohortSel option')).toHaveText(['Không lọc', 'K70', 'K69']);
  await page.fill('#codeInput', 'SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('button[data-act="toggle"]');
  const ids = page.locator('.unit .id');
  await expect(ids).toHaveText(['160040', '160041', '160050', '160051']);
  await expect(page.locator('[data-u="160040"] .tag.cohort')).toHaveText('K69');
  await expect(page.locator('[data-u="160041"] .tag.cohort')).toHaveText('Toàn trường');

  await page.selectOption('#cohortSel', 'K70');
  await expect(ids).toHaveText(['160041', '160050', '160051']);
  await expect(page.locator('.comp h4')).toContainText('ẩn 1 lớp khóa khác');

  await page.check('#hideRetake');
  await expect(ids).toHaveText(['160041', '160050']);

  await page.check('input[data-f="hideFull"]');
  await expect(ids).toHaveText(['160041']);

  // bộ lọc được nhớ sau khi tải lại
  await page.reload();
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await expect(page.locator('#cohortSel')).toHaveValue('K70');
  await expect(page.locator('#hideRetake')).toBeChecked();
});

test('tự xếp không chọn lớp của khóa khác', async ({ page }) => {
  await page.selectOption('#cohortSel', 'K70');
  await page.fill('#codeInput', 'SSH1111');
  await page.click('#addForm button[type=submit]');
  await page.click('#autoBtn');
  await expect(page.locator('#autoTitle')).toContainText('Phương án 1/');
  // duyệt hết các phương án: không phương án nào dùng lớp 160040 (dành cho K69)
  const n = +(await page.locator('#autoTitle').textContent())!.split('/')[1];
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.blk.ghost').first()).toBeVisible();
    await expect(page.locator('.blk.ghost')).not.toContainText(['160040']);
    if (i < n - 1) await page.click('#autoNext');
  }
  await page.click('#autoApply');
  await expect(page.locator('.state.ok')).toHaveCount(1);
  await expect(page.locator('.state')).not.toContainText('160040');
});

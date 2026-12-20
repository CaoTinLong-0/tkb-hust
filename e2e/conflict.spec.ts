// Giai đoạn 3: báo trùng chi tiết từng buổi; khác tuần không trùng.
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

test('báo trùng ghi rõ buổi, cả hai môn cùng cảnh báo', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
  await page.fill('#codeInput', 'MI1114 SSH1111 PH1110');
  await page.click('#addForm button[type=submit]');
  for (const k of ['MI1114', 'SSH1111', 'PH1110']) await page.click(`button[data-act="toggle"][data-k="${k}|CT CHUẨN"]`);

  await page.click('[data-u="160010"]'); // T3, T5 06:45
  // lớp 160051 (T5 06:45) hiện sẵn nhãn trùng trước khi chọn
  await expect(page.locator('[data-u="160051"] .tag.red', { hasText: 'Trùng' })).toHaveText('Trùng MI1114 (T5 06:45)');
  await page.click('[data-u="160051"]');
  await expect(page.locator('#c-MI1114\\|CT\\ CHUẨN .state.warn')).toContainText('trùng SSH1111 (T5 06:45)');
  await expect(page.locator('#c-SSH1111\\|CT\\ CHUẨN .state.warn')).toContainText('trùng MI1114 (T5 06:45)');
  await expect(page.locator('.blk.clash')).toHaveCount(2);

  // hai lớp thí nghiệm cùng giờ khác tuần (3,5,7 và 4,6,8) không bị coi là trùng nhau: chọn 1 lớp, lớp kia không gắn nhãn trùng
  await page.click('[data-u="160021"]');
  await expect(page.locator('[data-u="160022"] .tag.red')).toHaveCount(0);
});

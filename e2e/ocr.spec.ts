// Dán ảnh chụp danh sách môn -> nhận chữ -> lấy mã học phần -> thêm môn.
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

/** Vẽ một "ảnh chụp" bảng môn học rồi dán vào trang như khi bấm Ctrl+V. */
async function pasteTable(page: Page, lines: string[]) {
  await page.evaluate(async rows => {
    const c = document.createElement('canvas');
    c.width = 640; c.height = 40 + rows.length * 30;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#222'; g.font = '16px Arial, sans-serif';
    rows.forEach((r, i) => g.fillText(r, 16, 30 + i * 30));
    const blob: Blob = await new Promise(ok => c.toBlob(b => ok(b!), 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'anh.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
  }, lines);
}

test('dán ảnh danh sách môn: lấy đúng mã, thêm môn', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');

  await pasteTable(page, [
    'STT   Mã HP      Tên học phần                     TC',
    '1     IT3100     Lập trình hướng đối tượng       2',
    '2     MI1114     Giải tích I                      4',
    '3     PH1110     Vật lý đại cương I               3',
    '4     XY9999     Môn không có trong file          2',
  ]);
  const box = page.locator('#ocrBox');
  await expect(box).toContainText('Tìm thấy 3 mã học phần', { timeout: 60_000 });
  await expect(box.locator('.chip input:checked')).toHaveCount(3);
  await expect(box).toContainText('Không có trong file TKB: XY9999');
  await expect(box).toContainText('Giải tích I');

  // bỏ chọn PH1110 rồi thêm
  await box.locator('.chip', { hasText: 'PH1110' }).locator('input').uncheck();
  await box.getByRole('button', { name: 'Thêm các môn đã chọn' }).click();
  await expect(box).toBeHidden();
  await expect(page.locator('.course h3')).toHaveText([/IT3100/, /MI1114/]);
});

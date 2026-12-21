// Giai đoạn 6: nhiều phương án, link chia sẻ, xuất .ics / PNG.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { fileURLToPath } from 'node:url';

const fixture = (f: string) => fileURLToPath(new URL('../test/fixtures/out/' + f, import.meta.url));

async function open(page: Page, url = '/') {
  await page.goto(url);
  await page.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await page.selectOption('#progSel', 'CT CHUẨN');
}
async function pickSome(page: Page) {
  await page.fill('#codeInput', 'IT3100 MI1114 PH1110');
  await page.click('#addForm button[type=submit]');
  for (const k of ['IT3100', 'MI1114', 'PH1110']) await page.click(`button[data-act="toggle"][data-k="${k}|CT CHUẨN"]`);
  await page.click('[data-u="160003"]'); // kèm lý thuyết 160001
  await page.click('[data-u="160011"]');
  await page.click('[data-u="160021"]');
}

test('link chia sẻ khôi phục đúng lớp (kể cả khi mở link trước khi có file)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await pickSome(page);
  await page.click('#shareBtn');
  await expect(page.locator('#msg')).toContainText('Đã sao chép link chia sẻ 4 lớp');
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/#c=160001\.160003\.160011\.160021$/);

  // người nhận: trình duyệt mới, mở link rồi mới mở file
  const other = await context.browser()!.newContext();
  const p2 = await other.newPage();
  await p2.goto(new URL(url).hash.replace(/^/, 'http://localhost:5179/'));
  await expect(p2.locator('#msg')).toContainText('Mở file TKB');
  await p2.setInputFiles('#fileInput', fixture('standard.xlsx'));
  await expect(p2.locator('#msg')).toContainText('Đã mở 4 lớp từ link chia sẻ');
  await expect(p2.locator('.tab.on')).toHaveText('Được chia sẻ');
  await expect(p2.locator('.course')).toHaveCount(3);
  await expect(p2.locator('.state.ok')).toHaveText([/160001/, /160003/, /160011/, /160021/]);
  expect(p2.url()).not.toContain('#c=');
  // mở link khi đã có file -> phương án mới, giữ phương án cũ
  await p2.goto('http://localhost:5179/#c=160010.999999');
  await expect(p2.locator('#msg')).toContainText('Đã mở 1 lớp');
  await expect(p2.locator('#msg')).toContainText('Không có trong file: 999999');
  await expect(p2.locator('.tab')).toHaveCount(3);
  await other.close();
});

test('nhiều phương án: mới, nhân bản, đổi tên, so sánh, xóa, lưu lại', async ({ page }) => {
  await open(page);
  await pickSome(page);
  await expect(page.locator('.tab')).toHaveText(['A']);
  await page.click('[data-pact="dup"]');
  await expect(page.locator('.tab')).toHaveText(['A', 'A (bản sao)']);
  await expect(page.locator('.tab.on')).toHaveText('A (bản sao)');
  await expect(page.locator('.state.ok')).toHaveCount(4);
  // đổi lớp ở bản sao, A không đổi
  await page.click('[data-u="160010"]');
  await page.click('[data-pact="rename"]');
  await page.fill('#planName', 'Sáng');
  await page.keyboard.press('Enter');
  await expect(page.locator('.tab')).toHaveText(['A', 'Sáng']);
  await page.click('[data-pact="new"]');
  await expect(page.locator('.tab.on')).toHaveText('B');
  await expect(page.locator('.course')).toHaveCount(0);
  await page.click('[data-pact="cmp"]');
  const rows = page.locator('#planCmp tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('td').nth(0)).toHaveText('9'); // tín chỉ của 3 môn
  await expect(rows.nth(1).locator('td').nth(1)).toHaveText('2/3'); // PH1110 mới chọn lớp thí nghiệm
  await expect(rows.nth(2).locator('td').nth(1)).toHaveText('0/0');
  await rows.nth(0).click();
  await expect(page.locator('.tab.on')).toHaveText('A');
  await expect(page.locator('#c-MI1114\\|CT\\ CHUẨN .state.ok')).toContainText('160011');
  await page.click('.tab:text-is("B")');
  await expect(page.locator('.tab.on')).toHaveText('B');
  page.once('dialog', d => d.accept());
  await page.click('[data-pact="del"]');
  await expect(page.locator('.tab')).toHaveText(['A', 'Sáng']);
  await page.reload();
  await expect(page.locator('#fileInfo')).toContainText('16 lớp');
  await expect(page.locator('.tab')).toHaveText(['A', 'Sáng']);
  await page.click('.tab:text-is("Sáng")');
  await expect(page.locator('#c-MI1114\\|CT\\ CHUẨN .state.ok')).toContainText('160010');
});

test('xuất .ics, Excel và PNG', async ({ page }) => {
  await open(page);
  await pickSome(page);
  await page.click('#exportBox summary');
  await page.click('#icsBtn');
  await expect(page.locator('#msg')).toContainText('Nhập ngày bắt đầu kỳ');
  await page.fill('#termStart', '2027-02-17'); // thứ Tư -> lùi về thứ Hai 15/2
  const [ics] = await Promise.all([page.waitForEvent('download'), page.click('#icsBtn')]);
  expect(ics.suggestedFilename()).toBe('tkb-A.ics');
  const text = readFileSync(await ics.path(), 'utf8');
  expect(text).toMatch(/^BEGIN:VCALENDAR\r\n/);
  // 160001 LT thứ 2 06:45, tuần 2-9,11-18 -> 16 buổi; tuần 2 thứ Hai = 22/2/2027
  expect(text).toContain('DTSTART:20270221T234500Z');
  expect(text).toContain('SUMMARY:IT3100');
  await expect(page.locator('#msg')).toContainText('lùi về thứ Hai');
  await expect(page.locator('#msg')).toContainText('15/02/2027');

  const [xlsx] = await Promise.all([page.waitForEvent('download'), page.click('#xlsxBtn')]);
  expect(xlsx.suggestedFilename()).toBe('tkb-A.xlsx');
  const wb = XLSX.read(readFileSync(await xlsx.path()), { type: 'buffer' });
  expect(wb.SheetNames).toEqual(['Lịch tuần', 'Danh sách lớp']);
  const list = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['Danh sách lớp'], { header: 1, defval: '' });
  expect(list[0][0]).toBe('Thời khóa biểu · A');
  expect(list.slice(4).map(r => r[3]).filter(v => /^\d{6}$/.test(v))).toEqual(['160001', '160003', '160011', '160011', '160021']);
  // khối tô màu theo môn trên lịch tuần: IT3100 là môn đầu tiên -> màu đầu tiên của bảng màu
  expect(wb.Sheets['Lịch tuần']['!merges']?.length).toBeGreaterThan(5);
  const wbs = XLSX.read(readFileSync(await xlsx.path()), { type: 'buffer', cellStyles: true });
  const cells = Object.entries(wbs.Sheets['Lịch tuần']).filter(([k]) => !k.startsWith('!')) as [string, XLSX.CellObject][];
  expect(cells.some(([, c]) => String(c.v).startsWith('IT3100\n160001') && c.s?.fgColor?.rgb === '3A10E5')).toBe(true);
  await expect(page.locator('#msg')).toContainText('Đã tải bảng Excel');

  const [png] = await Promise.all([page.waitForEvent('download'), page.click('#pngBtn')]);
  expect(png.suggestedFilename()).toBe('tkb-A.png');
  const buf = readFileSync(await png.path());
  expect([...buf.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(buf.length).toBeGreaterThan(20_000);
});

// Hàng công cụ xuống dòng thì nút "Xuất" có thể nằm sát trái: menu vẫn phải nằm trọn trong khung lịch
for (const width of [920, 1000, 1100, 1200, 1300, 1400]) {
  test(`menu Xuất không bị cắt khi cửa sổ rộng ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.goto('/');
    await page.click('#exportBox summary');
    const menu = (await page.locator('.export-menu').boundingBox())!;
    const panel = (await page.locator('#panel').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(panel.x);
    expect(menu.x + menu.width).toBeLessThanOrEqual(panel.x + panel.width);
    await page.click('#icsBtn', { timeout: 3000 });
    await expect(page.locator('#msg')).toContainText('Chưa chọn lớp nào');
  });
}

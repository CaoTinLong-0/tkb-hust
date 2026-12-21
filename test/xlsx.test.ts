// Xuất thời khóa biểu ra Excel (.xlsx) có màu.
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import type { Course, Slot } from '../src/data/model';
import { buildXlsx, LIST_HEAD, listRows, PT_PER_MIN, weekLayout, type XlsxPick } from '../src/export/xlsx';
import { crc32, Sheet, writeXlsx, xml } from '../src/export/xlsxw';
import { standardSheet } from './fixtures/data';
import { roundTrip } from './helpers';

const r = roundTrip([{ name: 'TKB', rows: standardSheet() }]);
const pick = (key: string, cid: string, u: string, color = '#3a10e5'): XlsxPick => {
  const co = r.courses.get(key) as Course;
  const unit = co.components.find(c => c.id === cid)!.units.find(x => x.key === u)!;
  return { key: co.key, hp: co.hp, name: co.name, credits: co.credits, color, classes: unit.classes };
};
const picks = () => [
  pick('IT3100|CT CHUẨN', 'main', '160001'),
  pick('IT3100|CT CHUẨN', 'bt', '160003'),
  pick('MI1114|CT CHUẨN', 'main', '160011', '#008a27'),
  pick('PH1110|CT CHUẨN', 'tn', '160021', '#d14900'),
];
const slot = (day: number, start: number, end: number, extra: Partial<Slot> = {}): Slot =>
  ({ day, start, end, weeksText: '', weeks: new Set(), room: '', ...extra });
const fake = (hp: string, slots: Slot[], color = '#1557ff'): XlsxPick =>
  ({ key: hp, hp, name: 'Môn ' + hp, credits: null, color, classes: [{ id: '1' + hp, type: '', slots }] });
const O = { title: 'Thời khóa biểu · A', subtitle: '9 tín chỉ · 4 lớp' };

const read = (bytes: Uint8Array) => XLSX.read(bytes, { type: 'array', cellFormula: true });
const aoa = (ws: XLSX.WorkSheet) => XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '', raw: false });
/** Nội dung một file XML bên trong .xlsx */
const part = (bytes: Uint8Array, path: string): string => {
  const cfb = XLSX.CFB.read(bytes, { type: 'array' });
  return new TextDecoder().decode(XLSX.CFB.find(cfb, '/' + path)!.content as Uint8Array);
};

describe('xuất Excel: danh sách lớp', () => {
  it('mỗi buổi một dòng, theo thứ tự lựa chọn; tín chỉ chỉ ở dòng đầu mỗi môn', () => {
    const body = listRows(picks()).map(x => x.values);
    // 160001 (1 buổi), 160003 (1), 160011 (2 buổi), 160021 (1)
    expect(body.map(x => x[3])).toEqual(['160001', '160003', '160011', '160011', '160021']);
    expect(body.map(x => x[2])).toEqual([2, '', 4, '', 3]);
    expect(body[0]).toEqual(['IT3100', 'Lập trình hướng đối tượng', 2, '160001', 'LT', 'Thứ 2', '06:45', '09:10', '2-9,11-18', 'D9-101', '']);
    expect(body.slice(2, 4).map(x => x[5])).toEqual(['Thứ 2', 'Thứ 4']); // xếp theo thứ
    expect(body[4].slice(5, 10)).toEqual(['Thứ 7', '06:45', '10:05', '3,5,7', 'D3-TN']);
  });

  it('ghi chú trùng lịch (có xét tuần) và lớp chưa có lịch', () => {
    const rows = listRows([
      fake('A1', [slot(2, 405, 550, { weeks: new Set([2, 3]) })]),
      fake('B1', [slot(2, 500, 600, { weeks: new Set([3]) })]), // trùng A1 tuần 3
      fake('C1', [slot(2, 500, 600, { weeks: new Set([4]) })]), // cùng giờ nhưng khác tuần với A1, B1
      fake('D1', []),
    ]);
    expect(rows.map(x => x.values[10])).toEqual(['Trùng lịch với B1', 'Trùng lịch với A1', '', 'Chưa có lịch']);
    expect(rows.map(x => [x.clash, x.noSlot])).toEqual([[true, false], [true, false], [false, false], [false, true]]);
  });
});

describe('xuất Excel: bố cục lịch tuần', () => {
  it('mốc giờ gồm mọi giờ tròn và đầu/cuối từng buổi; khối nằm đúng dòng', () => {
    const L = weekLayout(picks());
    expect(L.marks[0]).toBe(360); // 6h
    expect(L.marks.at(-1)).toBe(18 * 60);
    for (let m = 360; m <= 1080; m += 60) expect(L.marks).toContain(m);
    for (const m of [405, 550, 750, 835, 895, 605]) expect(L.marks).toContain(m);
    expect(L.days.map(d => d.day)).toEqual([2, 3, 4, 5, 6, 7]); // không học CN -> không có cột CN
    expect(L.cols).toBe(7);
    const b = L.blocks.find(x => x.cls.id === '160001')!;
    expect([L.marks[b.row[0]], L.marks[b.row[1] + 1]]).toEqual([405, 550]); // 06:45 – 09:10
    expect(b.col).toEqual([1, 1]);
    expect(L.blocks.filter(x => x.cls.id === '160011').map(x => x.col[0])).toEqual([1, 3]); // T2, T4
  });

  it('buổi chồng giờ chia làn; nhóm ít làn hơn thì giãn ra; trùng lịch được đánh dấu; có CN thì có cột CN', () => {
    const L = weekLayout([
      fake('A', [slot(2, 420, 540)]),
      fake('B', [slot(2, 480, 600)]),
      fake('C', [slot(2, 420, 480, { weeks: new Set([1]) }), slot(2, 480, 540, { weeks: new Set([2]) })]),
      fake('D', [slot(2, 780, 900), slot(8, 420, 540)]),
    ]);
    const day2 = L.days[0];
    expect(day2).toEqual({ day: 2, col: 1, lanes: 3 });
    expect(L.days.at(-1)).toEqual({ day: 8, col: 9, lanes: 1 }); // T2 chiếm cột 1–3, T3…T7 cột 4–8
    expect(L.cols).toBe(10);
    // cùng nhóm chồng giờ: A, B, C(7–8h) mỗi buổi một làn; C(8–9h) nối tiếp C(7–8h) nên dùng lại làn đó
    // (xếp làn như lưới trên trang: buổi bắt đầu sớm, kết thúc sớm đứng trước)
    const col = (hp: string, start: number) => L.blocks.find(x => x.pick === 'ABCD'.indexOf(hp) && x.s.start === start)!.col;
    expect([col('A', 420), col('B', 480), col('C', 420), col('C', 480)]).toEqual([[2, 2], [3, 3], [1, 1], [1, 1]]);
    // buổi chiều đứng một mình: chiếm cả 3 làn
    expect(L.blocks.find(x => x.s.start === 780)!.col).toEqual([1, 3]);
    // A, B, C đều trùng nhau ở một tuần nào đó (tuần trống = mọi tuần); D không trùng ai
    expect(L.blocks.filter(x => x.clash).map(x => x.s.start).sort()).toEqual([420, 420, 480, 480]);
    // khối không chồng nhau trên lưới
    const seen = new Set<string>();
    for (const b of L.blocks) for (let r = b.row[0]; r <= b.row[1]; r++) for (let c = b.col[0]; c <= b.col[1]; c++) {
      expect(seen.has(`${r},${c}`)).toBe(false);
      seen.add(`${r},${c}`);
    }
  });
});

describe('xuất Excel: file .xlsx', () => {
  const bytes = buildXlsx(picks(), O);

  it('đọc lại được: "Lịch tuần" trước, "Danh sách lớp" sau, đúng nội dung', () => {
    const wb = read(bytes);
    expect(wb.SheetNames).toEqual(['Lịch tuần', 'Danh sách lớp']);
    const list = aoa(wb.Sheets['Danh sách lớp']);
    expect(list[0][0]).toBe('Thời khóa biểu · A');
    expect(list[1][0]).toBe('9 tín chỉ · 4 lớp');
    expect(list[3]).toEqual(LIST_HEAD);
    expect(list[4].slice(0, 4)).toEqual(['IT3100', 'Lập trình hướng đối tượng', '2', '160001']);
    expect(list[9].filter(Boolean)).toEqual(['Tổng', '9', '4 lớp']);
    expect(wb.Sheets['Danh sách lớp'].D5.t).toBe('s'); // mã lớp giữ dạng chữ
    expect(wb.Sheets['Danh sách lớp']['!autofilter']?.ref).toBe('A4:K9');

    const ws = wb.Sheets['Lịch tuần'];
    const week = aoa(ws);
    expect(week[3].filter(Boolean)).toEqual(['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']);
    expect(week[4][0]).toBe('6h');
    // khối 160001: gộp ô ở cột B (Thứ 2), chữ có mã HP, mã lớp, giờ, phòng, tuần
    const L = weekLayout(picks());
    const b = L.blocks.find(x => x.cls.id === '160001')!;
    const top = 4 + b.row[0];
    expect(ws['!merges']).toContainEqual({ s: { r: top, c: 1 }, e: { r: 4 + b.row[1], c: 1 } });
    expect(ws[XLSX.utils.encode_cell({ r: top, c: 1 })].v).toBe('IT3100\n160001 · LT\n06:45–09:10\nD9-101\nT.2-9,11-18');
    // chú thích màu từng môn
    expect(week.flat()).toContain('MI1114 · Giải tích I · 4 TC');
  });

  it('có màu, dòng cao theo phút, cố định dòng tiêu đề', () => {
    const sheet1 = part(bytes, 'xl/worksheets/sheet1.xml'), styles = part(bytes, 'xl/styles.xml');
    // màu môn và màu Gamut (navy, be)
    for (const c of ['FF3A10E5', 'FF008A27', 'FFD14900', 'FF10162F', 'FFFFF0E5']) expect(styles).toContain(`rgb="${c}"`);
    expect(styles).not.toContain('FFE91C11'); // không trùng lịch -> không có đỏ
    // dòng 06:45–09:10 dài 145 phút, chia theo mốc giờ: 6:45-7h (15'), 7-8h, 8-9h, 9h-9:10 (10')
    const L = weekLayout(picks());
    const i = L.marks.indexOf(405);
    expect(sheet1).toContain(`<row r="${5 + i}" ht="${15 * PT_PER_MIN}" customHeight="1">`);
    expect(sheet1).toContain(`<row r="${5 + i + 1}" ht="${60 * PT_PER_MIN}" customHeight="1">`);
    expect(sheet1).toContain('state="frozen"');
    expect(sheet1).toContain('showGridLines="0"');
  });

  it('trùng lịch: viền đỏ và ghi rõ trong khối', () => {
    const b = buildXlsx([fake('A', [slot(3, 420, 540)]), fake('B', [slot(3, 480, 600)])], O);
    expect(part(b, 'xl/styles.xml')).toContain('<left style="thick"><color rgb="FFE91C11"/></left>');
    expect(part(b, 'xl/sharedStrings.xml')).toContain('⚠ TRÙNG LỊCH');
  });

  it('giá trị lạ từ file TKB vẫn là chữ, không thành công thức hay thẻ XML', () => {
    const bad: XlsxPick = { key: 'X', hp: '=HYPERLINK("http://x","a")', name: '<script>alert(1)</script> & "q"\u0007', credits: 1, color: '#3a10e5',
      classes: [{ id: '+1-2', type: '@SUM(A1)', slots: [slot(3, 400, 500, { room: '<b>D9</b>' })] }] };
    const b = buildXlsx([bad], O);
    for (let k = 1; k <= 2; k++) expect(part(b, `xl/worksheets/sheet${k}.xml`)).not.toContain('<f>');
    const sst = part(b, 'xl/sharedStrings.xml');
    expect(sst).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot;');
    expect(sst).not.toContain('<script>');
    expect(sst).not.toContain('\u0007');
    const ws = read(b).Sheets['Danh sách lớp'];
    for (const ref of ['A5', 'B5', 'D5', 'E5', 'J5']) {
      expect(ws[ref].t).toBe('s');
      expect(ws[ref].f).toBeUndefined();
    }
    expect(aoa(ws)[4].slice(0, 5)).toEqual(['=HYPERLINK("http://x","a")', '<script>alert(1)</script> & "q"', '1', '+1-2', '@SUM(A1)']);
  });

  it('chưa chọn lớp nào vẫn ra file hợp lệ', () => {
    const wb = read(buildXlsx([], O));
    expect(aoa(wb.Sheets['Lịch tuần'])[3].filter(Boolean)).toEqual(['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']);
    expect(wb.Sheets['Danh sách lớp']['!autofilter']).toBeUndefined();
  });
});

describe('bộ ghi .xlsx', () => {
  it('CRC-32 và escape XML', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(xml('a<b>&"c"\u0000\u001f')).toBe('a&lt;b&gt;&amp;&quot;c&quot;');
  });
  it('tên sheet không hợp lệ hoặc trùng thì được sửa', () => {
    const wb = read(writeXlsx([new Sheet('a/b?'), new Sheet('A/B?'), new Sheet('x'.repeat(40)), new Sheet('')]));
    expect(wb.SheetNames).toEqual(['a b', 'A B 2', 'x'.repeat(31), 'Sheet4']);
  });
});

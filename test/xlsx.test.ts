// Xuất thời khóa biểu ra Excel (.xlsx).
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import type { Course, Slot } from '../src/data/model';
import { buildXlsx, LIST_HEAD, listRows, weekRows, type XlsxPick } from '../src/export/xlsx';
import { standardSheet } from './fixtures/data';
import { roundTrip } from './helpers';

const r = roundTrip([{ name: 'TKB', rows: standardSheet() }]);
const pick = (key: string, cid: string, u: string): XlsxPick => {
  const co = r.courses.get(key) as Course;
  const unit = co.components.find(c => c.id === cid)!.units.find(x => x.key === u)!;
  return { key: co.key, hp: co.hp, name: co.name, credits: co.credits, classes: unit.classes };
};
const picks = () => [
  pick('IT3100|CT CHUẨN', 'main', '160001'),
  pick('IT3100|CT CHUẨN', 'bt', '160003'),
  pick('MI1114|CT CHUẨN', 'main', '160011'),
  pick('PH1110|CT CHUẨN', 'tn', '160021'),
];
const slot = (day: number, start: number, end: number, extra: Partial<Slot> = {}): Slot =>
  ({ day, start, end, weeksText: '', weeks: new Set(), room: '', ...extra });
const read = (bytes: Uint8Array) => XLSX.read(bytes, { type: 'array', cellFormula: true });
const aoa = (ws: XLSX.WorkSheet) => XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '', raw: false });

describe('xuất Excel: danh sách lớp', () => {
  it('mỗi buổi một dòng, theo thứ tự lựa chọn; tín chỉ chỉ ở dòng đầu mỗi môn', () => {
    const rows = listRows(picks(), { title: 'Thời khóa biểu · A', subtitle: '9 tín chỉ' });
    expect(rows.slice(0, 4)).toEqual([['Thời khóa biểu · A'], ['9 tín chỉ'], [], LIST_HEAD]);
    const body = rows.slice(4, -2);
    // 160001 (1 buổi), 160003 (1), 160011 (2 buổi), 160021 (1)
    expect(body.map(x => x[3])).toEqual(['160001', '160003', '160011', '160011', '160021']);
    expect(body.map(x => x[2])).toEqual([2, '', 4, '', 3]);
    expect(body[0]).toEqual(['IT3100', 'Lập trình hướng đối tượng', 2, '160001', 'LT', 'Thứ 2', '06:45', '09:10', '2-9,11-18', 'D9-101', '']);
    expect(body.slice(2, 4).map(x => x[5])).toEqual(['Thứ 2', 'Thứ 4']); // xếp theo thứ
    expect(body[4].slice(5, 10)).toEqual(['Thứ 7', '06:45', '10:05', '3,5,7', 'D3-TN']);
    expect(rows.at(-1)![0]).toMatch(/tham khảo/);
  });

  it('ghi chú trùng lịch (có xét tuần) và lớp chưa có lịch', () => {
    const p = (hp: string, slots: Slot[]): XlsxPick => ({ key: hp, hp, name: hp, credits: null, classes: [{ id: hp + '1', type: '', slots }] });
    const list = [
      p('A1', [slot(2, 405, 550, { weeks: new Set([2, 3]) })]),
      p('B1', [slot(2, 500, 600, { weeks: new Set([3]) })]), // trùng A1 tuần 3
      p('C1', [slot(2, 500, 600, { weeks: new Set([4]) })]), // cùng giờ nhưng khác tuần với A1, B1
      p('D1', []),
    ];
    const body = listRows(list, { title: 't' }).slice(4, -2);
    expect(body.map(x => x[10])).toEqual(['Trùng lịch với B1', 'Trùng lịch với A1', '', 'Chưa có lịch']);
    expect(body.map(x => x[2])).toEqual(['', '', '', '']);
  });
});

describe('xuất Excel: lịch tuần', () => {
  it('lưới giờ × thứ, mỗi khoảng giờ một dòng', () => {
    const rows = weekRows(picks());
    expect(rows[0]).toEqual(['Giờ', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']); // không học CN -> không có cột CN
    expect(rows.slice(1).map(x => x[0])).toEqual(['06:45–09:10', '06:45–10:05', '12:30–13:55', '12:30–14:55']);
    expect(rows[1][1]).toBe('IT3100 Lập trình hướng đối tượng · 160001 LT · D9-101 · tuần 2-9,11-18');
    expect(rows[2][6]).toBe('PH1110 Vật lý đại cương I · 160021 TN · D3-TN · tuần 3,5,7');
    expect(rows[4][1]).toMatch(/^MI1114 .* · 160011/);
    expect(rows[4][3]).toMatch(/^MI1114 .* · 160011/);
    expect(rows[1].slice(2)).toEqual(['', '', '', '', '']);
  });
  it('có cột CN khi học Chủ nhật; trùng lịch ghi rõ', () => {
    const p = (hp: string, s: Slot): XlsxPick => ({ key: hp, hp, name: 'Môn ' + hp, credits: 2, classes: [{ id: '1' + hp, type: '', slots: [s] }] });
    const rows = weekRows([p('A', slot(8, 420, 540)), p('B', slot(8, 420, 540, { room: 'P1' }))]);
    expect(rows[0].at(-1)).toBe('CN');
    expect(rows[1].at(-1)).toBe('A Môn A · 1A · (TRÙNG LỊCH) / B Môn B · 1B · P1 · (TRÙNG LỊCH)');
  });
});

describe('xuất Excel: file .xlsx', () => {
  it('đọc lại được, đủ hai sheet, có lọc trên bảng', () => {
    const wb = read(buildXlsx(picks(), { title: 'Thời khóa biểu · A', subtitle: '9 tín chỉ · 4 lớp' }));
    expect(wb.SheetNames).toEqual(['Danh sách lớp', 'Lịch tuần']);
    const list = aoa(wb.Sheets['Danh sách lớp']);
    expect(list[0][0]).toBe('Thời khóa biểu · A');
    expect(list[3]).toEqual(LIST_HEAD);
    expect(list[4].slice(0, 4)).toEqual(['IT3100', 'Lập trình hướng đối tượng', '2', '160001']);
    expect(wb.Sheets['Danh sách lớp'].D5.t).toBe('s'); // mã lớp giữ dạng chữ
    expect(wb.Sheets['Danh sách lớp']['!autofilter']?.ref).toBe('A4:K9');
    expect(aoa(wb.Sheets['Lịch tuần'])[1][1]).toContain('160001');
  });
  it('giá trị lạ từ file TKB vẫn là chữ, không thành công thức hay thẻ HTML', () => {
    const bad: XlsxPick = { key: 'X', hp: '=HYPERLINK("http://x","a")', name: '<script>alert(1)</script> & "q"', credits: 1,
      classes: [{ id: '+1-2', type: '@SUM(A1)', slots: [slot(3, 400, 500, { room: '<b>D9</b>' })] }] };
    const wb = read(buildXlsx([bad], { title: 'T' }));
    const ws = wb.Sheets['Danh sách lớp'];
    for (const ref of ['A5', 'B5', 'D5', 'E5', 'J5']) {
      expect(ws[ref].t).toBe('s');
      expect(ws[ref].f).toBeUndefined();
    }
    expect(aoa(ws)[4].slice(0, 5)).toEqual(['=HYPERLINK("http://x","a")', '<script>alert(1)</script> & "q"', '1', '+1-2', '@SUM(A1)']);
    expect(aoa(wb.Sheets['Lịch tuần'])[1][2]).toContain('<b>D9</b>');
  });
  it('chưa chọn lớp nào vẫn ra file hợp lệ', () => {
    const wb = read(buildXlsx([], { title: 'T' }));
    expect(aoa(wb.Sheets['Lịch tuần'])).toEqual([['Giờ', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']]);
  });
});

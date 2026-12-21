// Giai đoạn 1: đọc file TKB chắc chắn.
import { describe, expect, it } from 'vitest';
import { HEADER, junkSheet, messySheet, standardSheet, toRow, unnamedSheet } from './fixtures/data';
import { roundTrip } from './helpers';
import { parseDay, parseSheets, parseTime, parseWeeks, timeFromPeriods } from '../src/data/parse';

const hm = (h: number, m: number) => h * 60 + m;
const slotsOf = (r: ReturnType<typeof roundTrip>, id: string) =>
  r.classes.get(id)!.slots.map(s => ({ day: s.day, start: s.start, end: s.end, weeks: [...s.weeks] }));
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const countSlots = (r: ReturnType<typeof roundTrip>) => [...r.classes.values()].reduce((n, c) => n + c.slots.length, 0);

describe('các hàm đọc giá trị', () => {
  it('giờ dạng 0645-0910 và các biến thể', () => {
    expect(parseTime('0645-0910')).toEqual([hm(6, 45), hm(9, 10)]);
    expect(parseTime('645-910')).toEqual([hm(6, 45), hm(9, 10)]);
    expect(parseTime('17:45 – 20:10')).toEqual([hm(17, 45), hm(20, 10)]);
    for (const t of ['0645−0910', '0645—0910', '06:45 ‑ 09:10', '0645 ~ 0910', '0645 đến 0910']) expect(parseTime(t), t).toEqual([hm(6, 45), hm(9, 10)]);
    expect(parseTime('NULL')).toBeNull();
  });
  it('tiết + kíp: sáng, chiều, tối', () => {
    expect(timeFromPeriods('Sáng', 1, 3)).toEqual([hm(6, 45), hm(9, 10)]);
    expect(timeFromPeriods('Chiều', 1, 3)).toEqual([hm(12, 30), hm(14, 55)]);
    expect(timeFromPeriods('Chiều', 7, 9)).toEqual([hm(12, 30), hm(14, 55)]);
    expect(timeFromPeriods('Tối', 1, 3)).toEqual([hm(17, 45), hm(20, 10)]);
    expect(timeFromPeriods('Tối', 13, 15)).toEqual([hm(17, 45), hm(20, 10)]);
    expect(timeFromPeriods('', 13, 14)).toEqual([hm(17, 45), hm(19, 15)]);
    expect(timeFromPeriods('Sáng', '', 3)).toBeNull();
  });
  it('tuần', () => {
    expect([...parseWeeks('2-9,11-18')]).toEqual([...range(2, 9), ...range(11, 18)]);
    expect([...parseWeeks('3,5,7')]).toEqual([3, 5, 7]);
    expect([...parseWeeks('2 - 9')]).toEqual(range(2, 9));
    expect([...parseWeeks('2–4; 6')]).toEqual([2, 3, 4, 6]);
    expect(parseWeeks('NULL').size).toBe(0);
  });
  it('tuần: "22-25" là từ tuần 22 đến tuần 25, với mọi kiểu dấu gạch / chữ "đến"', () => {
    const r = range(22, 25);
    // gạch thường, gạch ngắn, gạch dài, dấu trừ, gạch không ngắt dòng, gạch Unicode, gạch toàn khổ, dấu ~
    for (const d of ['-', '–', '—', '−', '‑', '‐', '‒', '―', '－', '~']) {
      expect([...parseWeeks(`22${d}25`)], `22${d}25`).toEqual(r);
      expect([...parseWeeks(`22 ${d} 25`)], `22 ${d} 25`).toEqual(r);
    }
    for (const w of ['22 đến 25', '22 tới 25', 'Tuần 22 đến tuần 25', '22->25', '22 → 25', '22..25', 'T22-25', 'Tuần 22-25', '22-25.', '22\u00a0-\u00a025', '25-22']) {
      expect([...parseWeeks(w)], w).toEqual(r);
    }
    expect([...parseWeeks('22−25, 27 — 28; 30')]).toEqual([...r, 27, 28, 30]);
    expect([...parseWeeks('22 25')]).toEqual([22, 25]); // không có dấu gạch: hai tuần riêng
  });
  it('thứ', () => {
    expect(['2', '7', '8', 'CN', 'Chủ nhật', 'Thứ 3', 'T5'].map(parseDay)).toEqual([2, 7, 8, 8, 8, 3, 5]);
    expect(['1', '9', '', 'NULL'].map(parseDay)).toEqual([null, null, null, null]);
  });
});

describe('file chuẩn', () => {
  for (const type of ['xlsx', 'xls', 'csv'] as const) {
    it(`đọc đúng dạng .${type}`, () => {
      const r = roundTrip([{ name: 'TKB', rows: standardSheet() }], type);
      expect(r.classes.size).toBe(16);
      expect(countSlots(r)).toBe(17);
      expect(r.courses.size).toBe(7);
      expect(r.classes.get('160010')!.note).toBe('K70');
      expect(r.classes.get('160060')!.slots).toEqual([]);
      expect(slotsOf(r, '160021')).toEqual([{ day: 7, start: hm(6, 45), end: hm(10, 5), weeks: [3, 5, 7] }]);
      expect(slotsOf(r, '160040')[0].day).toBe(8);
      expect(slotsOf(r, '160041')[0].day).toBe(8);
      expect(slotsOf(r, '160030')).toEqual([{ day: 4, start: hm(17, 45), end: hm(20, 10), weeks: [...range(2, 9), ...range(11, 18)] }]);
      expect(r.courses.get('IT3100|ELITECH')!.name).toBe('Object-oriented programming');
      expect(r.sheets[0]).toMatchObject({ name: type === 'csv' ? 'Sheet1' : 'TKB', used: true, headerRow: 3, guessed: [] });
    });
  }
});

describe('file khó: tiêu đề lệch, 2 sheet (1 sheet rác), cột đổi tên, giờ trống', () => {
  const r = roundTrip([{ name: 'Hướng dẫn', rows: junkSheet() }, { name: 'TKB_2026', rows: messySheet() }]);

  it('bỏ qua sheet rác và báo lại', () => {
    expect(r.sheets.map(s => [s.name, s.used])).toEqual([['Hướng dẫn', false], ['TKB_2026', true]]);
    expect(r.sheetsUsed).toBe(1);
    expect(r.sheetsTotal).toBe(2);
  });

  it('dò dòng tiêu đề lệch và đoán cột theo nội dung', () => {
    const s = r.sheets[1];
    expect(s.headerRow).toBe(6);
    expect([...s.guessed].sort()).toEqual(['id', 'kem', 'name', 'time']);
  });

  it('đúng số lớp, số buổi, bỏ dòng trùng y hệt', () => {
    expect(r.classes.size).toBe(9);
    expect(countSlots(r)).toBe(10);
    expect(r.sheets[1].duplicates).toBe(1);
  });

  it('giờ: có sẵn, tính từ tiết (sáng, chiều, tối)', () => {
    const t = (id: string) => slotsOf(r, id).map(s => [s.day, s.start, s.end]);
    expect(t('180001')).toEqual([[2, hm(6, 45), hm(9, 10)]]);
    expect(t('180002')).toEqual([[3, hm(12, 30), hm(14, 55)]]);
    expect(t('180003')).toEqual([[4, hm(9, 20), hm(11, 45)]]);
    expect(t('180010')).toEqual([[4, hm(17, 45), hm(20, 10)]]);
    expect(t('180011')).toEqual([[5, hm(17, 45), hm(20, 10)]]);
    expect(t('180012')).toEqual([[6, hm(17, 45), hm(19, 15)]]);
    expect(t('180030')).toEqual([[8, hm(6, 45), hm(9, 10)]]);
    expect(t('180031')).toEqual([[3, hm(6, 45), hm(9, 10)], [5, hm(6, 45), hm(9, 10)]]);
  });

  it('tuần: lẻ, có khoảng trắng', () => {
    expect(slotsOf(r, '180020')[0].weeks).toEqual([3, 5, 7]);
    expect(slotsOf(r, '180002')[0].weeks).toEqual([...range(2, 9), ...range(11, 18)]);
    expect(slotsOf(r, '180003')[0].weeks).toEqual(range(2, 9));
  });

  it('NULL coi là không có; cột tên và lớp kèm đoán đúng', () => {
    expect(r.classes.get('180010')!.kem).toBe('');
    expect(r.classes.get('180002')!.kem).toBe('180001');
    expect(r.classes.get('180001')!.name).toBe('Cơ sở dữ liệu');
    const it4000 = r.courses.get('IT4000|CT CHUẨN')!;
    expect(it4000.components.map(c => c.units.map(u => u.key))).toEqual([['180001'], ['180002', '180003']]);
  });
});

describe('tên cột lạ hoàn toàn: đoán mọi cột theo nội dung', () => {
  const r = roundTrip([{ name: 'Sheet1', rows: unnamedSheet() }]);
  it('vẫn đọc đủ lớp và lịch', () => {
    expect(r.sheets[0].used).toBe(true);
    expect(r.classes.size).toBe(16);
    expect(countSlots(r)).toBe(17);
    expect(slotsOf(r, '160021')).toEqual([{ day: 7, start: hm(6, 45), end: hm(10, 5), weeks: [3, 5, 7] }]);
    expect(r.classes.get('160002')!.kem).toBe('160001');
    expect(r.classes.get('170001')!.prog).toBe('ELITECH');
    expect(r.courses.get('IT3100|CT CHUẨN')!.components[1].units).toHaveLength(3);
  });
});

describe('không có bảng lớp', () => {
  it('file chỉ có sheet rác -> 0 lớp, báo sheet bị bỏ qua', () => {
    const r = parseSheets([{ name: 'X', rows: junkSheet() }]);
    expect(r.classes.size).toBe(0);
    expect(r.sheets).toEqual([expect.objectContaining({ name: 'X', used: false })]);
  });
});

it('báo tiến độ khi đọc', () => {
  const seen: number[] = [];
  const rows = standardSheet();
  for (let i = 0; i < 300; i++) rows.push(rows[4 + (i % 10)]);
  parseSheets([{ name: 'TKB', rows }], { onProgress: f => seen.push(f), every: 50 });
  expect(seen.length).toBeGreaterThan(3);
  expect(seen.at(-1)).toBe(1);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
});

describe('file ghi tuần / giờ bằng dấu gạch khác (dấu trừ, gạch dài, "đến")', () => {
  const rows = [
    toRow({ id: '180001', hp: 'ED3220', name: 'Kỹ năng mềm', thu: '3', tg: '0645−0910', tuan: '22 − 25' }),
    toRow({ id: '180002', hp: 'ED3220', name: 'Kỹ năng mềm', thu: '4', tg: '1230—1455', tuan: '22—25, 27 đến 29' }),
    toRow({ id: '180003', hp: 'ED3220', name: 'Kỹ năng mềm', thu: '5', tg: '1230-1455', tuan: '22-25' }),
  ];
  const expected = (r: ReturnType<typeof roundTrip>) => {
    expect(slotsOf(r, '180001')).toEqual([{ day: 3, start: hm(6, 45), end: hm(9, 10), weeks: range(22, 25) }]);
    expect(slotsOf(r, '180002')).toEqual([{ day: 4, start: hm(12, 30), end: hm(14, 55), weeks: [...range(22, 25), ...range(27, 29)] }]);
    expect(r.classes.get('180001')!.slots[0].weeksText).toBe('22 − 25'); // vẫn hiển thị đúng như trong file
  };
  it('có tên cột', () => expected(roundTrip([{ name: 'TKB', rows: [HEADER, ...rows] }])));
  it('không có tên cột (đoán cột theo nội dung)', () =>
    expected(roundTrip([{ name: 'TKB', rows: [HEADER.map((_, i) => 'Cột ' + (i + 1)), ...rows, ...unnamedSheet().slice(1)] }])));
});

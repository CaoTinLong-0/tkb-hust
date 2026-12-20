// Giai đoạn 3: kiểm tra trùng lịch, cảnh báo sát giờ khác khu nhà.
import { describe, expect, it } from 'vitest';
import { makeUnit, type ClassInfo, type Slot } from '../src/data/model';
import { parseWeeks } from '../src/data/parse';
import { area, building, clashes, slotsClash, tightWarnings, unitsClash } from '../src/engine/conflict';

const hm = (s: string) => +s.slice(0, 2) * 60 + +s.slice(2);
const slot = (day: number, t: string, weeks = '', room = 'D9-101'): Slot => {
  const [a, b] = t.split('-');
  return { day, start: hm(a), end: hm(b), weeksText: weeks, weeks: parseWeeks(weeks), room };
};
let n = 0;
const unit = (...slots: Slot[]) => makeUnit([{
  id: String(500000 + ++n), hp: 'X' + n, kem: '', name: '', nameEn: '', kl: '', note: '', type: 'LT', prog: 'P', school: '', status: '',
  needTN: false, dk: 0, max: 0, slots,
} satisfies ClassInfo]);

describe('trùng lịch giữa hai buổi', () => {
  it('cùng thứ, cùng giờ, cùng tuần -> trùng', () => {
    expect(slotsClash(slot(2, '0645-0910', '2-9'), slot(2, '0645-0910', '2-9'))).toBe(true);
  });
  it('cùng giờ nhưng khác tuần (nửa kỳ đầu / nửa kỳ sau) -> không trùng', () => {
    expect(slotsClash(slot(2, '0645-0910', '2-9'), slot(2, '0645-0910', '11-18'))).toBe(false);
    expect(slotsClash(slot(7, '0645-1005', '3,5,7'), slot(7, '0645-1005', '4,6,8'))).toBe(false);
  });
  it('tuần trống coi như mọi tuần', () => {
    expect(slotsClash(slot(2, '0645-0910', ''), slot(2, '0645-0910', '11-18'))).toBe(true);
  });
  it('chạm mép giờ -> không trùng', () => {
    expect(slotsClash(slot(3, '0645-0910'), slot(3, '0910-1145'))).toBe(false);
    expect(slotsClash(slot(3, '0910-1145'), slot(3, '0645-0910'))).toBe(false);
  });
  it('chồng 5 phút -> trùng', () => {
    expect(slotsClash(slot(3, '0645-0915'), slot(3, '0910-1145'))).toBe(true);
    expect(slotsClash(slot(3, '0910-1145'), slot(3, '0645-0915'))).toBe(true);
  });
  it('khác thứ -> không trùng', () => {
    expect(slotsClash(slot(3, '0645-0910'), slot(4, '0645-0910'))).toBe(false);
  });
  it('lồng hoàn toàn bên trong -> trùng', () => {
    expect(slotsClash(slot(5, '0645-1145'), slot(5, '0825-0910'))).toBe(true);
  });
});

describe('clashes(unit, selected)', () => {
  it('trả về môn bị trùng kèm từng cặp buổi cụ thể', () => {
    const u = unit(slot(2, '0645-0910', '2-9'), slot(4, '1230-1455'));
    const a = unit(slot(2, '0825-1005', '5-12'));         // trùng buổi T2 ở tuần 5-9
    const b = unit(slot(4, '1455-1720'));                 // chạm mép, không trùng
    const c = unit(slot(4, '1400-1500'), slot(2, '0700-0800', '11-18')); // trùng T4; T2 khác tuần
    const r = clashes(u, [{ name: 'A', u: a }, { name: 'B', u: b }, { name: 'C', u: c }]);
    expect(r.map(x => x.item.name)).toEqual(['A', 'C']);
    expect(r[0].pairs.map(p => [p.a.day, p.a.start, p.b.start])).toEqual([[2, hm('0645'), hm('0825')]]);
    expect(r[1].pairs.map(p => [p.a.day, p.b.start])).toEqual([[4, hm('1400')]]);
    expect(unitsClash(u, a)).toBe(true);
    expect(unitsClash(u, b)).toBe(false);
  });
  it('bỏ qua chính nó', () => {
    const u = unit(slot(2, '0645-0910'));
    expect(clashes(u, [{ u }])).toEqual([]);
  });
});

describe('cảnh báo sát giờ, khác khu nhà', () => {
  it('đọc tòa nhà và khu từ phòng', () => {
    expect(['D9-101', 'D3-5-301', 'TC-201', 'C7-E.301', 'B1-205', 'GD-B1', '', 'Online'].map(building))
      .toEqual(['D9', 'D3-5', 'TC', 'C7', 'B1', 'GD', '', '']);
    expect(['D9', 'D3-5', 'TC', 'C7', ''].map(area)).toEqual(['D', 'D', 'TC', 'C', '']);
  });
  it('hai buổi liền nhau ở hai khu khác nhau -> cảnh báo', () => {
    const u = unit(slot(2, '0645-0910', '2-9', 'D9-101'));
    const near = unit(slot(2, '0920-1145', '', 'C7-201'));
    const sameArea = unit(slot(2, '0920-1145', '', 'D3-201'));
    const far = unit(slot(2, '1230-1455', '', 'TC-201'));
    const otherWeeks = unit(slot(2, '0920-1145', '20', 'TC-201'));
    const r = tightWarnings(u, [{ k: 'near', u: near }, { k: 'same', u: sameArea }, { k: 'far', u: far }, { k: 'weeks', u: otherWeeks }]);
    expect(r.map(w => w.item.k)).toEqual(['near']);
    expect([r[0].from, r[0].to, r[0].gap]).toEqual(['D9', 'C7', 10]);
  });
  it('không có phòng -> không cảnh báo', () => {
    const u = unit(slot(2, '0645-0910', '', ''));
    expect(tightWarnings(u, [{ u: unit(slot(2, '0910-1145', '', 'TC-1')) }])).toEqual([]);
  });
});

// Giờ bận: nghỉ cả buổi (sáng / chiều) và khung giờ tự đặt.
import { describe, expect, it } from 'vitest';
import { makeUnit, type ClassInfo, type Slot } from '../src/data/model';
import { addBusy, busyText, cleanBusy, cleanHalves, dragRange, grabPart, offRanges, SLIDER, unitHitsOff } from '../src/engine/busy';
import { searchSchedules } from '../src/engine/search';

const hm = (s: string) => +s.slice(0, 2) * 60 + +s.slice(2);
const slot = (day: number, t: string): Slot => {
  const [a, b] = t.split('-');
  return { day, start: hm(a), end: hm(b), weeksText: '', weeks: new Set(), room: '' };
};
let n = 0;
const unit = (...slots: Slot[]) => makeUnit([{
  id: String(800000 + ++n), hp: 'X', kem: '', name: '', nameEn: '', kl: '', note: '', type: 'TN', prog: 'P', school: '', status: '',
  needTN: false, dk: 0, max: 0, slots,
} satisfies ClassInfo]);
const busy = (days: number[], t: string) => ({ days, start: hm(t.slice(0, 4)), end: hm(t.slice(5)) });

describe('lớp có vướng giờ bận không', () => {
  const off = offRanges([], [busy([3, 5], '1500-1730')]);
  it('nằm trong, lấn một phần, hoặc trùm cả khung -> vướng', () => {
    for (const t of ['1505-1730', '1410-1510', '1729-1830', '1230-1800', '1459-1501']) expect(unitHitsOff(unit(slot(3, t)), off), t).toBe(true);
  });
  it('chỉ chạm mép -> không vướng', () => {
    expect(unitHitsOff(unit(slot(3, '1300-1500')), off)).toBe(false);
    expect(unitHitsOff(unit(slot(5, '1730-2000')), off)).toBe(false);
  });
  it('khác thứ -> không vướng; lớp nhiều buổi chỉ cần một buổi vướng', () => {
    expect(unitHitsOff(unit(slot(4, '1505-1730')), off)).toBe(false);
    expect(unitHitsOff(unit(slot(2, '0645-0910'), slot(5, '1505-1730')), off)).toBe(true);
  });
  it('lớp chưa có lịch, hoặc không đặt giờ bận -> không vướng', () => {
    expect(unitHitsOff(unit(), off)).toBe(false);
    expect(unitHitsOff(unit(slot(3, '1505-1730')), [])).toBe(false);
  });
});

describe('nghỉ cả buổi', () => {
  it('ranh giới sáng | 12:00 | chiều | 17:30', () => {
    const hits = (half: string, t: string) => unitHitsOff(unit(slot(2, t)), offRanges(['2' + half]));
    expect(['s', 'c'].map(h => hits(h, '0920-1145'))).toEqual([true, false]);
    expect(['s', 'c'].map(h => hits(h, '1505-1730'))).toEqual([false, true]);
    expect(['s', 'c'].map(h => hits(h, '1745-2010'))).toEqual([false, false]);
  });
  it('lớp học qua trưa (07:30–16:45) vướng cả nghỉ sáng lẫn nghỉ chiều', () => {
    const u = unit(slot(2, '0730-1645'));
    expect(unitHitsOff(u, offRanges(['2s']))).toBe(true);
    expect(unitHitsOff(u, offRanges(['2c']))).toBe(true);
  });
});

describe('gộp và làm sạch', () => {
  it('các khung chồng hoặc nối nhau trong một ngày gộp làm một', () => {
    expect(offRanges(['2s', '2c'], [busy([2], '1700-1900'), busy([4], '0800-0900'), busy([4], '1000-1100')])).toEqual([
      { day: 2, start: 0, end: hm('1900') },
      { day: 4, start: hm('0800'), end: hm('0900') },
      { day: 4, start: hm('1000'), end: hm('1100') },
    ]);
  });
  it('thêm khung cùng giờ thì gộp các thứ, không lặp; không sửa danh sách cũ', () => {
    const a = [busy([5], '1500-1730')];
    expect(addBusy(a, busy([3, 5], '1500-1730'))).toEqual([busy([3, 5], '1500-1730')]);
    expect(addBusy(a, busy([2], '0645-0910'))).toEqual([busy([2], '0645-0910'), busy([5], '1500-1730')]);
    expect(a).toEqual([busy([5], '1500-1730')]);
  });
  it('dữ liệu lưu bị hỏng thì bỏ qua phần hỏng', () => {
    expect(cleanBusy(undefined)).toEqual([]);
    expect(cleanBusy('x')).toEqual([]);
    expect(cleanBusy([null, 3, { days: [3], start: 900, end: 800 }, { days: [], start: 1, end: 2 }, { days: [9, '3', 3, 3], start: 900, end: 1050 }, { days: [2], start: '<b>', end: 99 }, { days: [2], start: 0, end: 2000 }]))
      .toEqual([{ days: [3], start: 900, end: 1050 }]);
  });
  it('buổi nghỉ đã lưu: chỉ giữ sáng / chiều', () => {
    expect(cleanHalves(['2s', '3c', '4t', '9s', 5, null])).toEqual(['2s', '3c']);
    expect(cleanHalves('2s')).toEqual([]);
  });
  it('viết ra chữ', () => {
    expect(busyText(busy([3, 5, 8], '1500-1730'))).toBe('T3, T5, CN · 15:00–17:30');
  });
});

describe('thanh kéo khung giờ', () => {
  const r = { start: hm('1500'), end: hm('1730') };
  const drag = (part: 'start' | 'end' | 'both', from: string, to: string, base = r) => {
    const x = dragRange(base, part, hm(to) - hm(from));
    return [x.start, x.end];
  };
  it('nắm gần đầu nào thì kéo đầu đó, nắm giữa thì dời cả khung, bấm ngoài thì lấy đầu gần hơn', () => {
    expect(['1455', '1510', '1615', '1725', '1740', '0800', '2000'].map(t => grabPart(r, hm(t), 20))).toEqual(['start', 'start', 'both', 'end', 'end', 'start', 'end']);
    // khung hẹp vẫn kéo được từng đầu
    const s = { start: 900, end: 915 };
    expect([grabPart(s, 901, 20), grabPart(s, 914, 20)]).toEqual(['start', 'end']);
  });
  it('bám nấc 15 phút', () => {
    expect(drag('start', '1500', '1337')).toEqual([hm('1330'), hm('1730')]);
    expect(drag('end', '1730', '1824')).toEqual([hm('1500'), hm('1830')]);
  });
  it('hai đầu không vượt nhau, cách nhau ít nhất một nấc', () => {
    expect(drag('start', '1500', '2100')).toEqual([hm('1715'), hm('1730')]);
    expect(drag('end', '1730', '0700')).toEqual([hm('1500'), hm('1515')]);
  });
  it('dời cả khung giữ nguyên độ dài, dừng ở hai mép', () => {
    expect(drag('both', '1600', '0900')).toEqual([hm('0800'), hm('1030')]);
    expect(drag('both', '1600', '0000')).toEqual([SLIDER.min, SLIDER.min + 150]);
    expect(drag('both', '1600', '2359')).toEqual([SLIDER.max - 150, SLIDER.max]);
  });
});

it('tự xếp tránh khung giờ bận, và báo lý do khi bị chặn hết', () => {
  const bad = unit(slot(3, '1410-1510')), good = unit(slot(3, '1300-1500'));
  const off = offRanges([], [busy([3], '1500-1730')]);
  const run = (units: typeof bad[]) => searchSchedules([{ ref: 'A', label: 'A', units }], [], { off });
  expect(run([bad, good]).solutions.map(s => s.pick)).toEqual([{ A: good.key }]);
  expect(run([bad]).blocked[0].reasons).toEqual([{ kind: 'off', n: 1, by: [] }]);
});

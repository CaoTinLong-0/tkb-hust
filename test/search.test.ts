// Giai đoạn 5: tự xếp nhiều phương án, chấm điểm, báo môn bị chặn.
import { describe, expect, it } from 'vitest';
import { makeUnit, type ClassInfo, type Slot, type Unit } from '../src/data/model';
import { parseWeeks } from '../src/data/parse';
import { offRanges } from '../src/engine/busy';
import { unitsClash } from '../src/engine/conflict';
import { scheduleStats, searchSchedules, type SearchGroup } from '../src/engine/search';

const hm = (s: string) => +s.slice(0, 2) * 60 + +s.slice(2);
const slot = (day: number, t: string, weeks = ''): Slot => {
  const [a, b] = t.split('-');
  return { day, start: hm(a), end: hm(b), weeksText: weeks, weeks: parseWeeks(weeks), room: 'D9-101' };
};
let n = 0;
const unit = (slots: Slot[], extra: Partial<ClassInfo> = {}) => makeUnit([{
  id: String(700000 + ++n), hp: 'X', kem: '', name: '', nameEn: '', kl: '', note: '', type: 'LT', prog: 'P', school: '', status: '',
  needTN: false, dk: 0, max: 0, slots, ...extra,
}]);

// bộ sinh số giả ngẫu nhiên có hạt giống để test lặp lại được
function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
}
const STARTS = ['0645', '0825', '0920', '1230', '1415', '1500', '1730'];
function randomGroups(seed: number, groups: number, perGroup: number): SearchGroup[] {
  const r = rng(seed);
  return Array.from({ length: groups }, (_, g) => ({
    ref: 'G' + g, label: 'G' + g,
    units: Array.from({ length: 1 + Math.floor(r() * perGroup) }, () => {
      const k = 1 + Math.floor(r() * 2);
      return unit(Array.from({ length: k }, () => {
        const st = hm(STARTS[Math.floor(r() * STARTS.length)]);
        const len = 50 + Math.floor(r() * 4) * 45;
        const w = r() < 0.2 ? (r() < 0.5 ? '2-9' : '11-18') : '';
        const s = slot(2 + Math.floor(r() * 6), '0000-0000', w);
        return { ...s, start: st, end: st + len };
      }));
    }),
  }));
}
const unitsOf = (groups: SearchGroup[], pick: Record<string, string>) =>
  Object.entries(pick).map(([ref, key]) => groups.find(g => g.ref === ref)!.units.find(u => u.key === key)!);

describe('chấm điểm thời khóa biểu', () => {
  it('đếm ngày, giờ trống (bỏ qua nghỉ giữa giờ), tiết 1, buổi tối', () => {
    const st = scheduleStats([
      unit([slot(2, '0645-0910'), slot(2, '0920-1145')]), // nghỉ 10 phút: không tính trống
      unit([slot(2, '1415-1640')]), // trống 11:45 -> 14:15 = 150 phút
      unit([slot(4, '1800-2000')]),
    ]);
    expect(st).toEqual({ days: 2, gapMin: 150, early: 1, evening: 1, full: 0 });
  });
});

describe('tự xếp nhiều phương án', () => {
  it('bộ dữ liệu ngẫu nhiên: mọi phương án đều không trùng, đủ mọi nhóm, sắp theo điểm', () => {
    let solved = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const groups = randomGroups(seed, 6, 6);
      const r = searchSchedules(groups, [], { keep: 8 });
      expect(r.complete).toBe(true);
      if (!r.solutions.length) { expect(r.blocked.length).toBe(1); continue; }
      solved++;
      const scores = r.solutions.map(s => s.score);
      expect(scores).toEqual([...scores].sort((a, b) => a - b));
      for (const s of r.solutions) {
        expect(Object.keys(s.pick).sort()).toEqual(groups.map(g => g.ref).sort());
        const us = unitsOf(groups, s.pick);
        for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) expect(unitsClash(us[i], us[j])).toBe(false);
      }
      // các phương án khác nhau
      expect(new Set(r.solutions.map(s => JSON.stringify(s.pick))).size).toBe(r.solutions.length);
    }
    expect(solved).toBeGreaterThan(20);
  });

  it('phương án tốt nhất trùng với kết quả duyệt hết (bộ nhỏ)', () => {
    for (let seed = 100; seed < 115; seed++) {
      const groups = randomGroups(seed, 4, 4);
      const r = searchSchedules(groups, [], { keep: 1 });
      // duyệt hết mọi tổ hợp
      let bestScore = Infinity;
      const rec = (i: number, acc: Unit[]) => {
        if (i === groups.length) {
          const st = scheduleStats(acc);
          bestScore = Math.min(bestScore, st.days * 120 + st.gapMin + st.early * 40 + st.evening * 60 + st.full * 300);
          return;
        }
        for (const u of groups[i].units) if (!acc.some(v => unitsClash(u, v))) rec(i + 1, [...acc, u]);
      };
      rec(0, []);
      expect(r.solutions[0]?.score ?? Infinity).toBe(bestScore);
    }
  });

  it('ưu tiên ít ngày lên trường và tránh tiết 1', () => {
    const a = unit([slot(2, '0645-0910')]);
    const b1 = unit([slot(3, '0920-1145')]), b2 = unit([slot(2, '0920-1145')]);
    const c1 = unit([slot(2, '0645-0910', '11-18')]), c2 = unit([slot(2, '1230-1455')]);
    const r = searchSchedules([
      { ref: 'A', label: 'A', units: [a] }, { ref: 'B', label: 'B', units: [b1, b2] }, { ref: 'C', label: 'C', units: [c1, c2] },
    ], []);
    expect(r.solutions[0].pick).toEqual({ A: a.key, B: b2.key, C: c2.key });
    expect(r.solutions[0].stats).toMatchObject({ days: 1, early: 1 });
    // c1 (T2 tiết 1, tuần 11-18) trùng A (mọi tuần) nên không bao giờ được chọn
    expect(r.solutions.length).toBe(2);
    expect(r.solutions.every(x => x.pick.C === c2.key)).toBe(true);
  });

  it('giữ nguyên lớp cố định, tránh buổi nghỉ, bỏ lớp đầy / hủy', () => {
    const fixedU = unit([slot(2, '0645-0910')]);
    const clashF = unit([slot(2, '0700-0800')]);
    const offU = unit([slot(3, '0645-0910')]); // sáng T3 muốn nghỉ
    const full = unit([slot(4, '0645-0910')], { dk: 50, max: 50 });
    const cancelled = unit([slot(5, '0645-0910')], { status: 'Hủy lớp' });
    const good = unit([slot(6, '1230-1455')]);
    const r = searchSchedules([{ ref: 'A', label: 'A', units: [clashF, offU, full, cancelled, good] }], [{ ref: 'F', label: 'F', u: fixedU }],
      { off: offRanges(['3s']), skipFull: true });
    expect(r.solutions.map(s => s.pick)).toEqual([{ A: good.key }]);
    expect(r.solutions[0].stats.days).toBe(2); // tính cả lớp cố định
  });
});

describe('lớp đầy', () => {
  it('không bật bỏ lớp đầy: vẫn xếp được nhưng ưu tiên lớp còn chỗ', () => {
    const full = unit([slot(2, '0645-0910')], { dk: 50, max: 50 });
    const open = unit([slot(5, '1230-1455')], { dk: 10, max: 50 });
    const other = unit([slot(2, '0920-1145')]);
    const r = searchSchedules([{ ref: 'A', label: 'A', units: [full, open] }, { ref: 'B', label: 'B', units: [other] }], []);
    // lớp đầy cho ít ngày hơn nhưng vẫn xếp sau
    expect(r.solutions.map(s => s.pick.A)).toEqual([open.key, full.key]);
    expect(r.solutions[1].stats.full).toBe(1);
  });
});

describe('vô nghiệm: báo đúng môn và lớp chặn', () => {
  it('mọi lớp của môn trùng lớp đã chọn -> chỉ ra lớp đã chọn đó', () => {
    const f = unit([slot(2, '0645-0910')]);
    const r = searchSchedules(
      [{ ref: 'B', label: 'MI1114', units: [unit([slot(2, '0645-0910')]), unit([slot(2, '0825-1005')])] },
        { ref: 'C', label: 'PH1110', units: [unit([slot(5, '0645-0910')])] }],
      [{ ref: 'F', label: 'IT3100', u: f }]);
    expect(r.solutions).toEqual([]);
    expect(r.blocked.map(b => b.label)).toEqual(['MI1114']);
    expect(r.blocked[0].by).toEqual([`IT3100 (${f.key})`]);
    expect(r.blocked[0].reasons).toEqual([{ kind: 'clash', n: 2, by: [`IT3100 (${f.key})`] }]);
  });
  it('lý do: buổi nghỉ, lớp đầy', () => {
    const r = searchSchedules([{ ref: 'B', label: 'MI1114', units: [unit([slot(2, '0645-0910')]), unit([slot(4, '0645-0910')], { dk: 9, max: 9 })] }], [],
      { off: offRanges(['2s']), skipFull: true });
    expect(r.blocked[0].reasons.map(x => [x.kind, x.n])).toEqual([['off', 1], ['full', 1]]);
  });
  it('hai môn chưa chọn chặn nhau -> báo môn bị kẹt và môn chặn', () => {
    const r = searchSchedules([
      { ref: 'A', label: 'SSH1111', units: [unit([slot(3, '0645-0910')])] },
      { ref: 'B', label: 'MI1114', units: [unit([slot(3, '0700-0900')]), unit([slot(3, '0800-1000')])] },
      { ref: 'C', label: 'PH1110', units: [unit([slot(6, '0645-0910')]), unit([slot(7, '0645-0910')]), unit([slot(8, '0645-0910')])] },
    ], []);
    expect(r.solutions).toEqual([]);
    expect(r.complete).toBe(true);
    expect(r.blocked.map(b => [b.label, b.by])).toEqual([['MI1114', ['SSH1111']]]);
  });
  it('quá nhiều tổ hợp: dừng ở giới hạn bước, báo chưa xét hết', () => {
    // 12 môn x 6 lớp, không lớp nào trùng nhau: 6^12 tổ hợp
    const groups = Array.from({ length: 12 }, (_, g) => ({
      ref: 'G' + g, label: 'G' + g,
      units: [2, 3, 4, 5, 6, 7].map(d => unit([{ ...slot(d, '0000-0000'), start: 400 + g * 60, end: 450 + g * 60 }])),
    }));
    const progress: number[] = [];
    const r = searchSchedules(groups, [], { keep: 1e9, limit: 500, every: 100, onProgress: s => progress.push(s) });
    expect(r.complete).toBe(false);
    expect(r.steps).toBeLessThanOrEqual(501);
    expect(progress.length).toBeGreaterThan(0);
  });
});

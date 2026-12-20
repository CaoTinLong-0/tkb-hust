import { readFileSync } from 'node:fs';
// Giai đoạn 0: bản TypeScript phải cho kết quả giống hệt bản mẫu legacy/core.js.
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { standardSheet } from './fixtures/data';
import { toBytes } from './fixtures/build';
import { readWorkbook } from '../src/data/workbook';
import { parseSheets, parseTime, parseWeeks, parseDay, timeFromPeriods } from '../src/data/parse';
import { btFor, buildCourses, makeUnit, type Course } from '../src/data/model';
import { autoSchedule } from '../src/engine/auto';
import { unitsClash } from '../src/engine/conflict';

// bản mẫu là script thường (UMD): chạy nó với một đối tượng `module` riêng để lấy API
const legacy = (() => {
  const mod: { exports: any } = { exports: {} };
  new Function('module', readFileSync(new URL('../legacy/core.js', import.meta.url), 'utf8'))(mod);
  return mod.exports;
})();

const sheets = () => readWorkbook(toBytes(XLSX, [{ name: 'TKB', rows: standardSheet() }])).map(s => s.rows);
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Set ? [...x] : x instanceof Map ? [...x.entries()] : x)));
// Bản mẫu ghép lớp BT vào lớp LT thành một phương án; bản mới cho chọn bài tập riêng.
// Để so sánh, ghép lại theo cách cũ: mỗi LT x mỗi BT kèm nó (LT không có BT thì đứng một mình).
function asLegacy(courses: Map<string, Course>): Map<string, Course> {
  const out = new Map<string, Course>();
  for (const [k, co] of courses) {
    const bt = co.components.find(c => c.id === 'bt');
    if (!bt) { out.set(k, co); continue; }
    const comps = co.components.filter(c => c.id !== 'bt').map(c => c.id !== 'main' ? c : {
      ...c, label: 'Lớp học',
      units: c.units.flatMap(lt => { const kids = btFor(bt, lt.key); return kids.length ? kids.map(b => makeUnit([...lt.classes, ...b.classes])) : [lt]; }),
    });
    out.set(k, { ...co, components: comps });
  }
  return out;
}
// chỉ so các trường bản mẫu cũng có (Giai đoạn 2 thêm nhãn khóa / học lại vào phương án)
const shape = (courses: Map<string, Course>) => plain([...asLegacy(courses).values()].map(co => ({
  ...co,
  classes: co.classes.map(c => c.id),
  components: co.components.map(c => ({ ...c, units: c.units.map(u => ({ key: u.key, classes: u.classes.map(x => x.id), slots: u.slots, full: u.full, cancelled: u.cancelled })) })),
})));

describe('giữ nguyên hành vi bản mẫu', () => {
  it('đọc lớp giống legacy', () => {
    const a = legacy.parseSheets(sheets());
    const b = parseSheets(sheets());
    expect(b.sheetsUsed).toBe(a.sheetsUsed);
    expect(plain(b.classes)).toEqual(plain(a.classes));
  });

  it('gom học phần, phương án giống legacy', () => {
    const a = legacy.parseSheets(sheets());
    const b = buildCourses(parseSheets(sheets()).classes);
    expect(shape(b)).toEqual(shape(a.courses));
  });

  it('các hàm đọc giá trị giống legacy', () => {
    for (const t of ['0645-0910', '6:45 - 9:10', '1230–1455', 'abc', '', '0910-0645']) expect(parseTime(t)).toEqual(legacy.parseTime(t));
    for (const w of ['2-9,11-18', '3,5,7', '', 'NULL', '1-60']) expect([...parseWeeks(w)]).toEqual([...legacy.parseWeeks(w)]);
    for (const d of ['2', '7', '8', 'CN', 'Chủ nhật', 'Thứ 3', '1', '', 'x']) expect(parseDay(d)).toEqual(legacy.parseDay(d));
    for (const p of [['Sáng', 1, 3], ['Chiều', 1, 3], ['Chiều', 7, 9], ['', 13, 15], ['Sáng', '', 2]])
      expect(timeFromPeriods(p[0], p[1], p[2])).toEqual(legacy.timeFromPeriods(p[0], p[1], p[2]));
  });

  it('tự xếp: kết quả không trùng, giống legacy khi không xáo trộn', () => {
    const cos = buildCourses(parseSheets(sheets()).classes);
    const groups = [...asLegacy(cos).values()].flatMap(co => co.components.map(c => ({ ref: co.key + '#' + c.id, units: c.units })));
    const r = autoSchedule(groups, [], { random: false });
    const lcos = legacy.parseSheets(sheets()).courses;
    const lgroups = [...lcos.values()].flatMap((co: any) => co.components.map((c: any) => ({ ref: co.key + '#' + c.id, units: c.units })));
    const l = legacy.autoSchedule(lgroups, [], { random: false });
    expect(r.ok).toBe(l.ok);
    if (r.ok) {
      expect([...r.pick].map(([k, u]) => [k, u.key])).toEqual([...l.pick].map(([k, u]: any) => [k, u.key]));
      const us = [...r.pick.values()];
      for (const u of us) for (const v of us) if (u !== v) expect(unitsClash(u, v)).toBe(false);
    }
  });
});

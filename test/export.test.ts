// Giai đoạn 6: link chia sẻ, xuất .ics, nhiều phương án.
import { describe, expect, it } from 'vitest';
import { buildIcs, fold, icsText, sessionDate, type IcsSession } from '../src/export/ics';
import { addPlan, duplicatePlan, removePlan, renamePlan, switchPlan, syncPlan, type PlanState } from '../src/export/plans';
import { blockLines, wrapText } from '../src/export/png';
import { parseShareHash, restoreFromIds, shareHash } from '../src/export/share';
import { standardSheet } from './fixtures/data';
import { roundTrip } from './helpers';

describe('link chia sẻ', () => {
  it('mã hóa / giải mã', () => {
    expect(shareHash(['160001', '160002', '160010', '160001'])).toBe('#c=160001.160002.160010');
    expect(parseShareHash('#c=160001.160002.160010')).toEqual(['160001', '160002', '160010']);
    expect(parseShareHash('c=160001,160010')).toEqual(['160001', '160010']);
    expect(parseShareHash('#c=160001.<script>.160010')).toEqual(['160001', '160010']);
    expect(parseShareHash('#x=1')).toBeNull();
    expect(parseShareHash('')).toBeNull();
  });
  it('dựng lại đúng phương án (LT + BT, thí nghiệm), báo mã không có', () => {
    const r = roundTrip([{ name: 'TKB', rows: standardSheet() }]);
    const res = restoreFromIds(['160001', '160003', '160010', '160021', '999999'], r.courses.values());
    expect(res.courses.sort()).toEqual(['MI1114|CT CHUẨN', 'IT3100|CT CHUẨN', 'PH1110|CT CHUẨN'].sort());
    expect(res.sel['IT3100|CT CHUẨN']).toEqual({ main: '160001', bt: '160003' });
    expect(res.sel['MI1114|CT CHUẨN']).toEqual({ main: '160010' });
    expect(res.sel['PH1110|CT CHUẨN']).toEqual({ tn: '160021' });
    expect(res.missing).toEqual(['999999']);
  });
});

describe('xuất .ics', () => {
  const s: IcsSession = { uid: '160001', title: 'IT3100 Lập trình hướng đối tượng, LT', description: 'Lớp 160001; LT', location: 'D9-101', day: 2, start: 405, end: 550, weeks: [2, 3] };
  it('tính ngày giờ thật (giờ VN -> UTC)', () => {
    // tuần 1 bắt đầu thứ Hai 2027-02-15; tuần 2 thứ Hai = 22/2, 6:45 VN = 23:45 UTC hôm trước
    expect(sessionDate('2027-02-15', 2, 2, 405).toISOString()).toBe('2027-02-21T23:45:00.000Z');
    expect(sessionDate('2027-02-15', 1, 8, 750).toISOString()).toBe('2027-02-21T05:30:00.000Z'); // CN tuần 1, 12:30
  });
  it('mỗi tuần một sự kiện, CRLF, escape, gấp dòng <= 75 byte', () => {
    const ics = buildIcs([s], '2027-02-15', new Date(Date.UTC(2027, 0, 1)));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('DTSTART:20270221T234500Z');
    expect(ics).toContain('DTEND:20270222T021000Z');
    expect(ics).toContain('DTSTART:20270228T234500Z');
    expect(ics).toContain('SUMMARY:IT3100 Lập trình hướng đối tượng\\, LT');
    expect(ics).toContain('DESCRIPTION:Lớp 160001\; LT\\nTuần 2');
    expect(ics.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/);
    // UID khác nhau cho từng buổi
    const uids = [...ics.matchAll(/^UID:(.*)$/gm)].map(m => m[1]);
    expect(new Set(uids).size).toBe(2);
  });
  it('escape và gấp dòng', () => {
    expect(icsText('a,b;c\\d\ne')).toBe('a\\,b\;c\\\\d\\ne');
    const long = 'SUMMARY:' + 'Đ'.repeat(60);
    const f = fold(long);
    expect(f.split('\r\n ').join('')).toBe(long);
    expect(f.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});

describe('nhiều phương án', () => {
  const st = (): PlanState => ({ courses: ['X|P'], sel: { 'X|P': { main: '1' } }, locks: {}, plans: [], plan: 0 });
  it('tạo, chuyển, nhân bản, đổi tên, xóa', () => {
    const s = st();
    syncPlan(s);
    expect(s.plans.map(p => p.name)).toEqual(['A']);
    addPlan(s);
    expect([s.plan, s.courses]).toEqual([1, []]);
    s.courses.push('Y|P');
    switchPlan(s, 0);
    expect(s.courses).toEqual(['X|P']);
    expect(s.plans[1].courses).toEqual(['Y|P']); // đã lưu khi chuyển
    duplicatePlan(s);
    expect(s.plans.map(p => p.name)).toEqual(['A', 'B', 'A (bản sao)']);
    expect([s.plan, s.sel]).toEqual([2, { 'X|P': { main: '1' } }]);
    s.sel['X|P'].main = '2';
    switchPlan(s, 0);
    expect(s.sel['X|P'].main).toBe('1'); // bản sao độc lập
    renamePlan(s, 0, '  Ít ngày  ');
    renamePlan(s, 1, '   ');
    expect(s.plans.map(p => p.name)).toEqual(['Ít ngày', 'B', 'A (bản sao)']);
    removePlan(s, 0);
    expect([s.plan, s.plans.map(p => p.name), s.courses]).toEqual([0, ['B', 'A (bản sao)'], ['Y|P']]);
    removePlan(s, 1);
    removePlan(s, 0); // không xóa phương án cuối cùng
    expect(s.plans.map(p => p.name)).toEqual(['B']);
  });
});

describe('chữ trong khối của ảnh PNG', () => {
  const len = (t: string) => t.length; // giả lập: mỗi ký tự rộng 1
  it('xuống dòng theo từ, quá số dòng thì cắt bằng …', () => {
    expect(wrapText('Giải tích I', 20, 2, len)).toEqual(['Giải tích I']);
    expect(wrapText('Lập trình hướng đối tượng', 15, 2, len)).toEqual(['Lập trình hướng', 'đối tượng']);
    expect(wrapText('Lập trình hướng đối tượng', 10, 2, len)).toEqual(['Lập trình', 'hướng đối…']);
    expect(wrapText('Lập trình hướng đối tượng', 15, 1, len)).toEqual(['Lập trình hướn…']);
    expect(wrapText('', 10, 2, len)).toEqual([]);
    expect(wrapText('Giải tích', 10, 0, len)).toEqual([]);
  });
  it('một từ dài hơn khối thì cắt, không tràn', () => {
    for (const l of wrapText('Electromagnetism cơ bản', 6, 3, len)) expect(l.length).toBeLessThanOrEqual(6);
  });
  it('luôn có tên môn; chật thì tên nhường chỗ cho giờ, lớp, phòng', () => {
    const info = ['IT3100', '06:45–08:20', '160001 · LT', 'D9-101']; // 4 dòng = 56px, mỗi dòng tên 17px
    const name = 'Lập trình hướng đối tượng';
    expect(blockLines(name, info, 10, 107, len)).toEqual({ name: ['Lập trình', 'hướng đối', 'tượng'], info });
    expect(blockLines(name, info, 15, 73, len)).toEqual({ name: ['Lập trình hướn…'], info });
    expect(blockLines(name, info, 15, 46, len)).toEqual({ name: ['Lập trình hướn…'], info: ['IT3100', '06:45–08:20'] });
    expect(blockLines('', info, 15, 28, len)).toEqual({ name: [], info: info.slice(0, 2) });
  });
});

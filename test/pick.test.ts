// Giai đoạn 4: tìm học phần, sắp xếp và lọc phương án.
import { describe, expect, it } from 'vitest';
import { searchCourses, sortUnits, unitInDays, vacancy } from '../src/engine/pick';
import { standardSheet } from './fixtures/data';
import { roundTrip } from './helpers';

const r = roundTrip([{ name: 'TKB', rows: standardSheet() }]);
const cos = [...r.courses.values()];
const keys = (q: string, prog = '') => searchCourses(cos, q, prog).map(s => s.key);

describe('gợi ý học phần', () => {
  it('theo mã: đúng mã, đầu mã, không phân biệt hoa thường', () => {
    expect(keys('IT3100')).toEqual(['IT3100|CT CHUẨN', 'IT3100|ELITECH']);
    expect(keys('it31')).toEqual(['IT3100|CT CHUẨN', 'IT3100|ELITECH']);
    expect(keys('IT3100', 'ELITECH')).toEqual(['IT3100|ELITECH']);
    expect(keys('SSH')).toEqual(['SSH1111|CT CHUẨN']);
  });
  it('theo tên, gõ không dấu, nhiều từ', () => {
    expect(keys('giai tich')).toEqual(['MI1114|CT CHUẨN']);
    expect(keys('Vật lý')).toEqual(['PH1110|CT CHUẨN']);
    expect(keys('lap trinh doi tuong')).toEqual(['IT3100|CT CHUẨN']);
    expect(keys('triet')).toEqual(['SSH1111|CT CHUẨN']);
  });
  it('quá ngắn hoặc không khớp -> rỗng', () => {
    expect(keys('I')).toEqual([]);
    expect(keys('khong co mon nay')).toEqual([]);
  });
});

describe('sắp xếp, lọc phương án', () => {
  const ssh = r.courses.get('SSH1111|CT CHUẨN')!.components[0].units; // 160040 CN sáng, 160041 CN chiều, 160050 T3, 160051 T5 đầy
  const it3100 = r.courses.get('IT3100|CT CHUẨN')!.components[0].units;
  it('theo thứ / giờ', () => {
    expect(sortUnits(ssh, 'time').map(u => u.key)).toEqual(['160050', '160051', '160040', '160041']);
  });
  it('theo số chỗ trống, lớp đầy xuống cuối', () => {
    expect(ssh.map(vacancy)).toEqual([50, 50, 50, 0]);
    expect(sortUnits(ssh, 'vacancy').map(u => u.key)).toEqual(['160040', '160041', '160050', '160051']);
    // phương án LT+BT: lớp ít chỗ nhất quyết định (160004 đầy 40/40)
    expect(it3100.map(vacancy)).toEqual([30, 30, 0]);
  });
  it('lọc theo thứ', () => {
    expect(ssh.filter(u => unitInDays(u, [3, 5])).map(u => u.key)).toEqual(['160050', '160051']);
    expect(ssh.filter(u => unitInDays(u, [])).length).toBe(4);
    // phương án nhiều buổi: mọi buổi phải nằm trong các thứ đã chọn
    expect(it3100.filter(u => unitInDays(u, [2, 4])).map(u => u.key)).toEqual(['160001+160002']);
  });
});

import { describe, expect, it } from 'vitest';
import { extractCodes } from '../src/data/codes';

const known = new Set(['IT3100', 'MI1114', 'SSH1111', 'PH1110', 'IT4409Q', 'EM1010', 'IT3930', 'ED3220']);

describe('tách mã học phần từ chữ nhận dạng', () => {
  it('đọc đúng các mã viết rõ, giữ thứ tự, bỏ trùng', () => {
    const t = 'STT Mã HP Tên học phần TC\n1 IT3100 Lập trình hướng đối tượng 2\n2 MI1114 Giải tích I 4\n3 IT3100 (học lại)';
    expect(extractCodes(t, known)).toEqual({ found: ['IT3100', 'MI1114'], unknown: [] });
  });

  it('sửa lỗi nhận dạng O/0, I/1, S/5, B/8 khi mã có trong file', () => {
    expect(extractCodes('lT31OO  MII114  55H1111  PHIII0', known).found).toEqual(['IT3100', 'MI1114', 'SSH1111', 'PH1110']);
  });

  it('gộp mã bị tách đôi "IT 3100" và nhận chữ cái cuối', () => {
    expect(extractCodes('IT 3100, ED 3220; IT4409Q', known).found).toEqual(['IT3100', 'ED3220', 'IT4409Q']);
  });

  it('mã đúng dạng nhưng không có trong file -> danh sách riêng', () => {
    expect(extractCodes('IT3100 XY9999 MI1114', known)).toEqual({ found: ['IT3100', 'MI1114'], unknown: ['XY9999'] });
  });

  it('bỏ qua chữ thường, số điện thoại, năm học, mã lớp 6 chữ số', () => {
    const t = 'Học kỳ 20262 lớp 160001 điện thoại 0243869 ngày 01/12/2026 K70 tổng 24 TC';
    expect(extractCodes(t, known)).toEqual({ found: [], unknown: [] });
  });

  it('chưa mở file: chỉ nhận mã nguyên văn, 4 chữ số', () => {
    expect(extractCodes('IT3100 lT31OO MI1114 TKB20262', undefined)).toEqual({ found: ['IT3100', 'MI1114'], unknown: [] });
  });
});

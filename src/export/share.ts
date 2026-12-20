// Link chia sẻ: danh sách mã lớp trong hash URL, vd "#c=160001.160002.160010".
import type { ComponentId, Course } from '../data/model';

export const SHARE_KEY = 'c';

export function shareHash(ids: string[]): string {
  return `#${SHARE_KEY}=` + [...new Set(ids)].join('.');
}

/** Đọc mã lớp từ hash; null nếu hash không phải link chia sẻ */
export function parseShareHash(hash: string): string[] | null {
  let h = hash || '';
  try { h = decodeURIComponent(h); } catch { /* giữ nguyên */ }
  const m = /^#?(?:.*&)?c=([^&]*)/.exec(h);
  if (!m) return null;
  // bỏ mọi thứ không phải mã lớp
  return [...new Set(m[1].split(/[^0-9A-Za-z]+/).filter(x => /^[0-9A-Za-z]{3,12}$/.test(x) && /\d/.test(x)))];
}

export interface Restored {
  courses: string[];
  sel: Record<string, Partial<Record<ComponentId, string>>>;
  missing: string[]; // mã lớp không có trong file
}

/**
 * Dựng lại lựa chọn từ danh sách mã lớp: mỗi thành phần của môn lấy phương án có
 * mọi lớp nằm trong danh sách (ưu tiên phương án nhiều lớp nhất, vd LT + BT).
 */
export function restoreFromIds(ids: string[], courses: Iterable<Course>): Restored {
  const want = new Set(ids);
  const used = new Set<string>();
  const out: Restored = { courses: [], sel: {}, missing: [] };
  for (const co of courses) {
    if (!co.classes.some(c => want.has(c.id))) continue;
    for (const comp of co.components) {
      const best = comp.units
        .filter(u => u.classes.every(c => want.has(c.id)))
        .sort((a, b) => b.classes.length - a.classes.length)[0];
      if (!best) continue;
      if (!out.courses.includes(co.key)) out.courses.push(co.key);
      (out.sel[co.key] ||= {})[comp.id] = best.key;
      best.classes.forEach(c => used.add(c.id));
    }
  }
  out.missing = ids.filter(id => !used.has(id));
  return out;
}

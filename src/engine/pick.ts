// Hỗ trợ chọn lớp: tìm học phần, sắp xếp và lọc phương án. Không phụ thuộc DOM.
import { norm, type Course, type Unit } from '../data/model';

export interface Suggestion { hp: string; name: string; prog: string; key: string; score: number }

/**
 * Gợi ý học phần theo mã (khớp đầu mã) hoặc theo tên (không dấu, khớp mọi từ).
 * Mỗi mã HP chỉ hiện một lần cho mỗi chương trình; xếp: đúng mã > đầu mã > tên bắt đầu bằng > tên chứa.
 */
export function searchCourses(courses: Iterable<Course>, query: string, prog = '', limit = 12): Suggestion[] {
  const q = query.trim();
  if (q.length < 2) return [];
  const qCode = q.toUpperCase().replace(/\s+/g, '');
  const words = norm(q.replace(/\s+/g, ' ')) ? q.split(/\s+/).map(norm).filter(Boolean) : [];
  const out: Suggestion[] = [];
  for (const co of courses) {
    if (prog && co.prog !== prog) continue;
    let score = 0;
    if (co.hp === qCode) score = 100;
    else if (co.hp.startsWith(qCode)) score = 80 - (co.hp.length - qCode.length);
    else if (words.length) {
      const name = norm(co.name);
      const nameWords = co.name.split(/\s+/).map(norm);
      if (words.every(w => name.includes(w))) score = nameWords.some(w => w.startsWith(words[0])) ? (name.startsWith(words[0]) ? 60 : 50) : 40;
    }
    if (score) out.push({ hp: co.hp, name: co.name, prog: co.prog, key: co.key, score });
  }
  return out.sort((a, b) => b.score - a.score || a.hp.localeCompare(b.hp) || a.prog.localeCompare(b.prog)).slice(0, limit);
}

/** Số chỗ còn trống của phương án (lớp ít chỗ nhất quyết định); NaN nếu không rõ */
export function vacancy(u: Unit): number {
  const v = u.classes.filter(c => c.max > 0).map(c => c.max - (isNaN(c.dk) ? 0 : c.dk));
  return v.length ? Math.min(...v) : NaN;
}

export type SortBy = 'id' | 'time' | 'vacancy';

const firstSlot = (u: Unit) => u.slots.reduce((m, s) => Math.min(m, s.day * 10000 + s.start), Infinity);

/** Sắp xếp phương án: theo mã lớp, theo thứ/giờ buổi đầu tiên, hoặc theo số chỗ trống (nhiều trước) */
export function sortUnits(units: Unit[], by: SortBy): Unit[] {
  const a = units.slice();
  if (by === 'time') a.sort((x, y) => firstSlot(x) - firstSlot(y) || x.key.localeCompare(y.key));
  else if (by === 'vacancy') {
    const v = (u: Unit) => { const n = vacancy(u); return isNaN(n) ? -Infinity : n; };
    a.sort((x, y) => v(y) - v(x) || x.key.localeCompare(y.key));
  } else a.sort((x, y) => x.key.localeCompare(y.key));
  return a;
}

/** Mọi buổi của phương án đều rơi vào các thứ được chọn (rỗng = không lọc) */
export const unitInDays = (u: Unit, days: number[]): boolean => !days.length || u.slots.every(s => days.includes(s.day));

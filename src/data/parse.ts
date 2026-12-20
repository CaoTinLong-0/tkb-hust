// Đọc bảng lớp từ các sheet (mỗi sheet là mảng dòng, mỗi dòng là mảng ô).
// Không phụ thuộc DOM hay SheetJS để test được bằng Node.
import { norm, type ClassInfo, type Slot } from './model';

export type ColKey =
  | 'term' | 'school' | 'id' | 'kem' | 'hp' | 'name' | 'nameEn' | 'kl' | 'note' | 'session' | 'day' | 'time'
  | 'bd' | 'kt' | 'kip' | 'weeks' | 'room' | 'tn' | 'dk' | 'max' | 'status' | 'type' | 'prog';

// Các tên cột có thể gặp trong file của trường (qua nhiều kỳ tên cột đổi đôi chút)
export const ALIAS: Record<ColKey, string[]> = {
  term: ['Kỳ', 'Kì'],
  school: ['Trường_Viện_Khoa', 'Khoa_Viện', 'Trường', 'Viện'],
  id: ['Mã_lớp', 'Mã lớp', 'Class', 'Class id', 'Class code'],
  kem: ['Mã_lớp_kèm', 'Lớp kèm', 'Mã lớp kèm', 'Attach class', 'Tutoring class'],
  hp: ['Mã_HP', 'Mã học phần'],
  name: ['Tên_HP', 'Tên học phần', 'Name', 'Subject name'],
  nameEn: ['Tên_HP_Tiếng_Anh', 'Tên học phần tiếng anh'],
  kl: ['Khối_lượng', 'KLượng'],
  note: ['Ghi_chú', 'GChú', 'Note', 'Class note'],
  session: ['Buổi_số', 'Buổi thứ'],
  day: ['Thứ'],
  time: ['Thời_gian', 'Thời gian học', 'Thời gian', 'Time', 'Tg học'],
  bd: ['BĐ', 'Bắt đầu', 'Start'],
  kt: ['KT', 'Kết thúc', 'End'],
  kip: ['Kíp', 'Ca'],
  weeks: ['Tuần', 'Tuần học', 'Các tuần', 'Week', 'Weeks'],
  room: ['Phòng', 'Địa điểm'],
  tn: ['Cần_TN', 'Cần thí nghiệm', 'Need lab'],
  dk: ['SLĐK', 'Số lượng đăng ký', 'SL đăng ký'],
  max: ['SL_Max', 'Số lượng max', 'MaxEnrollment'],
  status: ['Trạng_thái', 'TThái', 'Tình trạng'],
  type: ['Loại_lớp', 'Kiểu lớp', 'Loại lớp', 'Class type', 'Type'],
  prog: ['Mã_QL', 'Mã quản lý', 'TenQL', 'Chương trình đào tạo', 'CTĐT', 'Hệ'],
};
const ALIAS_N = Object.entries(ALIAS).map(([k, v]) => [k as ColKey, v.map(norm)] as const);

export type Row = unknown[];
export type ColMap = Partial<Record<ColKey, number>>;

/** Tìm dòng tiêu đề trong 30 dòng đầu của một sheet */
export function findHeader(rows: Row[]): { row: number; col: ColMap } | null {
  for (let i = 0; i < Math.min(30, rows.length); i++) {
    const cells = (rows[i] || []).map(norm);
    const col: ColMap = {};
    for (const [key, names] of ALIAS_N) {
      const idx = cells.findIndex(c => c && names.includes(c));
      if (idx >= 0 && !(key in col)) col[key] = idx;
    }
    if ('id' in col && 'hp' in col && ('day' in col || 'time' in col)) return { row: i, col };
  }
  return null;
}

// Giờ bắt đầu / kết thúc các tiết (phút từ 0h)
export const S_START: Record<number, number> = { 1: 405, 2: 450, 3: 505, 4: 560, 5: 615, 6: 660, 7: 750, 8: 795, 9: 850, 10: 905, 11: 960, 12: 1005, 13: 1065 };
export const S_END: Record<number, number> = { 1: 450, 2: 495, 3: 550, 4: 605, 5: 660, 6: 705, 7: 795, 8: 840, 9: 895, 10: 950, 11: 1005, 12: 1050, 15: 1210 };

/** "0645-0910" -> [405, 550] */
export function parseTime(t: unknown): [number, number] | null {
  const m = String(t ?? '').match(/(\d{1,2})[:hH.]?(\d{2})\s*[-–]\s*(\d{1,2})[:hH.]?(\d{2})/);
  if (!m) return null;
  const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
  return b > a ? [a, b] : null;
}

/** Dự phòng khi cột Thời_gian trống: tính từ kíp + tiết bắt đầu/kết thúc */
export function timeFromPeriods(kip: unknown, bd: unknown, kt: unknown): [number, number] | null {
  let a = parseInt(String(bd), 10), b = parseInt(String(kt), 10);
  if (!a || !b) return null;
  const k = norm(kip);
  if (k.includes('chieu') && a <= 6) { a += 6; b += 6; }
  const s = S_START[a], e = S_END[b];
  return s && e && e > s ? [s, e] : null;
}

/** "2-9,11-18" -> {2..9, 11..18} */
export function parseWeeks(w: unknown): Set<number> {
  const out = new Set<number>();
  for (const part of String(w ?? '').split(/[,;\s]+/)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = a; i <= b && i - a < 60; i++) out.add(i);
  }
  return out;
}

/** "2".."7", "8"/"CN" -> 2..8 */
export function parseDay(d: unknown): number | null {
  const n = norm(d);
  if (!n) return null;
  if (n === 'cn' || n.includes('chunhat')) return 8;
  const m = n.match(/(\d)/);
  const v = m ? +m[1] : null;
  return v !== null && v >= 2 && v <= 8 ? v : null;
}

const empty = (v: unknown) => { const s = String(v ?? '').trim(); return !s || s.toUpperCase() === 'NULL'; };
const clean = (v: unknown) => (empty(v) ? '' : String(v).trim());

export interface ParseResult {
  classes: Map<string, ClassInfo>;
  sheetsUsed: number;
  sheetsTotal: number;
}

/** Chuyển mảng các sheet (mỗi sheet là mảng dòng) thành danh sách lớp */
export function parseSheets(sheets: Row[][]): ParseResult {
  const classes = new Map<string, ClassInfo>();
  let used = 0;
  for (const rows of sheets) {
    const h = findHeader(rows);
    if (!h) continue;
    used++;
    const { col } = h;
    const get = (r: Row, k: ColKey) => { const i = col[k]; return i !== undefined ? clean(r[i]) : ''; };
    for (let i = h.row + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const id = get(r, 'id'), hp = get(r, 'hp').toUpperCase();
      if (!id || !hp || !/^\d{4,8}$/.test(id)) continue;
      let c = classes.get(id);
      if (!c) {
        c = {
          id, hp,
          kem: get(r, 'kem'),
          name: get(r, 'name'),
          nameEn: get(r, 'nameEn'),
          kl: get(r, 'kl'),
          note: get(r, 'note'),
          type: get(r, 'type'),
          prog: get(r, 'prog') || 'Không rõ',
          school: get(r, 'school'),
          status: get(r, 'status'),
          needTN: ['tn', 'cantn', 'yes', 'co', 'canthinghiem'].includes(norm(get(r, 'tn'))),
          dk: parseInt(get(r, 'dk'), 10),
          max: parseInt(get(r, 'max'), 10),
          slots: [],
        };
        classes.set(id, c);
      }
      const day = parseDay(get(r, 'day'));
      const time = parseTime(get(r, 'time')) || timeFromPeriods(get(r, 'kip'), get(r, 'bd'), get(r, 'kt'));
      if (day && time) {
        const weeksText = get(r, 'weeks');
        const slot: Slot = { day, start: time[0], end: time[1], weeksText, weeks: parseWeeks(weeksText), room: get(r, 'room') };
        // tránh trùng dòng y hệt
        if (!c.slots.some(s => s.day === slot.day && s.start === slot.start && s.weeksText === slot.weeksText && s.room === slot.room)) c.slots.push(slot);
      }
    }
  }
  return { classes, sheetsUsed: used, sheetsTotal: sheets.length };
}

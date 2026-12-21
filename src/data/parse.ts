// Đọc bảng lớp từ các sheet (mỗi sheet là mảng dòng, mỗi dòng là mảng ô).
// Không phụ thuộc DOM hay SheetJS để test được bằng Node.
import { norm, type ClassInfo, type Slot } from './model';

export type ColKey =
  | 'term' | 'school' | 'id' | 'kem' | 'hp' | 'name' | 'nameEn' | 'kl' | 'note' | 'session' | 'day' | 'time'
  | 'bd' | 'kt' | 'kip' | 'weeks' | 'room' | 'tn' | 'dk' | 'max' | 'status' | 'type' | 'prog';

// Các tên cột có thể gặp trong file của trường (qua nhiều kỳ tên cột đổi đôi chút)
export const ALIAS: Record<ColKey, string[]> = {
  term: ['Kỳ', 'Kì'],
  school: ['Trường_Viện_Khoa', 'Khoa_Viện', 'Trường', 'Viện', 'Khoa'],
  id: ['Mã_lớp', 'Mã lớp', 'Class', 'Class id', 'Class code'],
  kem: ['Mã_lớp_kèm', 'Lớp kèm', 'Mã lớp kèm', 'Attach class', 'Tutoring class'],
  hp: ['Mã_HP', 'Mã học phần'],
  name: ['Tên_HP', 'Tên học phần', 'Name', 'Subject name'],
  nameEn: ['Tên_HP_Tiếng_Anh', 'Tên học phần tiếng anh'],
  kl: ['Khối_lượng', 'KLượng'],
  note: ['Ghi_chú', 'GChú', 'Note', 'Class note'],
  session: ['Buổi_số', 'Buổi thứ'],
  day: ['Thứ'],
  time: ['Thời_gian', 'Thời gian học', 'Thời gian', 'Time', 'Tg học', 'Giờ học'],
  bd: ['BĐ', 'Bắt đầu', 'Start', 'Tiết BĐ', 'Tiết bắt đầu'],
  kt: ['KT', 'Kết thúc', 'End', 'Tiết KT', 'Tiết kết thúc'],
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

const empty = (v: unknown) => { const s = String(v ?? '').trim(); return !s || s.toUpperCase() === 'NULL'; };
const clean = (v: unknown) => (empty(v) ? '' : String(v).trim());

/** Khớp tên cột theo bảng tên thay thế (sau khi bỏ dấu, viết thường, bỏ ký tự đặc biệt) */
function matchNames(row: Row): ColMap {
  const cells = (row || []).map(norm);
  const col: ColMap = {};
  const taken = new Set<number>();
  for (const [key, names] of ALIAS_N) {
    const idx = cells.findIndex((c, i) => c && !taken.has(i) && names.includes(c));
    if (idx >= 0) { col[key] = idx; taken.add(idx); }
  }
  return col;
}

// ---- đoán cột theo nội dung ----
const RE_HP = /^[A-Z]{2,4}\d{3,5}[A-Z]?$/;
const RE_ID = /^\d{6}$/;
/** "đến" giữa hai số: mọi kiểu gạch ngang (gạch thường, ngắn, dài, dấu trừ, gạch không ngắt dòng, toàn khổ),
 *  dấu ~, mũi tên, "..", chữ "đến" / "tới". File của trường không phải lúc nào cũng dùng đúng dấu "-". */
const DASH = String.raw`(?:[-\u2010-\u2015\u2212\uFE58\uFE63\uFF0D~\u2192]|->|\.\.|đến|tới)`;
const RE_TIME = new RegExp(String.raw`^\d{1,2}[:hH.]?\d{2}\s*${DASH}\s*\d{1,2}[:hH.]?\d{2}$`, 'i');
const RE_WEEKS = new RegExp(String.raw`^\d{1,2}(\s*${DASH}\s*\d{1,2})?(\s*[,;]\s*\d{1,2}(\s*${DASH}\s*\d{1,2})?)*$`, 'i');
const RE_WEEKS_SEP = new RegExp(String.raw`${DASH}|[,;]`, 'i');
const RE_DAY = /^(?:(?:thu|t)?[2-8]|cn|chunhat)$/; // so với giá trị đã norm()
const KIPS = new Set(['sang', 'chieu', 'toi']);
const TYPES = new Set(['lt', 'bt', 'ltbt', 'tn', 'da', 'th', 'tt', 'datn', 'thinghiem', 'lythuyet', 'baitap']);
const PROG_HINT = /ctchuan|elitech|sie|kstn|clc|tientien|vietphap|vietnhat|ctnn|ctdt|ctti|hedt/;

/**
 * Đoán các cột còn thiếu bằng nội dung của các dòng dữ liệu.
 * Chỉ dùng khi tên cột không khớp bảng tên thay thế.
 */
function guessColumns(rows: Row[], from: number, col: ColMap): ColKey[] {
  const sample = rows.slice(from, from + 400).filter(r => r && r.some(v => !empty(v)));
  if (!sample.length) return [];
  const width = Math.max(...sample.map(r => r.length));
  const used = new Set(Object.values(col));
  const values = (j: number) => sample.map(r => clean(r[j])).filter(Boolean);
  const share = (vs: string[], ok: (v: string) => boolean) => (vs.length ? vs.filter(ok).length / vs.length : 0);
  const dense = (vs: string[]) => vs.length >= Math.max(1, sample.length * 0.3);
  const guessed: ColKey[] = [];
  const pick = (key: ColKey, test: (vs: string[], j: number) => boolean) => {
    if (key in col) return;
    for (let j = 0; j < width; j++) {
      if (used.has(j)) continue;
      const vs = values(j);
      if (vs.length && test(vs, j)) { col[key] = j; used.add(j); guessed.push(key); return; }
    }
  };
  pick('hp', vs => dense(vs) && share(vs, v => RE_HP.test(v.toUpperCase())) >= 0.9);
  pick('id', vs => dense(vs) && share(vs, v => RE_ID.test(v)) >= 0.9 && new Set(vs).size > 1);
  if ('id' in col) {
    const ids = new Set(values(col.id!));
    // lớp kèm: cột mã 6 chữ số mà các giá trị đều là mã lớp có trong file (có thể thưa)
    pick('kem', vs => share(vs, v => RE_ID.test(v) && ids.has(v)) >= 0.9);
  }
  pick('time', vs => dense(vs) && share(vs, v => RE_TIME.test(v)) >= 0.9);
  pick('day', vs => dense(vs) && vs.every(v => RE_DAY.test(norm(v))));
  pick('weeks', vs => dense(vs) && share(vs, v => RE_WEEKS.test(v)) >= 0.9 && share(vs, v => RE_WEEKS_SEP.test(v)) >= 0.5);
  pick('kip', vs => share(vs, v => KIPS.has(norm(v))) >= 0.9);
  pick('type', vs => dense(vs) && share(vs, v => TYPES.has(norm(v))) >= 0.9);
  pick('prog', vs => dense(vs) && new Set(vs).size <= 30 && vs.every(v => v.length <= 30 && v === v.toUpperCase()) && vs.some(v => PROG_HINT.test(norm(v))));
  // tên học phần: cột chữ dài, có khoảng trắng, nằm bên phải cột mã HP
  pick('name', (vs, j) => j > (col.hp ?? -1) && dense(vs) && share(vs, v => /\s/.test(v) && /\p{L}/u.test(v) && !/^\d/.test(v)) >= 0.8 &&
    vs.reduce((n, v) => n + v.length, 0) / vs.length >= 8);
  return guessed;
}

export interface Header { row: number; col: ColMap; guessed: ColKey[] }

const enough = (col: ColMap) => 'id' in col && 'hp' in col && ('day' in col || 'time' in col);

/**
 * Tìm bảng lớp trong 30 dòng đầu của một sheet: dòng tiêu đề khớp nhiều tên cột nhất;
 * cột nào không khớp tên thì đoán theo nội dung. Nếu không có dòng tiêu đề nào,
 * tìm dòng dữ liệu đầu tiên (có mã lớp 6 chữ số và mã HP) rồi đoán toàn bộ cột.
 * Trả về row = chỉ số dòng tiêu đề (-1 nếu không có).
 */
export function findHeader(rows: Row[]): Header | null {
  const top = Math.min(30, rows.length);
  let best: { row: number; col: ColMap; score: number } | null = null;
  for (let i = 0; i < top; i++) {
    const col = matchNames(rows[i]);
    const score = Object.keys(col).length + (enough(col) ? 100 : 0);
    if (score >= 3 && (!best || score > best.score)) best = { row: i, col, score };
  }
  if (best) {
    const guessed = guessColumns(rows, best.row + 1, best.col);
    if (enough(best.col)) return { row: best.row, col: best.col, guessed };
  }
  for (let i = 0; i < top; i++) {
    const cells = (rows[i] || []).map(clean);
    if (!cells.some(v => RE_ID.test(v)) || !cells.some(v => RE_HP.test(v.toUpperCase()))) continue;
    const col: ColMap = {};
    const guessed = guessColumns(rows, i, col);
    if (enough(col)) return { row: i - 1, col, guessed };
  }
  return null;
}

// Giờ bắt đầu / kết thúc các tiết (phút từ 0h)
// Sáng: tiết 1-6, chiều: 7-12, tối: 13-15 (giờ buổi tối cần đối chiếu lại với file thật).
export const S_START: Record<number, number> = { 1: 405, 2: 450, 3: 505, 4: 560, 5: 615, 6: 660, 7: 750, 8: 795, 9: 850, 10: 905, 11: 960, 12: 1005, 13: 1065, 14: 1110, 15: 1165 };
export const S_END: Record<number, number> = { 1: 450, 2: 495, 3: 550, 4: 605, 5: 660, 6: 705, 7: 795, 8: 840, 9: 895, 10: 950, 11: 1005, 12: 1050, 13: 1110, 14: 1155, 15: 1210 };

/** "0645-0910" -> [405, 550] */
const RE_TIME_IN = new RegExp(String.raw`(\d{1,2})[:hH.]?(\d{2})\s*${DASH}\s*(\d{1,2})[:hH.]?(\d{2})`, 'i');

export function parseTime(t: unknown): [number, number] | null {
  const m = String(t ?? '').normalize('NFC').match(RE_TIME_IN);
  if (!m) return null;
  const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
  return b > a ? [a, b] : null;
}

/**
 * Dự phòng khi cột Thời_gian trống: tính từ kíp + tiết bắt đầu/kết thúc.
 * Tiết có thể đánh số theo từng kíp (chiều 1-6, tối 1-3) hoặc liên tục cả ngày (1-15).
 */
export function timeFromPeriods(kip: unknown, bd: unknown, kt: unknown): [number, number] | null {
  let a = parseInt(String(bd), 10), b = parseInt(String(kt), 10);
  if (!a || !b) return null;
  const k = norm(kip);
  if (k.includes('chieu') && a <= 6) { a += 6; b += 6; }
  else if (k.includes('toi') && a <= 3) { a += 12; b += 12; }
  const s = S_START[a], e = S_END[b];
  return s && e && e > s ? [s, e] : null;
}

/** Một tuần hoặc một khoảng tuần: "22", "22-25", "22 − 25", "22 đến tuần 25" */
const RE_WEEK_PART = new RegExp(String.raw`(\d+)(?:\s*${DASH}\s*(?:tuần\s*)?(\d+))?`, 'gi');

/** "2-9,11-18" -> {2..9, 11..18}; "22-25" là từ tuần 22 đến tuần 25 (kể cả khi viết bằng dấu gạch khác) */
export function parseWeeks(w: unknown): Set<number> {
  const out = new Set<number>();
  for (const m of String(w ?? '').normalize('NFC').matchAll(RE_WEEK_PART)) {
    let a = +m[1], b = m[2] ? +m[2] : a;
    if (a > b) [a, b] = [b, a]; // "25-22" vẫn là 22..25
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

export interface SheetReport {
  name: string;
  used: boolean;
  headerRow: number; // -1 nếu không có dòng tiêu đề
  guessed: ColKey[]; // các cột phải đoán theo nội dung
  rows: number; // số dòng dữ liệu hợp lệ
  duplicates: number; // số dòng trùng y hệt đã bỏ
}

export interface ParseResult {
  classes: Map<string, ClassInfo>;
  sheets: SheetReport[];
  sheetsUsed: number;
  sheetsTotal: number;
}

export interface ParseOptions {
  /** Gọi với tỉ lệ 0..1 trong lúc đọc */
  onProgress?: (fraction: number) => void;
  /** Báo tiến độ sau mỗi bao nhiêu dòng */
  every?: number;
}

const TEXT_FIELDS = ['kem', 'name', 'nameEn', 'kl', 'note', 'type', 'school', 'status'] as const;

/** Chuyển các sheet (mảng dòng, hoặc {name, rows}) thành danh sách lớp */
export function parseSheets(input: (Row[] | { name: string; rows: Row[] })[], opts: ParseOptions = {}): ParseResult {
  const sheets = input.map((s, i) => (Array.isArray(s) ? { name: 'Sheet ' + (i + 1), rows: s } : s));
  const { onProgress, every = 2000 } = opts;
  const total = sheets.reduce((n, s) => n + s.rows.length, 0) || 1;
  let done = 0, lastTick = 0;
  const classes = new Map<string, ClassInfo>();
  const reports: SheetReport[] = [];
  for (const { name, rows } of sheets) {
    const h = findHeader(rows);
    const rep: SheetReport = { name, used: !!h, headerRow: h ? h.row : -1, guessed: h ? h.guessed : [], rows: 0, duplicates: 0 };
    reports.push(rep);
    if (!h) { done += rows.length; continue; }
    const { col } = h;
    const get = (r: Row, k: ColKey) => { const i = col[k]; return i !== undefined ? clean(r[i]) : ''; };
    const seen = new Set<string>();
    for (let i = h.row + 1; i < rows.length; i++) {
      if (onProgress && ++done - lastTick >= every) { lastTick = done; onProgress(done / total); }
      const r = rows[i] || [];
      const id = get(r, 'id'), hp = get(r, 'hp').toUpperCase();
      if (!id || !hp || !/^\d{4,8}$/.test(id)) continue;
      // bỏ dòng trùng y hệt
      const sig = r.map(clean).join('\u0001');
      if (seen.has(sig)) { rep.duplicates++; continue; }
      seen.add(sig);
      rep.rows++;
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
          needTN: false,
          dk: parseInt(get(r, 'dk'), 10),
          max: parseInt(get(r, 'max'), 10),
          slots: [],
        };
        classes.set(id, c);
      } else {
        // dòng đầu của lớp có thể thiếu thông tin: lấy bù từ các dòng sau
        for (const f of TEXT_FIELDS) if (!c[f]) c[f] = get(r, f);
        if (isNaN(c.dk)) c.dk = parseInt(get(r, 'dk'), 10);
        if (isNaN(c.max)) c.max = parseInt(get(r, 'max'), 10);
      }
      if (['tn', 'cantn', 'yes', 'co', 'canthinghiem'].includes(norm(get(r, 'tn')))) c.needTN = true;
      const day = parseDay(get(r, 'day'));
      const time = parseTime(get(r, 'time')) || timeFromPeriods(get(r, 'kip'), get(r, 'bd'), get(r, 'kt'));
      if (day && time) {
        const weeksText = get(r, 'weeks');
        const slot: Slot = { day, start: time[0], end: time[1], weeksText, weeks: parseWeeks(weeksText), room: get(r, 'room') };
        // cùng một buổi có thể lặp ở dòng khác (khác cột phụ) -> chỉ giữ một
        if (!c.slots.some(s => s.day === slot.day && s.start === slot.start && s.end === slot.end && s.weeksText === slot.weeksText && s.room === slot.room)) c.slots.push(slot);
      }
    }
  }
  onProgress?.(1);
  const used = reports.filter(r => r.used).length;
  return { classes, sheets: reports, sheetsUsed: used, sheetsTotal: sheets.length };
}

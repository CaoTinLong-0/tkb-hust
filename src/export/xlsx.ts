// Xuất thời khóa biểu ra file Excel (.xlsx) có màu, theo hệ màu Gamut như trên trang.
// Sheet "Lịch tuần": lưới giờ × thứ giống lịch trên trang — dòng cao theo số phút, mỗi buổi học là
//   một khối gộp ô tô màu môn, buổi chồng giờ chia làn cạnh nhau, buổi trùng lịch viền đỏ.
// Sheet "Danh sách lớp": mỗi buổi học một dòng, có bộ lọc.
// Mọi giá trị ghi dạng chữ (sharedStrings), không bao giờ là công thức.
import { dayName, fmt, type Slot } from '../data/model';
import { slotsClash } from '../engine/conflict';
import { assignLanes } from '../engine/lanes';
import { Sheet, writeXlsx, type Edge, type Run, type Style } from './xlsxw';

export interface XlsxClass { id: string; type: string; slots: Slot[] }
/** Một lựa chọn: một phương án của một thành phần (vd lớp LT, lớp BT kèm, lớp TN + lớp kèm) */
export interface XlsxPick { key: string; hp: string; name: string; credits: number | null; color: string; classes: XlsxClass[] }
export interface XlsxOptions { title: string; subtitle?: string }

const NAVY = '#10162f', BEIGE = '#fff0e5', WHITE = '#ffffff', MUTE = '#5c6070', LINE = '#d6d7dc', RED = '#e91c11';
const NOTE = 'Chỉ để tham khảo, kiểm tra lại trên trang đăng ký chính thức.';
export const LIST_HEAD = ['Mã HP', 'Tên học phần', 'Số TC', 'Mã lớp', 'Loại lớp', 'Thứ', 'Bắt đầu', 'Kết thúc', 'Tuần học', 'Phòng', 'Ghi chú'];
/** chiều cao dòng (pt) cho mỗi phút ở lịch tuần: 1 giờ = 54pt */
export const PT_PER_MIN = 0.9;

const thin = (color = LINE): Edge => ({ style: 'thin', color });
const medium = (color = NAVY): Edge => ({ style: 'medium', color });

/** Mã HP của các lựa chọn khác có buổi trùng với buổi s của lựa chọn thứ i */
function clashWith(picks: XlsxPick[], i: number, s: Slot): string[] {
  const out = new Set<string>();
  picks.forEach((p, j) => {
    if (j !== i && p.classes.some(c => c.slots.some(t => slotsClash(s, t)))) out.add(p.hp);
  });
  return [...out];
}

/** Tổng tín chỉ, mỗi môn tính một lần */
const totalCredits = (picks: XlsxPick[]) =>
  [...new Map(picks.map(p => [p.key, p.credits ?? 0])).values()].reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------------------
// Danh sách lớp

export interface ListRow { pick: number; values: (string | number)[]; clash: boolean; noSlot: boolean }

/** Mỗi buổi một dòng (lớp chưa có lịch một dòng); số tín chỉ chỉ ở dòng đầu mỗi môn để cộng cột là ra tổng */
export function listRows(picks: XlsxPick[]): ListRow[] {
  const rows: ListRow[] = [];
  const seen = new Set<string>();
  picks.forEach((p, i) => {
    for (const c of p.classes) {
      const slots = [...c.slots].sort((a, b) => a.day - b.day || a.start - b.start);
      for (const s of slots.length ? slots : [null]) {
        const cr = !seen.has(p.key) && p.credits != null ? p.credits : '';
        seen.add(p.key);
        const clash = s ? clashWith(picks, i, s) : [];
        rows.push({
          pick: i, clash: clash.length > 0, noSlot: !s,
          values: [
            p.hp, p.name, cr, c.id, c.type,
            s ? dayName(s.day) : '', s ? fmt(s.start) : '', s ? fmt(s.end) : '', s?.weeksText ?? '', s?.room ?? '',
            !s ? 'Chưa có lịch' : clash.length ? 'Trùng lịch với ' + clash.join(', ') : '',
          ],
        });
      }
    }
  });
  return rows;
}

/** Tiêu đề, dòng phụ, dòng trống mỏng (dùng chung cho hai sheet) */
function heading(sh: Sheet, o: XlsxOptions): void {
  sh.set(0, 0, o.title, { font: { b: true, sz: 16 }, v: 'center' });
  sh.heights[0] = 28;
  sh.set(1, 0, o.subtitle ?? '', { font: { sz: 10, color: MUTE }, v: 'top' });
  sh.heights[1] = 18;
  sh.heights[2] = 8;
}

export function listSheet(picks: XlsxPick[], o: XlsxOptions): Sheet {
  const sh = new Sheet('Danh sách lớp');
  sh.grid = false;
  sh.landscape = true;
  sh.fit = true;
  sh.cols = [10, 30, 7, 10, 9, 8, 9, 9, 14, 12, 24];
  heading(sh, o);
  const H = 3;
  const center = new Set([2, 3, 4, 5, 6, 7]);
  LIST_HEAD.forEach((t, c) => sh.set(H, c, t, {
    font: { b: true, color: WHITE }, fill: NAVY, v: 'center', h: center.has(c) ? 'center' : 'left',
    border: { l: thin(NAVY), r: thin(NAVY), t: thin(NAVY), b: thin(NAVY) },
  }));
  sh.heights[H] = 24;
  const rows = listRows(picks);
  // tô nền xen kẽ theo môn (trắng / be)
  const band = new Map<string, number>();
  rows.forEach((row, k) => {
    const p = picks[row.pick], r = H + 1 + k;
    if (!band.has(p.key)) band.set(p.key, band.size % 2);
    const fill = band.get(p.key) ? BEIGE : WHITE;
    const border = { l: thin(), r: thin(), t: thin(), b: thin() };
    row.values.forEach((v, c) => {
      const s: Style = { fill, border, v: 'center', h: center.has(c) ? 'center' : 'left', wrap: c === 1 || c === 10 };
      if (c === 0) Object.assign(s, { fill: p.color, font: { b: true, color: WHITE } });
      if (c === 3) s.font = { b: true };
      if (c === 10 && row.clash) s.font = { b: true, color: RED };
      if (c === 10 && row.noSlot) s.font = { i: true, color: MUTE };
      sh.set(r, c, v, s);
    });
    sh.heights[r] = 20;
  });
  const last = H + rows.length;
  if (rows.length) sh.filter = [H, 0, last, LIST_HEAD.length - 1];
  sh.freeze = { r: H + 1, c: 0 };
  // dòng tổng
  const T = last + 1, top = { t: medium() };
  for (let c = 0; c < LIST_HEAD.length; c++) sh.set(T, c, null, { border: top });
  sh.set(T, 0, 'Tổng', { font: { b: true }, border: top, v: 'center' });
  sh.set(T, 2, totalCredits(picks), { font: { b: true }, border: top, h: 'center', v: 'center' });
  sh.set(T, 3, `${new Set(picks.flatMap(p => p.classes.map(c => c.id))).size} lớp`, { font: { b: true }, border: top, h: 'center', v: 'center' });
  sh.heights[T] = 22;
  sh.set(T + 2, 0, NOTE, { font: { i: true, sz: 9, color: MUTE } });
  return sh;
}

// ---------------------------------------------------------------------------
// Lịch tuần

export interface WeekBlock { pick: number; cls: XlsxClass; s: Slot; clash: boolean; row: [number, number]; col: [number, number] }
export interface WeekLayout {
  days: { day: number; col: number; lanes: number }[];
  /** mốc thời gian (phút): dòng i của lưới là [marks[i], marks[i+1]) */
  marks: number[];
  blocks: WeekBlock[];
  cols: number;
}

/** Bố cục lưới: mốc giờ (mỗi giờ tròn + đầu/cuối mọi buổi), cột từng thứ (chia làn khi chồng giờ), khối từng buổi.
 *  Dòng/cột tính trong lưới: cột 0 là cột giờ. */
export function weekLayout(picks: XlsxPick[]): WeekLayout {
  const items = picks.flatMap((p, i) => p.classes.flatMap(cls => cls.slots.map(s => ({ pick: i, cls, s }))));
  let top = 390, bot = 1050; // mặc định 6:30–17:30 như lịch trên trang
  for (const x of items) { top = Math.min(top, x.s.start); bot = Math.max(bot, x.s.end); }
  top = Math.floor(top / 60) * 60;
  bot = Math.ceil(bot / 60) * 60;
  const set = new Set<number>();
  for (let m = top; m <= bot; m += 60) set.add(m);
  for (const x of items) { set.add(x.s.start); set.add(x.s.end); }
  const marks = [...set].sort((a, b) => a - b);
  const rowOf = (m: number) => marks.indexOf(m);

  const days: WeekLayout['days'] = [];
  const blocks: WeekBlock[] = [];
  let col = 1;
  for (const day of [2, 3, 4, 5, 6, 7, 8]) {
    const its = items.filter(x => x.s.day === day);
    if (day === 8 && !its.length) continue;
    const laned = assignLanes(its, x => [x.s.start, x.s.end]);
    const lanes = Math.max(1, ...laned.map(x => x.lanes));
    for (const x of laned) {
      // nhóm có ít làn hơn cột của thứ thì giãn ra cho đều
      const c1 = col + Math.floor((x.lane * lanes) / x.lanes), c2 = col + Math.floor(((x.lane + 1) * lanes) / x.lanes) - 1;
      blocks.push({ pick: x.pick, cls: x.cls, s: x.s, clash: clashWith(picks, x.pick, x.s).length > 0, row: [rowOf(x.s.start), rowOf(x.s.end) - 1], col: [c1, c2] });
    }
    days.push({ day, col, lanes });
    col += lanes;
  }
  return { days, marks, blocks, cols: col };
}

function blockText(p: XlsxPick, b: WeekBlock): Run[] {
  const s = b.s, small = { sz: 8, color: WHITE };
  const lines = [`${b.cls.id}${b.cls.type ? ' · ' + b.cls.type : ''}`, `${fmt(s.start)}–${fmt(s.end)}`, s.room, s.weeksText ? 'T.' + s.weeksText : ''].filter(Boolean);
  return [
    { t: p.hp, b: true, sz: 10, color: WHITE },
    { t: '\n' + lines.join('\n'), ...small },
    ...(b.clash ? [{ t: '\n⚠ TRÙNG LỊCH', b: true, sz: 8, color: WHITE }] : []),
  ];
}

export function weekSheet(picks: XlsxPick[], o: XlsxOptions): Sheet {
  const sh = new Sheet('Lịch tuần');
  sh.grid = false;
  sh.landscape = true;
  sh.fit = true;
  sh.onePage = true;
  heading(sh, o);
  const L = weekLayout(picks), H = 3, G = H + 1; // dòng tên thứ, dòng đầu lưới
  const nRows = L.marks.length - 1, lastCol = L.cols - 1;
  sh.cols = [6];
  for (const d of L.days) for (let k = 0; k < d.lanes; k++) sh.cols[d.col + k] = d.lanes === 1 ? 20 : Math.max(11, Math.ceil(22 / d.lanes));

  // dòng tên thứ
  const head: Style = { font: { b: true, color: WHITE }, fill: NAVY, h: 'center', v: 'center', border: { t: medium(), b: medium() } };
  sh.set(H, 0, null, { ...head, border: { ...head.border, l: medium() } });
  for (const d of L.days) {
    const last = d.col + d.lanes - 1;
    sh.box([H, d.col, H, last], d.day === 8 ? 'CN' : 'Thứ ' + d.day, { ...head, border: { ...head.border, ...(last === lastCol ? { r: medium() } : {}) } });
  }
  sh.heights[H] = 24;

  // nền lưới: đường kẻ ở mỗi giờ tròn, vạch ngăn giữa các thứ, khung ngoài đậm
  const firstCol = new Set(L.days.map(d => d.col));
  for (let i = 0; i < nRows; i++) {
    const r = G + i, hour = L.marks[i] % 60 === 0;
    sh.heights[r] = (L.marks[i + 1] - L.marks[i]) * PT_PER_MIN;
    for (let c = 1; c <= lastCol; c++) {
      sh.set(r, c, null, { border: {
        ...(hour ? { t: thin() } : {}),
        ...(firstCol.has(c) ? { l: thin() } : {}),
        ...(c === lastCol ? { r: medium() } : {}),
        ...(i === nRows - 1 ? { b: medium() } : {}),
      } });
    }
  }
  // cột giờ: mỗi giờ một ô gộp
  for (let i = 0; i < nRows;) {
    let j = i + 1;
    while (j < nRows && L.marks[j] % 60 !== 0) j++;
    sh.box([G + i, 0, G + j - 1, 0], L.marks[i] % 60 === 0 ? `${L.marks[i] / 60}h` : '', {
      font: { b: true, sz: 9, color: MUTE }, h: 'right', v: 'top',
      border: { l: medium(), r: thin(), t: thin(), ...(j === nRows ? { b: medium() } : {}) },
    });
    i = j;
  }
  // các buổi học
  for (const b of L.blocks) {
    const p = picks[b.pick], ink = b.clash ? { style: 'thick', color: RED } as Edge : medium();
    sh.box([G + b.row[0], b.col[0], G + b.row[1], b.col[1]], blockText(p, b), {
      fill: p.color, v: 'top', h: 'left', wrap: true, font: { color: WHITE, sz: 8 },
      border: { l: ink, r: ink, t: ink, b: ink },
    });
  }
  sh.freeze = { r: G, c: 1 };

  // chú thích màu từng môn
  let r = G + nRows + 1;
  const seen = new Set<string>();
  for (const p of picks) {
    if (seen.has(p.key)) continue;
    seen.add(p.key);
    sh.set(r, 0, null, { fill: p.color, border: { l: medium(), r: medium(), t: medium(), b: medium() } });
    sh.set(r, 1, `${p.hp} · ${p.name}${p.credits != null ? ` · ${p.credits} TC` : ''}`, { font: { sz: 10 }, v: 'center', indent: 1 });
    sh.heights[r] = 18;
    r++;
  }
  sh.set(r + 1, 0, NOTE, { font: { i: true, sz: 9, color: MUTE } });
  return sh;
}

/** Dựng file .xlsx (bytes): "Lịch tuần" mở trước, rồi "Danh sách lớp" */
export function buildXlsx(picks: XlsxPick[], o: XlsxOptions): Uint8Array<ArrayBuffer> {
  return writeXlsx([weekSheet(picks, o), listSheet(picks, o)], o.title);
}

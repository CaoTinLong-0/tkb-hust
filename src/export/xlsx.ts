// Xuất thời khóa biểu ra file Excel (.xlsx) bằng SheetJS (đã có sẵn để đọc file TKB).
// Hai sheet: "Danh sách lớp" (mỗi buổi học một dòng) và "Lịch tuần" (lưới giờ × thứ).
// Mọi giá trị ghi dạng chữ (ô kiểu chuỗi), không bao giờ là công thức.
import * as XLSX from 'xlsx';
import { dayName, fmt, type Slot } from '../data/model';
import { slotsClash } from '../engine/conflict';

export interface XlsxClass { id: string; type: string; slots: Slot[] }
/** Một lựa chọn: một phương án của một thành phần (vd lớp LT, lớp BT kèm, lớp TN + lớp kèm) */
export interface XlsxPick { key: string; hp: string; name: string; credits: number | null; classes: XlsxClass[] }
export interface XlsxOptions { title: string; subtitle?: string }

type Cell = string | number;
const NOTE = 'Chỉ để tham khảo, kiểm tra lại trên trang đăng ký chính thức.';
export const LIST_HEAD = ['Mã HP', 'Tên học phần', 'Số TC', 'Mã lớp', 'Loại lớp', 'Thứ', 'Bắt đầu', 'Kết thúc', 'Tuần học', 'Phòng', 'Ghi chú'];

/** Mã HP của các lựa chọn khác có buổi trùng với buổi s của lựa chọn thứ i */
function clashWith(picks: XlsxPick[], i: number, s: Slot): string[] {
  const out = new Set<string>();
  picks.forEach((p, j) => {
    if (j !== i && p.classes.some(c => c.slots.some(t => slotsClash(s, t)))) out.add(p.hp);
  });
  return [...out];
}

/** Sheet "Danh sách lớp": tiêu đề, bảng (mỗi buổi một dòng; lớp chưa có lịch một dòng), dòng tổng */
export function listRows(picks: XlsxPick[], o: XlsxOptions): Cell[][] {
  const rows: Cell[][] = [[o.title], [o.subtitle ?? ''], [], LIST_HEAD];
  const seen = new Set<string>();
  picks.forEach((p, i) => {
    for (const c of p.classes) {
      const slots = [...c.slots].sort((a, b) => a.day - b.day || a.start - b.start);
      for (const s of slots.length ? slots : [null]) {
        // số tín chỉ chỉ ghi ở dòng đầu mỗi môn để cộng cột là ra tổng
        const cr = !seen.has(p.key) && p.credits != null ? p.credits : '';
        seen.add(p.key);
        const clash = s ? clashWith(picks, i, s) : [];
        rows.push([
          p.hp, p.name, cr, c.id, c.type,
          s ? dayName(s.day) : '', s ? fmt(s.start) : '', s ? fmt(s.end) : '', s?.weeksText ?? '', s?.room ?? '',
          !s ? 'Chưa có lịch' : clash.length ? 'Trùng lịch với ' + clash.join(', ') : '',
        ]);
      }
    }
  });
  rows.push([], [NOTE]);
  return rows;
}

/** Sheet "Lịch tuần": mỗi khoảng giờ một dòng, mỗi thứ một cột; ô ghi môn, lớp, phòng, tuần */
export function weekRows(picks: XlsxPick[]): Cell[][] {
  const items = picks.flatMap((p, i) => p.classes.flatMap(c => c.slots.map(s => ({ p, i, c, s }))));
  const days = [2, 3, 4, 5, 6, 7, ...(items.some(x => x.s.day === 8) ? [8] : [])];
  const times = [...new Map(items.map(x => [`${x.s.start}-${x.s.end}`, x.s])).values()]
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const rows: Cell[][] = [['Giờ', ...days.map(dayName)]];
  for (const t of times) {
    rows.push([`${fmt(t.start)}–${fmt(t.end)}`, ...days.map(d =>
      items.filter(x => x.s.day === d && x.s.start === t.start && x.s.end === t.end)
        .map(({ p, i, c, s }) => [
          `${p.hp} ${p.name}`, c.id + (c.type ? ' ' + c.type : ''), s.room, s.weeksText ? 'tuần ' + s.weeksText : '',
          clashWith(picks, i, s).length ? '(TRÙNG LỊCH)' : '',
        ].filter(Boolean).join(' · '))
        .join(' / '))]);
  }
  return rows;
}

const sheet = (rows: Cell[][], widths: number[]) => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = widths.map(wch => ({ wch }));
  return ws;
};

/** Dựng file .xlsx (bytes) */
export function buildXlsx(picks: XlsxPick[], o: XlsxOptions): Uint8Array<ArrayBuffer> {
  const wb = XLSX.utils.book_new();
  const list = listRows(picks, o);
  const ws = sheet(list, [10, 34, 7, 10, 10, 8, 9, 9, 14, 12, 26]);
  // lọc / sắp xếp được trên phần bảng
  const last = list.length - 3; // chỉ số dòng (0-based) cuối của bảng
  if (last > 3) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: last, c: LIST_HEAD.length - 1 } }) };
  XLSX.utils.book_append_sheet(wb, ws, 'Danh sách lớp');
  const week = weekRows(picks);
  XLSX.utils.book_append_sheet(wb, sheet(week, [13, ...week[0].slice(1).map(() => 40)]), 'Lịch tuần');
  wb.Props = { Title: o.title };
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer);
}

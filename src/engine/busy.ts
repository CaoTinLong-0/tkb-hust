// Giờ bận: thời gian không muốn học. Nút "nghỉ sáng / chiều" và khung giờ tự đặt đều quy về
// các khoảng [thứ, từ phút, đến phút] nên bộ lọc lớp, tự xếp và lưới tuần dùng chung một phép kiểm tra.
import { fmt, type Slot, type Unit } from '../data/model';

/** Khung giờ người dùng đặt: các thứ (2..8), từ phút – đến phút trong ngày */
export interface BusyRange { days: number[]; start: number; end: number }
export interface OffRange { day: number; start: number; end: number }

// nghỉ cả buổi: sáng tới 12:00, chiều 12:00–17:30
const HALF: Record<string, [number, number]> = { s: [0, 720], c: [720, 1050] };

/** Mọi khoảng bận, xếp theo thứ và giờ; khoảng chồng hoặc nối nhau thì gộp lại */
export function offRanges(halves: string[], busy: BusyRange[] = []): OffRange[] {
  const all: OffRange[] = [];
  for (const h of halves) {
    const r = HALF[h.slice(1)];
    if (r) all.push({ day: +h[0], start: r[0], end: r[1] });
  }
  for (const b of busy) for (const day of b.days) all.push({ day, start: b.start, end: b.end });
  all.sort((a, b) => a.day - b.day || a.start - b.start);
  const out: OffRange[] = [];
  for (const r of all) {
    const last = out[out.length - 1];
    if (last && last.day === r.day && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else out.push(r);
  }
  return out;
}

/** Buổi học lấn vào giờ bận? (chạm mép không tính) */
export const slotHitsOff = (s: Slot, off: OffRange[]): boolean => off.some(o => o.day === s.day && s.start < o.end && o.start < s.end);

/** Phương án có buổi nào lấn vào giờ bận? */
export const unitHitsOff = (u: Unit, off: OffRange[]): boolean => u.slots.some(s => slotHitsOff(s, off));

const sortDays = (d: number[]) => [...new Set(d)].sort((a, b) => a - b);

/** Thêm một khung; đã có khung cùng giờ thì gộp các thứ. Trả về danh sách mới. */
export function addBusy(list: BusyRange[], r: BusyRange): BusyRange[] {
  const same = list.find(b => b.start === r.start && b.end === r.end);
  const rest = list.filter(b => b !== same);
  return [...rest, { ...r, days: sortDays([...(same?.days ?? []), ...r.days]) }].sort((a, b) => a.days[0] - b.days[0] || a.start - b.start);
}

/** Các buổi nghỉ đã lưu ("2s", "3c"), bỏ giá trị không hợp lệ */
export const cleanHalves = (x: unknown): string[] => (Array.isArray(x) ? x.filter(h => typeof h === 'string' && /^[2-8][sc]$/.test(h)) : []);

/** Đọc lại khung giờ đã lưu, bỏ phần không hợp lệ */
export function cleanBusy(x: unknown): BusyRange[] {
  if (!Array.isArray(x)) return [];
  const int = (v: unknown): v is number => Number.isInteger(v);
  let out: BusyRange[] = [];
  for (const b of x as Partial<BusyRange>[]) {
    if (!b || !Array.isArray(b.days) || !int(b.start) || !int(b.end) || b.start < 0 || b.end > 1440 || b.end <= b.start) continue;
    const days = b.days.filter(d => int(d) && d >= 2 && d <= 8);
    if (days.length) out = addBusy(out, { days, start: b.start, end: b.end });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Thanh kéo chọn khung giờ (phần tính toán, không phụ thuộc DOM)

export const SLIDER = { min: 360, max: 1320, step: 15 }; // 6:00 – 22:00, nấc 15 phút
export interface TimeRange { start: number; end: number }
export type DragPart = 'start' | 'end' | 'both';

/** Nắm tại phút `at` thì kéo phần nào: một trong hai đầu (trong khoảng `tol` phút, hoặc bấm ngoài khung) hay cả khung */
export function grabPart(r: TimeRange, at: number, tol: number): DragPart {
  const near = Math.min(tol, (r.end - r.start) / 3);
  if (at > r.start + near && at < r.end - near) return r.end - r.start > 2 * SLIDER.step ? 'both' : at - r.start < r.end - at ? 'start' : 'end';
  return Math.abs(at - r.start) <= Math.abs(at - r.end) ? 'start' : 'end';
}

/** Kéo một phần của khung đi `delta` phút: bám nấc, không ra ngoài thanh, hai đầu không vượt nhau */
export function dragRange(r: TimeRange, part: DragPart, delta: number): TimeRange {
  const { min, max, step } = SLIDER;
  const snap = (m: number) => Math.round(m / step) * step;
  const clamp = (m: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, m));
  if (part === 'start') return { start: clamp(snap(r.start + delta), min, r.end - step), end: r.end };
  if (part === 'end') return { start: r.start, end: clamp(snap(r.end + delta), r.start + step, max) };
  const len = r.end - r.start, start = clamp(snap(r.start + delta), min, max - len);
  return { start, end: start + len };
}

/** "T3, T5 · 15:00–17:30" */
export const busyText = (b: BusyRange): string =>
  `${b.days.map(d => (d === 8 ? 'CN' : 'T' + d)).join(', ')} · ${fmt(b.start)}–${fmt(b.end)}`;

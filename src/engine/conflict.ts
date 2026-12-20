// Kiểm tra trùng lịch giữa các buổi / phương án.
import type { Slot, Unit, UnitSlot } from '../data/model';

/** Hai tập tuần có tuần chung? Tuần trống coi như mọi tuần. */
export function weeksOverlap(a: Set<number>, b: Set<number>): boolean {
  if (!a.size || !b.size) return true;
  for (const w of a) if (b.has(w)) return true;
  return false;
}

/** Cùng thứ, giờ giao nhau (chạm mép không tính) và có tuần chung */
export const slotsClash = (s: Slot, t: Slot): boolean =>
  s.day === t.day && s.start < t.end && t.start < s.end && weeksOverlap(s.weeks, t.weeks);

export const unitsClash = (u: Unit, v: Unit): boolean => u.slots.some(s => v.slots.some(t => slotsClash(s, t)));

export type Half = 's' | 'c' | 't';
/** Buổi học thuộc nửa ngày nào: s = sáng, c = chiều, t = tối */
export const halfOf = (s: Slot): Half => (s.start < 720 ? 's' : s.start < 1050 ? 'c' : 't');

/** Phương án có buổi nào rơi vào nửa ngày muốn nghỉ? off: Set các chuỗi "2s", "2c", ... */
export const unitHitsOff = (u: Unit, off: Set<string>): boolean => u.slots.some(s => off.has(s.day + halfOf(s)));

// ---------------------------------------------------------------------------
// Chi tiết trùng lịch và cảnh báo sát giờ khác khu nhà.

export interface SlotPair { a: UnitSlot; b: UnitSlot }

/** Các cặp buổi trùng nhau giữa hai phương án (a thuộc u, b thuộc v) */
export const clashPairs = (u: Unit, v: Unit): SlotPair[] =>
  u.slots.flatMap(a => v.slots.filter(b => slotsClash(a, b)).map(b => ({ a, b })));

/**
 * Phương án `unit` trùng với những lựa chọn nào trong `selected`, kèm từng cặp buổi trùng.
 * Mỗi phần tử của selected chỉ cần có trường `u` (phương án); bỏ qua chính `unit`.
 */
export function clashes<T extends { u: Unit }>(unit: Unit, selected: T[]): { item: T; pairs: SlotPair[] }[] {
  const out: { item: T; pairs: SlotPair[] }[] = [];
  for (const item of selected) {
    if (item.u === unit || item.u.key === unit.key) continue;
    const pairs = clashPairs(unit, item.u);
    if (pairs.length) out.push({ item, pairs });
  }
  return out;
}

/** Tòa nhà từ tên phòng: "D9-101" -> "D9", "D3-5-301" -> "D3-5", "TC-201" -> "TC" */
export function building(room: string): string {
  const m = String(room ?? '').trim().toUpperCase().match(/^([A-ZĐ]{1,3}\d{0,2}(?:-\d(?=-))?)(?:[-.\s]|$)/);
  return m && m[1] !== 'ONL' ? m[1] : '';
}

/** Khu nhà: phần chữ của tòa nhà ("D9", "D3-5" -> "D"; "C7" -> "C"; "TC" -> "TC") */
export const area = (b: string): string => (b.match(/^[A-ZĐ]+/)?.[0] ?? '');

export interface TightWarning<T> { item: T; a: UnitSlot; b: UnitSlot; from: string; to: string; gap: number }

/**
 * Cảnh báo nhẹ: hai buổi liền nhau (cách nhau <= maxGap phút, cùng tuần) ở hai khu nhà khác nhau,
 * phải di chuyển xa trong giờ nghỉ ngắn.
 */
export function tightWarnings<T extends { u: Unit }>(unit: Unit, selected: T[], maxGap = 15): TightWarning<T>[] {
  const out: TightWarning<T>[] = [];
  for (const item of selected) {
    if (item.u === unit || item.u.key === unit.key) continue;
    for (const a of unit.slots) for (const b of item.u.slots) {
      if (a.day !== b.day || !weeksOverlap(a.weeks, b.weeks)) continue;
      const [first, second] = a.end <= b.start ? [a, b] : [b, a];
      const gap = second.start - first.end;
      if (gap < 0 || gap > maxGap) continue;
      const fa = area(building(first.room)), sa = area(building(second.room));
      if (!fa || !sa || fa === sa) continue;
      out.push({ item, a, b, from: building(first.room), to: building(second.room), gap });
    }
  }
  return out;
}

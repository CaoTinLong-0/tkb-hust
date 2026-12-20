// Kiểm tra trùng lịch giữa các buổi / phương án.
import type { Slot, Unit } from '../data/model';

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

// Bối cảnh dùng chung giữa các phần giao diện.
import { dayName, fixSelection, fmt, type ClassInfo, type ComponentId, type Component, type Course, type Slot, type Unit } from '../data/model';
import { offRanges } from '../engine/busy';
import { clashes, tightWarnings, type SlotPair } from '../engine/conflict';
import { syncPlan } from '../export/plans';
import { loadState, saveState } from '../store';

export interface Data { classes: Map<string, ClassInfo>; courses: Map<string, Course> }
export interface Pick { co: Course; c: Component; u: Unit }
export interface Preview { k: string; c: string; u: string }

// màu từng môn trên lưới, lấy từ bảng màu Gamut (chữ trắng đọc được); không dùng đỏ để khỏi lẫn với báo trùng
export const COLORS = ['#3a10e5', '#008a27', '#d14900', '#1557ff', '#ca00d1', '#006d82', '#8a7300', '#616161'];
export const DAYS = [2, 3, 4, 5, 6, 7, 8];

export const ctx = {
  state: loadState(),
  data: null as Data | null,
  preview: null as Preview | null, // lớp đang rê chuột
  trial: null as Record<string, string> | null, // phương án tự xếp đang xem: "hp|prog#main" -> khóa phương án
  renderAll: () => {},
  renderGrid: () => {},
  openDrawer: () => {},
};

/** Một lựa chọn của tự xếp ("hp|prog#main+bt" -> "LT+BT") tách thành từng thành phần */
export function splitPick(ref: string, key: string): { k: string; cid: ComponentId; u: string }[] {
  const [k, cid] = ref.split('#');
  if (cid !== 'main+bt') return [{ k, cid: cid as ComponentId, u: key }];
  const [lt, bt] = key.split('+');
  return bt ? [{ k, cid: 'main', u: lt }, { k, cid: 'bt', u: bt }] : [{ k, cid: 'main', u: lt }];
}

/** Các lớp chưa áp dụng của một phương án tự xếp (mặc định: phương án đang xem).
 *  Phần nào người dùng đã tự chọn lớp thì theo lớp đó, các phần còn lại giữ nguyên. */
export function trialPicks(pick = ctx.trial): { k: string; cid: ComponentId; u: string }[] {
  return Object.entries(pick ?? {}).flatMap(([ref, key]) => splitPick(ref, key)).filter(({ k, cid, u }) => {
    const co = course(k), sel = ctx.state.sel[k] ?? {};
    if (!co || !ctx.state.courses.includes(k)) return false;
    const has = (id: ComponentId) => !!sel[id] && !!unitOf(co, id, sel[id]!);
    if (has(cid)) return false;
    // lớp bài tập chỉ giữ khi còn đi kèm lớp lý thuyết đã chọn
    return !(cid === 'bt' && has('main') && unitOf(co, cid, u)?.parent !== sel.main);
  });
}

/** Sửa mọi lựa chọn (cả các phương án khác) cho khớp file vừa mở, vd dạng cũ "LT+BT" */
export function fixAllSelections(): void {
  const s = ctx.state;
  for (const sel of [s.sel, ...(s.plans ?? []).map(p => p.sel)]) {
    for (const key of Object.keys(sel ?? {})) {
      const co = course(key);
      if (co) fixSelection(co, sel[key]);
    }
  }
}

export const save = () => { syncPlan(ctx.state); saveState(ctx.state); };
export const course = (key: string) => ctx.data?.courses.get(key);
export const comp = (co: Course, id: string) => co.components.find(c => c.id === id);
export const unitOf = (co: Course, compId: string, key: string) => comp(co, compId)?.units.find(u => u.key === key);
export const colorOf = (key: string) => COLORS[Math.max(0, ctx.state.courses.indexOf(key)) % COLORS.length];
/** Mọi khoảng giờ bận (nghỉ cả buổi + khung giờ tự đặt) */
export const off = () => offRanges(ctx.state.off, ctx.state.busy);

/** Các lớp đã chọn, theo thứ tự môn */
export function picks(): Pick[] {
  const out: Pick[] = [];
  for (const key of ctx.state.courses) {
    const co = course(key);
    if (!co) continue;
    for (const c of co.components) {
      const k = ctx.state.sel[key]?.[c.id];
      const u = k ? unitOf(co, c.id, k) : undefined;
      if (u) out.push({ co, c, u });
    }
  }
  return out;
}

/** Các lựa chọn khác (bỏ chính thành phần cid của môn co) */
const others = (co: Course, cid: string, list: Pick[]) => list.filter(p => !(p.co.key === co.key && p.c.id === cid));

/** Phương án u (của môn co, thành phần cid) trùng với lựa chọn nào khác, kèm buổi trùng cụ thể */
export const clashesWith = (co: Course, cid: string, u: Unit, list = picks()) => clashes(u, others(co, cid, list));

/** Cảnh báo nhẹ: buổi liền nhau ở khu nhà khác */
export const warningsWith = (co: Course, cid: string, u: Unit, list = picks()) => tightWarnings(u, others(co, cid, list));

/** "T2 06:45" */
export const shortSlot = (s: Slot) => `${s.day === 8 ? 'CN' : 'T' + s.day} ${fmt(s.start)}`;

/** "IT3100 (T2 06:45), MI1114 (T5 06:45)" */
export const clashText = (r: { item: Pick; pairs: SlotPair[] }[]) =>
  r.map(x => `${x.item.co.hp} (${[...new Set(x.pairs.map(p => shortSlot(p.a)))].join(', ')})`).join(', ');

export const slotText = (s: Slot) =>
  `${dayName(s.day)} ${fmt(s.start)}–${fmt(s.end)}` + (s.weeksText ? ` · tuần ${s.weeksText}` : '') + (s.room ? ` · ${s.room}` : '');

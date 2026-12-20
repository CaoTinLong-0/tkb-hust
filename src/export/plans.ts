// Nhiều phương án thời khóa biểu song song (A, B, C…). Phương án đang mở nằm ngay trong state
// (courses / sel / locks) để mọi phần khác không phải đổi; các phương án khác cất trong state.plans.
import type { ComponentId } from '../data/model';

export interface PlanData {
  name: string;
  courses: string[];
  sel: Record<string, Partial<Record<ComponentId, string>>>;
  locks: Record<string, Partial<Record<ComponentId, boolean>>>;
}
export interface PlanState extends Omit<PlanData, 'name'> { plans: PlanData[]; plan: number }

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Bảo đảm có ít nhất 1 phương án và chỉ số hợp lệ; chép phương án đang mở vào danh sách */
export function syncPlan(s: PlanState): void {
  if (!Array.isArray(s.plans) || !s.plans.length) s.plans = [{ name: 'A', courses: [], sel: {}, locks: {} }];
  if (!(s.plan >= 0 && s.plan < s.plans.length)) s.plan = 0;
  const p = s.plans[s.plan];
  p.courses = clone(s.courses);
  p.sel = clone(s.sel);
  p.locks = clone(s.locks);
}

export function switchPlan(s: PlanState, i: number): void {
  syncPlan(s);
  if (i < 0 || i >= s.plans.length) return;
  s.plan = i;
  const p = s.plans[i];
  s.courses = clone(p.courses);
  s.sel = clone(p.sel);
  s.locks = clone(p.locks);
}

/** Tên chưa dùng tiếp theo: A, B, C… rồi "Phương án 27"… */
export function nextName(s: PlanState): string {
  const used = new Set(s.plans.map(p => p.name));
  for (const ch of LETTERS) if (!used.has(ch)) return ch;
  let n = s.plans.length + 1;
  while (used.has('Phương án ' + n)) n++;
  return 'Phương án ' + n;
}

/** Thêm phương án mới (trống, hoặc chép từ `from`) và chuyển sang nó */
export function addPlan(s: PlanState, from?: Partial<PlanData>, name?: string): void {
  syncPlan(s);
  s.plans.push({ name: name || nextName(s), courses: clone(from?.courses ?? []), sel: clone(from?.sel ?? {}), locks: clone(from?.locks ?? {}) });
  switchPlan(s, s.plans.length - 1);
}

export const duplicatePlan = (s: PlanState) => { syncPlan(s); const p = s.plans[s.plan]; addPlan(s, p, p.name + ' (bản sao)'); };

export function renamePlan(s: PlanState, i: number, name: string): void {
  const n = name.trim().slice(0, 40);
  if (n && s.plans[i]) s.plans[i].name = n;
}

export function removePlan(s: PlanState, i: number): void {
  syncPlan(s);
  if (s.plans.length <= 1 || !s.plans[i]) return;
  s.plans.splice(i, 1);
  const next = Math.min(i <= s.plan ? Math.max(0, s.plan - 1) : s.plan, s.plans.length - 1);
  s.plan = -1; // phương án đang mở có thể vừa bị xóa: nạp lại từ danh sách
  const p = s.plans[next];
  s.plan = next;
  s.courses = clone(p.courses);
  s.sel = clone(p.sel);
  s.locks = clone(p.locks);
}

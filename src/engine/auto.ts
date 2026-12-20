// Tự xếp: giữ các lựa chọn đã có, tìm phương án cho các thành phần còn trống.
import type { Unit } from '../data/model';
import { unitHitsOff, type OffRange } from './busy';
import { unitsClash } from './conflict';

export interface AutoGroup { ref: string; units: Unit[] }
export interface AutoOptions { off?: OffRange[]; skipFull?: boolean; random?: boolean; limit?: number }
export type AutoResult =
  | { ok: true; pick: Map<string, Unit> }
  | { ok: false; blocked: string[]; tooHard?: boolean };

export function autoSchedule(groups: AutoGroup[], fixed: Unit[], { off = [], skipFull = false, random = true, limit = 300000 }: AutoOptions = {}): AutoResult {
  const shuffle = <T,>(arr: T[]): T[] => {
    const a = arr.slice();
    if (random) for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const cand = groups.map(g => ({
    ref: g.ref,
    units: shuffle(g.units.filter(u => !u.cancelled && !(skipFull && u.full) && !unitHitsOff(u, off) && !fixed.some(f => unitsClash(u, f)))),
  }));
  if (cand.some(c => !c.units.length)) return { ok: false, blocked: cand.filter(c => !c.units.length).map(c => c.ref) };
  cand.sort((a, b) => a.units.length - b.units.length);
  const chosen: Unit[] = [];
  let steps = 0;
  const dfs = (i: number): boolean => {
    if (i === cand.length) return true;
    for (const u of cand[i].units) {
      if (++steps > limit) return false;
      if (chosen.some(v => unitsClash(u, v))) continue;
      chosen.push(u);
      if (dfs(i + 1)) return true;
      chosen.pop();
    }
    return false;
  };
  if (!dfs(0)) return { ok: false, blocked: [], tooHard: steps > limit };
  return { ok: true, pick: new Map(cand.map((c, i) => [c.ref, chosen[i]])) };
}

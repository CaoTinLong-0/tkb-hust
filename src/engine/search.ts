// Tự xếp nhiều phương án: tìm kiếm quay lui có giới hạn + nhánh cận, giữ K phương án điểm tốt nhất.
// Không phụ thuộc DOM, chạy được trong Web Worker.
import type { Unit } from '../data/model';
import { unitHitsOff, type OffRange } from './busy';
import { halfOf, unitsClash } from './conflict';

export interface SearchGroup { ref: string; label: string; units: Unit[] }
export interface FixedPick { ref: string; label: string; u: Unit }
export interface Prefs { fewDays: boolean; fewGaps: boolean; avoidEarly: boolean; avoidEvening: boolean }
export const DEFAULT_PREFS: Prefs = { fewDays: true, fewGaps: true, avoidEarly: true, avoidEvening: true };

export interface SearchOptions {
  off?: OffRange[]; // giờ bận
  skipFull?: boolean;
  prefs?: Prefs;
  keep?: number; // số phương án giữ lại
  limit?: number; // số bước tối đa
  /** gọi định kỳ (mỗi `every` bước) với các phương án tốt nhất hiện có */
  onProgress?: (steps: number, best: Solution[]) => void;
  every?: number;
}

export interface Stats { days: number; gapMin: number; early: number; evening: number; full: number }
export interface Solution { pick: Record<string, string>; score: number; stats: Stats }
export interface BlockReason { kind: 'clash' | 'off' | 'full' | 'cancelled'; n: number; by: string[] }
export interface Blocked { ref: string; label: string; total: number; reasons: BlockReason[]; by: string[] }
export interface SearchResult { solutions: Solution[]; steps: number; complete: boolean; blocked: Blocked[] }

// trọng số (điểm càng thấp càng tốt): 1 ngày lên trường ~ 2 giờ trống ~ 3 buổi tiết 1 ~ 2 buổi tối
// lớp đã đầy gần như không đăng ký được: luôn trừ điểm nặng (trừ khi đã loại hẳn bằng skipFull)
const W = { day: 120, gapMin: 1, early: 40, evening: 60, full: 300 };
const EARLY = 420; // buổi bắt đầu trước 7:00 = tiết 1
const BREAK = 15; // nghỉ giữa giờ không tính là trống

/** Thống kê một thời khóa biểu (tất cả phương án được chọn) */
export function scheduleStats(units: Unit[]): Stats {
  const byDay = new Map<number, [number, number][]>();
  let early = 0, evening = 0, full = 0;
  for (const u of units) if (u.full) full++;
  for (const u of units) for (const s of u.slots) {
    if (!byDay.has(s.day)) byDay.set(s.day, []);
    byDay.get(s.day)!.push([s.start, s.end]);
    if (s.start < EARLY) early++;
    if (halfOf(s) === 't') evening++;
  }
  let gapMin = 0;
  for (const iv of byDay.values()) {
    iv.sort((a, b) => a[0] - b[0]);
    let end = iv[0][1];
    for (const [a, b] of iv.slice(1)) {
      if (a - end > BREAK) gapMin += a - end;
      end = Math.max(end, b);
    }
  }
  return { days: byDay.size, gapMin, early, evening, full };
}

export const scoreOf = (st: Stats, p: Prefs = DEFAULT_PREFS): number =>
  (p.fewDays ? st.days * W.day : 0) + (p.fewGaps ? st.gapMin * W.gapMin : 0) +
  (p.avoidEarly ? st.early * W.early : 0) + (p.avoidEvening ? st.evening * W.evening : 0) + st.full * W.full;

export function searchSchedules(groups: SearchGroup[], fixed: FixedPick[], opts: SearchOptions = {}): SearchResult {
  const { off = [], skipFull = false, prefs = DEFAULT_PREFS, keep = 20, limit = 2_000_000, onProgress, every = 50_000 } = opts;

  // 1. lọc phương án của từng nhóm, ghi lại lý do bị loại
  const blocked: Blocked[] = [];
  const cand = groups.map(g => {
    const reasons = new Map<BlockReason['kind'], BlockReason>();
    const why = (kind: BlockReason['kind'], by?: string) => {
      const r = reasons.get(kind) ?? reasons.set(kind, { kind, n: 0, by: [] }).get(kind)!;
      r.n++;
      if (by && !r.by.includes(by)) r.by.push(by);
    };
    const units = g.units.filter(u => {
      if (u.cancelled) return why('cancelled'), false;
      if (skipFull && u.full) return why('full'), false;
      if (unitHitsOff(u, off)) return why('off'), false;
      const hit = fixed.filter(f => unitsClash(u, f.u));
      if (hit.length) { hit.forEach(f => why('clash', `${f.label} (${f.u.key.replace('+', ' + ')})`)); return false; }
      return true;
    });
    if (!units.length) blocked.push({ ref: g.ref, label: g.label, total: g.units.length, reasons: [...reasons.values()], by: reasons.get('clash')?.by ?? [] });
    return { g, units };
  });
  if (blocked.length) return { solutions: [], steps: 0, complete: true, blocked };

  // 2. đánh số mọi phương án ứng viên, tính sẵn bảng trùng nhau
  cand.sort((a, b) => a.units.length - b.units.length);
  const G = cand.length;
  const all: Unit[] = [];
  const idx = cand.map(c => c.units.map(u => all.push(u) - 1));
  const N = all.length;
  const clash = new Uint8Array(N * N);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (unitsClash(all[i], all[j])) clash[i * N + j] = clash[j * N + i] = 1;
  const dayMask = new Int32Array(N);
  all.forEach((u, i) => { for (const s of u.slots) dayMask[i] |= 1 << s.day; });
  const groupOf = new Int32Array(N);
  idx.forEach((ids, gi) => ids.forEach(i => (groupOf[i] = gi)));

  // 3. phần điểm đơn điệu (ngày, tiết 1, buổi tối) cộng dồn được -> làm cận dưới
  const dayCnt = new Int32Array(9);
  let early = 0, evening = 0, full = 0;
  const add = (u: Unit, d: 1 | -1) => {
    if (u.full) full += d;
    for (const s of u.slots) {
      dayCnt[s.day] += d;
      if (s.start < EARLY) early += d;
      if (halfOf(s) === 't') evening += d;
    }
  };
  for (const f of fixed) add(f.u, 1);
  // phạt tối thiểu không tránh được của các nhóm còn lại (tiết 1, buổi tối), cộng dồn từ cuối
  const own = (u: Unit) => scoreOf({ days: 0, gapMin: 0, early: u.slots.filter(s => s.start < EARLY).length, evening: u.slots.filter(s => halfOf(s) === 't').length, full: u.full ? 1 : 0 }, prefs);
  const rest = new Float64Array(G + 1);
  for (let g = G - 1; g >= 0; g--) rest[g] = rest[g + 1] + Math.min(...cand[g].units.map(own));
  let depth = 0; // số nhóm đã chọn (kể cả đang thử)
  const bound = () => {
    let days = 0;
    for (let d = 0; d < 9; d++) if (dayCnt[d] > 0) days++;
    // còn nhóm nào không có phương án nằm gọn trong các ngày đã dùng -> chắc chắn thêm ít nhất 1 ngày
    let more = 0;
    if (prefs.fewDays) {
      for (let g = depth; g < G && !more; g++) {
        let fits = false;
        for (const k of idx[g]) if (dayMask[k] && (dayMask[k] & ~usedMask()) === 0) { fits = true; break; }
        if (!fits) more = 1;
      }
    }
    return scoreOf({ days: days + more, gapMin: 0, early, evening, full }, prefs) + rest[depth];
  };
  function usedMask() {
    let m = 0;
    for (let d = 0; d < 9; d++) if (dayCnt[d] > 0) m |= 1 << d;
    return m;
  }
  // điểm tăng thêm nếu chọn u (để thử phương án hứa hẹn trước)
  const delta = (u: Unit, gi: number) => {
    add(u, 1);
    depth = gi + 1;
    const b = bound();
    add(u, -1);
    return b;
  };
  // kiểm tra trước: sau khi chọn i, mỗi nhóm phía sau còn ít nhất một phương án không trùng?
  const alive = (gi: number, i: number) => {
    for (let g = gi + 1; g < G; g++) {
      let any = false;
      for (const k of idx[g]) {
        if (clash[k * N + i]) continue;
        let free = true;
        for (const j of chosen) if (clash[k * N + j]) { free = false; break; }
        if (free) { any = true; break; }
      }
      if (!any) { fail[g]++; blame[g * G + groupOf[i]]++; return false; }
    }
    return true;
  };

  const best: Solution[] = [];
  const worst = () => (best.length < keep ? Infinity : best[best.length - 1].score);
  const fixedUnits = fixed.map(f => f.u);
  const chosen: number[] = [];
  const fail = new Int32Array(G), blame = new Int32Array(G * G);
  let steps = 0, stopped = false;

  const dfs = (gi: number): void => {
    if (stopped) return;
    if (gi === G) {
      const units = [...fixedUnits, ...chosen.map(i => all[i])];
      const stats = scheduleStats(units);
      const score = scoreOf(stats, prefs);
      if (score >= worst()) return;
      const pick: Record<string, string> = {};
      chosen.forEach((i, k) => (pick[cand[k].g.ref] = all[i].key));
      best.push({ pick, score, stats });
      best.sort((a, b) => a.score - b.score);
      if (best.length > keep) best.pop();
      return;
    }
    const ok = idx[gi].filter(i => {
      for (const j of chosen) if (clash[i * N + j]) { blame[gi * G + groupOf[j]]++; return false; }
      return true;
    });
    if (!ok.length) { fail[gi]++; return; }
    const order = ok.map(i => ({ i, d: delta(all[i], gi) })).sort((a, b) => a.d - b.d);
    for (const { i, d } of order) {
      if (d >= worst()) break; // các phương án sau còn tệ hơn
      if (++steps > limit) { stopped = true; return; }
      if (onProgress && steps % every === 0) onProgress(steps, best.slice());
      if (!alive(gi, i)) continue;
      chosen.push(i);
      add(all[i], 1);
      dfs(gi + 1);
      add(all[i], -1);
      chosen.pop();
      if (stopped) return;
    }
  };
  dfs(0);

  // 4. vô nghiệm: nhóm hay bị kẹt nhất, và các nhóm đã chặn nó
  if (!best.length && !stopped) {
    let gi = 0;
    for (let i = 1; i < G; i++) if (fail[i] > fail[gi]) gi = i;
    const by = [...Array(G).keys()].filter(j => blame[gi * G + j] > 0).sort((a, b) => blame[gi * G + b] - blame[gi * G + a]);
    const c = cand[gi];
    blocked.push({
      ref: c.g.ref, label: c.g.label, total: c.g.units.length,
      reasons: [{ kind: 'clash', n: c.units.length, by: by.map(j => cand[j].g.label) }],
      by: by.map(j => cand[j].g.label),
    });
  }
  return { solutions: best, steps, complete: !stopped, blocked };
}

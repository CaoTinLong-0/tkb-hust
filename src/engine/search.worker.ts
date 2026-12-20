// Web Worker: tự xếp ngoài luồng chính; gửi dần các phương án tốt nhất để có thể dừng giữa chừng.
import type { OffRange } from './busy';
import { searchSchedules, type FixedPick, type Prefs, type SearchGroup, type SearchResult, type Solution } from './search';

export interface SearchIn { groups: SearchGroup[]; fixed: FixedPick[]; off: OffRange[]; skipFull: boolean; prefs: Prefs; limit?: number }
export type SearchOut =
  | { type: 'progress'; steps: number; best: Solution[] }
  | { type: 'done'; result: SearchResult };

const post = (m: SearchOut) => (self as unknown as { postMessage(m: SearchOut): void }).postMessage(m);

self.onmessage = (e: MessageEvent<SearchIn>) => {
  const { groups, fixed, off, skipFull, prefs, limit } = e.data;
  const result = searchSchedules(groups, fixed, {
    off, skipFull, prefs, limit, every: 25_000,
    onProgress: (steps, best) => post({ type: 'progress', steps, best }),
  });
  post({ type: 'done', result });
};

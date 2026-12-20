// Chạy tự xếp trong Web Worker (dự phòng: chạy ngay trên luồng chính). Có thể dừng giữa chừng.
import type { SearchResult, Solution } from './search';
import type { SearchIn, SearchOut } from './search.worker';

export interface SearchJob {
  promise: Promise<SearchResult>;
  /** dừng: trả về các phương án tốt nhất đã có tới lúc đó */
  stop(): void;
}

export function runSearch(input: SearchIn, onProgress: (steps: number, best: Solution[]) => void): SearchJob {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  if (!worker) {
    const promise = import('./search').then(({ searchSchedules }) =>
      searchSchedules(input.groups, input.fixed, { off: new Set(input.off), skipFull: input.skipFull, prefs: input.prefs, limit: Math.min(input.limit ?? 300_000, 300_000) }));
    return { promise, stop: () => {} };
  }
  const w = worker;
  let last = { steps: 0, best: [] as Solution[] };
  let finish: (r: SearchResult) => void = () => {};
  const promise = new Promise<SearchResult>((ok, no) => {
    finish = ok;
    w.onmessage = (e: MessageEvent<SearchOut>) => {
      const m = e.data;
      if (m.type === 'progress') { last = { steps: m.steps, best: m.best }; onProgress(m.steps, m.best); }
      else { w.terminate(); ok(m.result); }
    };
    w.onerror = e => { w.terminate(); no(new Error(e.message || 'Lỗi khi tự xếp')); };
    w.postMessage(input);
  });
  return {
    promise,
    stop: () => { w.terminate(); finish({ solutions: last.best, steps: last.steps, complete: false, blocked: [] }); },
  };
}

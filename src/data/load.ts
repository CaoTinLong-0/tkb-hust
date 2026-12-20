// Đọc file TKB trong Web Worker (dự phòng: đọc ngay trên luồng chính nếu không tạo được worker).
import type { ParseResult } from './parse';
import type { WorkerOut } from './worker';

export type Progress = (fraction: number, stage: string) => void;
export interface Job { promise: Promise<ParseResult>; cancel(): void }

export function parseFile(bytes: Uint8Array, name: string, onProgress: Progress): Job {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  if (!worker) {
    const promise = (async () => {
      const [{ readWorkbook }, { parseSheets }] = await Promise.all([import('./workbook'), import('./parse')]);
      onProgress(0.05, 'Đang mở file');
      return parseSheets(readWorkbook(bytes, name), { onProgress: f => onProgress(0.7 + 0.3 * f, 'Đang gom lớp') });
    })();
    return { promise, cancel: () => {} };
  }
  const w = worker;
  let reject: (e: Error) => void = () => {};
  const promise = new Promise<ParseResult>((ok, no) => {
    reject = no;
    w.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.type === 'progress') onProgress(m.fraction, m.stage);
      else { w.terminate(); if (m.type === 'done') ok(m.result); else no(new Error(m.message)); }
    };
    w.onerror = e => { w.terminate(); no(new Error(e.message || 'Lỗi khi đọc file')); };
    // gửi bản sao để vẫn giữ được bytes gốc (lưu vào IndexedDB)
    const copy = bytes.slice().buffer;
    w.postMessage({ buf: copy, name }, [copy]);
  });
  return { promise, cancel: () => { w.terminate(); reject(new Error('cancelled')); } };
}

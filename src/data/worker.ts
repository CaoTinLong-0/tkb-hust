// Web Worker: đọc file TKB ngoài luồng chính để trang không bị treo với file vài MB.
import { parseSheets, type ParseResult } from './parse';
import { readWorkbook } from './workbook';

export interface WorkerIn { buf: ArrayBuffer; name: string }
export type WorkerOut =
  | { type: 'progress'; fraction: number; stage: string }
  | { type: 'done'; result: ParseResult }
  | { type: 'error'; message: string };

const post = (m: WorkerOut) => (self as unknown as { postMessage(m: WorkerOut): void }).postMessage(m);

self.onmessage = (e: MessageEvent<WorkerIn>) => {
  const { buf, name } = e.data;
  try {
    post({ type: 'progress', fraction: 0.05, stage: 'Đang mở file' });
    const sheets = readWorkbook(buf, name, f => post({ type: 'progress', fraction: 0.5 + 0.2 * f, stage: 'Đang đọc các sheet' }));
    const result = parseSheets(sheets, { onProgress: f => post({ type: 'progress', fraction: 0.7 + 0.3 * f, stage: 'Đang gom lớp' }) });
    post({ type: 'done', result });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};

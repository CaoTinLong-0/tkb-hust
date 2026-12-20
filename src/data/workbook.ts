// Đọc workbook (.xlsx, .xls, .csv) bằng SheetJS -> mảng sheet, mỗi sheet là mảng dòng.
import * as XLSX from 'xlsx';
import type { Row } from './parse';

export interface SheetRows { name: string; rows: Row[] }

const isText = (name: string) => /\.(csv|tsv|txt)$/i.test(name);

/** Giải mã CSV: thử UTF-8 trước (bỏ BOM), không được thì thử bảng mã Windows tiếng Việt. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try { return new TextDecoder('windows-1258').decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
  }
}

export function readWorkbook(buf: ArrayBuffer | Uint8Array, fileName = '', onProgress?: (fraction: number) => void): SheetRows[] {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  // CSV: tự giải mã để giữ đúng tiếng Việt; raw để "2-9" không bị hiểu thành ngày tháng
  const wb = isText(fileName)
    ? XLSX.read(decodeText(bytes), { type: 'string', raw: true, dense: true })
    : XLSX.read(bytes, { type: 'array', dense: true, cellHTML: false, cellFormula: false });
  const names = wb.SheetNames;
  return names.map((name, i) => {
    const rows = XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { header: 1, defval: '', raw: false, blankrows: true });
    onProgress?.((i + 1) / names.length);
    return { name, rows };
  });
}

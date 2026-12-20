// Đọc workbook bằng SheetJS -> mảng sheet, mỗi sheet là mảng dòng.
import * as XLSX from 'xlsx';
import type { Row } from './parse';

export interface SheetRows { name: string; rows: Row[] }

export function readWorkbook(buf: ArrayBuffer | Uint8Array, _fileName = ''): SheetRows[] {
  const wb = XLSX.read(buf, { type: 'array' });
  return wb.SheetNames.map(name => ({
    name,
    rows: XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { header: 1, defval: '', raw: false }),
  }));
}

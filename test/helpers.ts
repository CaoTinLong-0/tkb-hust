import * as XLSX from 'xlsx';
import { readWorkbook } from '../src/data/workbook';
import { parseSheets } from '../src/data/parse';
import { buildCourses } from '../src/data/model';
import { toBytes } from './fixtures/build';

type Sheet = { name: string; rows: (string | number)[][] };

/** Ghi các sheet ra bytes (xlsx/xls/csv) rồi đọc lại qua đúng đường đọc file của ứng dụng. */
export function roundTrip(sheets: Sheet[], bookType: 'xlsx' | 'xls' | 'csv' = 'xlsx') {
  const bytes = toBytes(XLSX, sheets, bookType);
  const wb = readWorkbook(bytes, 'f.' + bookType);
  const res = parseSheets(wb.map(s => s.rows));
  return { ...res, courses: buildCourses(res.classes), sheetsRaw: wb };
}

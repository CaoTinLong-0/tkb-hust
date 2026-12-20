// Dựng workbook từ dữ liệu giả. Nhận module XLSX làm tham số để dùng được cả trong Node lẫn vitest.
import { junkSheet, largeSheet, messySheet, standardSheet, unnamedSheet } from './data.ts';

type X = typeof import('xlsx');
type Sheet = { name: string; rows: (string | number)[][] };

export function workbook(XLSX: X, sheets: Sheet[]) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s.rows), s.name);
  return wb;
}

export const toBytes = (XLSX: X, sheets: Sheet[], bookType: 'xlsx' | 'xls' | 'csv' = 'xlsx'): Uint8Array =>
  bookType === 'csv'
    ? new TextEncoder().encode(XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(sheets[0].rows)))
    : new Uint8Array(XLSX.write(workbook(XLSX, sheets), { type: 'array', bookType: bookType === 'xls' ? 'biff8' : 'xlsx', compression: true }));

export const FIXTURES: { file: string; bytes: (XLSX: X) => Uint8Array }[] = [
  { file: 'standard.xlsx', bytes: X => toBytes(X, [{ name: 'TKB', rows: standardSheet() }]) },
  { file: 'standard.xls', bytes: X => toBytes(X, [{ name: 'TKB', rows: standardSheet() }], 'xls') },
  { file: 'standard.csv', bytes: X => toBytes(X, [{ name: 'TKB', rows: standardSheet() }], 'csv') },
  { file: 'messy.xlsx', bytes: X => toBytes(X, [{ name: 'Hướng dẫn', rows: junkSheet() }, { name: 'TKB_2026', rows: messySheet() }]) },
  { file: 'unnamed.xlsx', bytes: X => toBytes(X, [{ name: 'Sheet1', rows: unnamedSheet() }]) },
  { file: 'large.xlsx', bytes: X => toBytes(X, [{ name: 'TKB', rows: largeSheet() }]) },
];

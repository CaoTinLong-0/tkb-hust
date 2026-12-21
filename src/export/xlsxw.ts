// Ghi file Excel (.xlsx) có màu, viền, gộp ô, chiều cao dòng — không cần thư viện.
// File .xlsx là một file zip chứa vài file XML (SpreadsheetML). Ở đây zip "store" (không nén),
// file vài chục KB nên không cần nén. Chữ luôn ghi vào sharedStrings: không bao giờ thành công thức.

export interface Font { b?: boolean; i?: boolean; sz?: number; color?: string }
export interface Edge { style: 'thin' | 'medium' | 'thick' | 'hair'; color: string }
export interface Style {
  font?: Font;
  fill?: string;
  border?: { l?: Edge; r?: Edge; t?: Edge; b?: Edge };
  h?: 'left' | 'center' | 'right';
  v?: 'top' | 'center' | 'bottom';
  wrap?: boolean;
  indent?: number;
}
/** Một đoạn chữ có định dạng riêng trong cùng một ô */
export interface Run extends Font { t: string }
export type Value = string | number | Run[] | null;
export interface Cell { v: Value; s?: Style }
/** [dòng đầu, cột đầu, dòng cuối, cột cuối], đánh số từ 0 */
export type Range = [number, number, number, number];

const FONT = 'Arial';

export class Sheet {
  rows: Map<number, Cell>[] = [];
  cols: number[] = [];
  heights: number[] = [];
  merges: Range[] = [];
  freeze?: { r: number; c: number };
  filter?: Range;
  grid = true;
  landscape = false;
  /** in vừa 1 trang ngang (và 1 trang dọc nếu onePage) */
  fit = false;
  onePage = false;
  constructor(public name: string) {}

  set(r: number, c: number, v: Value, s?: Style): void {
    (this.rows[r] ??= new Map()).set(c, { v, s });
  }
  /** Gộp vùng ô; mọi ô trong vùng mang cùng kiểu để viền bao trọn khối */
  box(rg: Range, v: Value, s?: Style): void {
    const [r1, c1, r2, c2] = rg;
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) this.set(r, c, r === r1 && c === c1 ? v : null, s);
    if (r1 !== r2 || c1 !== c2) this.merges.push(rg);
  }
}

// ---------------------------------------------------------------------------

/** Ký tự không hợp lệ trong XML 1.0 bị bỏ đi; & < > " được escape */
export const xml = (s: string) => String(s)
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const argb = (c: string) => 'FF' + c.replace('#', '').toUpperCase();
const colName = (c: number): string => (c >= 26 ? colName(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + (c % 26));
export const ref = (r: number, c: number) => colName(c) + (r + 1);
const rangeRef = ([r1, c1, r2, c2]: Range) => `${ref(r1, c1)}:${ref(r2, c2)}`;
const absRef = ([r1, c1, r2, c2]: Range) => `$${colName(c1)}$${r1 + 1}:$${colName(c2)}$${r2 + 1}`;

/** Bảng tra không trùng lặp: trả về chỉ số của phần tử (theo khóa JSON) */
class Pool<T> {
  items: T[] = [];
  private idx = new Map<string, number>();
  constructor(init: T[] = []) { init.forEach(x => this.add(x)); }
  add(x: T): number {
    const k = JSON.stringify(x);
    let i = this.idx.get(k);
    if (i === undefined) { i = this.items.length; this.items.push(x); this.idx.set(k, i); }
    return i;
  }
}

const fontXml = (f: Font) =>
  `<font>${f.b ? '<b/>' : ''}${f.i ? '<i/>' : ''}<sz val="${f.sz ?? 10}"/><color rgb="${argb(f.color ?? '#10162f')}"/><name val="${FONT}"/><family val="2"/></font>`;
const runPr = (f: Font) =>
  `<rPr>${f.b ? '<b/>' : ''}${f.i ? '<i/>' : ''}<sz val="${f.sz ?? 10}"/><color rgb="${argb(f.color ?? '#10162f')}"/><rFont val="${FONT}"/><family val="2"/></rPr>`;
const edge = (tag: string, e?: Edge) => (e ? `<${tag} style="${e.style}"><color rgb="${argb(e.color)}"/></${tag}>` : `<${tag}/>`);
const tText = (t: string) => `<t xml:space="preserve">${xml(t)}</t>`;

function stylesXml(fonts: Font[], fills: string[], borders: NonNullable<Style['border']>[], xfs: Style[], fid: (s: Style) => number[]): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<fonts count="${fonts.length}">${fonts.map(fontXml).join('')}</fonts>` +
    `<fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
    fills.map(c => `<fill><patternFill patternType="solid"><fgColor rgb="${argb(c)}"/><bgColor indexed="64"/></patternFill></fill>`).join('') + '</fills>' +
    `<borders count="${borders.length}">${borders.map(b => `<border>${edge('left', b.l)}${edge('right', b.r)}${edge('top', b.t)}${edge('bottom', b.b)}<diagonal/></border>`).join('')}</borders>` +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="${xfs.length}">${xfs.map(s => {
      const [fo, fi, bo] = fid(s);
      const al = s.h || s.v || s.wrap || s.indent
        ? `<alignment${s.h ? ` horizontal="${s.h}"` : ''}${s.v ? ` vertical="${s.v}"` : ''}${s.wrap ? ' wrapText="1"' : ''}${s.indent ? ` indent="${s.indent}"` : ''}/>` : '';
      return `<xf numFmtId="0" fontId="${fo}" fillId="${fi}" borderId="${bo}" xfId="0"${fo ? ' applyFont="1"' : ''}${fi ? ' applyFill="1"' : ''}${bo ? ' applyBorder="1"' : ''}${al ? ' applyAlignment="1">' + al + '</xf>' : '/>'}`;
    }).join('')}</cellXfs>` +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';
}

function sheetXml(sh: Sheet, xf: (s?: Style) => number, str: (v: string | Run[]) => number, first: boolean): string {
  let maxC = 0;
  sh.rows.forEach(m => m?.forEach((_, c) => { maxC = Math.max(maxC, c); }));
  const maxR = Math.max(sh.rows.length, sh.heights.length, 1) - 1;
  const fz = sh.freeze;
  const pane = fz && (fz.r || fz.c)
    ? (() => {
      const p = fz.r && fz.c ? 'bottomRight' : fz.r ? 'bottomLeft' : 'topRight';
      return `<pane${fz.c ? ` xSplit="${fz.c}"` : ''}${fz.r ? ` ySplit="${fz.r}"` : ''} topLeftCell="${ref(fz.r, fz.c)}" activePane="${p}" state="frozen"/><selection pane="${p}" activeCell="${ref(fz.r, fz.c)}" sqref="${ref(fz.r, fz.c)}"/>`;
    })() : '';
  const rowsXml: string[] = [];
  for (let r = 0; r <= maxR; r++) {
    const m = sh.rows[r], h = sh.heights[r];
    if (!m?.size && !h) continue;
    const cells = [...(m ?? new Map<number, Cell>()).entries()].sort((a, b) => a[0] - b[0]).map(([c, cell]) => {
      const s = xf(cell.s), at = `r="${ref(r, c)}"${s ? ` s="${s}"` : ''}`;
      const v = cell.v;
      if (v === null || v === '' || (Array.isArray(v) && !v.length)) return `<c ${at}/>`;
      if (typeof v === 'number') return Number.isFinite(v) ? `<c ${at}><v>${v}</v></c>` : `<c ${at}/>`;
      return `<c ${at} t="s"><v>${str(v)}</v></c>`;
    }).join('');
    rowsXml.push(`<row r="${r + 1}"${h ? ` ht="${Math.round(h * 4) / 4}" customHeight="1"` : ''}>${cells}</row>`);
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    (sh.fit ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : '') +
    `<dimension ref="A1:${ref(maxR, maxC)}"/>` +
    `<sheetViews><sheetView workbookViewId="0"${sh.grid ? '' : ' showGridLines="0"'}${first ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews>` +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    (sh.cols.length ? `<cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${(w + 0.7).toFixed(2)}" customWidth="1"/>`).join('')}</cols>` : '') +
    `<sheetData>${rowsXml.join('')}</sheetData>` +
    (sh.filter ? `<autoFilter ref="${rangeRef(sh.filter)}"/>` : '') +
    (sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${rangeRef(m)}"/>`).join('')}</mergeCells>` : '') +
    '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9"${sh.landscape ? ' orientation="landscape"' : ''}${sh.fit ? ` fitToWidth="1" fitToHeight="${sh.onePage ? 1 : 0}"` : ''}/>` +
    '</worksheet>';
}

/** Tên sheet hợp lệ: bỏ : \ / ? * [ ], tối đa 31 ký tự, không trùng */
function sheetNames(sheets: Sheet[]): string[] {
  const used = new Set<string>();
  return sheets.map((s, i) => {
    let n = s.name.replace(/[:\\/?*[\]]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || 'Sheet' + (i + 1);
    for (let k = 2; used.has(n.toLowerCase()); k++) n = n.slice(0, 31 - String(k).length - 1) + ' ' + k;
    used.add(n.toLowerCase());
    return n;
  });
}

export function writeXlsx(sheets: Sheet[], title = ''): Uint8Array<ArrayBuffer> {
  const fonts = new Pool<Font>([{}]), fills = new Pool<string>(), borders = new Pool<NonNullable<Style['border']>>([{}]), xfs = new Pool<Style>([{}]);
  const fid = (s: Style) => [fonts.add(s.font ?? {}), s.fill ? fills.add(s.fill.toLowerCase()) + 2 : 0, borders.add(s.border ?? {})];
  const xf = (s?: Style) => { if (!s) return 0; fid(s); return xfs.add(s); };
  const strs = new Pool<string | Run[]>();
  const names = sheetNames(sheets);
  const sheetFiles = sheets.map((sh, i) => sheetXml(sh, xf, v => strs.add(v), i === 0));
  const n = sheets.length;
  const defined = sheets.map((sh, i) => sh.filter
    ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${names[i].replace(/'/g, "''")}'!${absRef(sh.filter)}`)}</definedName>` : '').join('');
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const files: [string, string][] = [
    ['[Content_Types].xml', X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
    ['_rels/.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
    ['docProps/core.xml', X + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      `<dc:title>${xml(title)}</dc:title><dc:creator>tkb-tu-chon</dc:creator></cp:coreProperties>`],
    ['xl/workbook.xml', X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<bookViews><workbookView activeTab="0"/></bookViews>' +
      `<sheets>${names.map((nm, i) => `<sheet name="${xml(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
      (defined ? `<definedNames>${defined}</definedNames>` : '') + '</workbook>'],
    ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `<Relationship Id="rId${n + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ...sheetFiles.map((x, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, x]),
    ['xl/styles.xml', stylesXml(fonts.items, fills.items, borders.items, xfs.items, fid)],
    ['xl/sharedStrings.xml', X + `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strs.items.length}" uniqueCount="${strs.items.length}">` +
      strs.items.map(v => typeof v === 'string' ? `<si>${tText(v)}</si>` : `<si>${v.map(r => `<r>${runPr(r)}${tText(r.t)}</r>`).join('')}</si>`).join('') + '</sst>'],
  ];
  return zip(files);
}

// ---------------------------------------------------------------------------
// Zip tối giản (phương thức "store"), đủ cho Excel, LibreOffice, Numbers, Google Sheets.

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), local: Uint8Array[] = [], central: Uint8Array[] = [];
  const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 01/01/2026, 00:00
  let off = 0;
  for (const [name, text] of files) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, 0, true); h.setUint16(12, DATE, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    local.push(new Uint8Array(h.buffer), nm, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, 0, true); c.setUint16(14, DATE, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nm);
    off += 30 + nm.length + data.length;
  }
  const cSize = central.reduce((n, b) => n + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cSize, true); e.setUint32(16, off, true);
  const parts = [...local, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0));
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

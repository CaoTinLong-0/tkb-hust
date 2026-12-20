// Mở file TKB: chọn file, kéo thả, nạp lại file đã lưu. Đọc trong Web Worker, có thanh tiến độ.
import { parseFile, type Job } from '../data/load';
import { buildCourses } from '../data/model';
import type { ColKey, ParseResult } from '../data/parse';
import { loadFile, saveFile } from '../store';
import { ctx } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';

const COL_LABEL: Partial<Record<ColKey, string>> = {
  id: 'Mã lớp', kem: 'Mã lớp kèm', hp: 'Mã HP', name: 'Tên HP', time: 'Thời gian', day: 'Thứ', weeks: 'Tuần',
  kip: 'Kíp', type: 'Loại lớp', prog: 'Mã QL',
};

let job: Job | null = null;
let onLoaded = () => {};

function progress(fraction: number | null, stage = ''): void {
  const bar = $<HTMLProgressElement>('loadBar');
  bar.hidden = fraction === null;
  if (fraction !== null) {
    bar.value = fraction;
    bar.textContent = Math.round(fraction * 100) + '%';
    $('fileInfo').textContent = `${stage}… ${Math.round(fraction * 100)}%`;
  }
}

/** Báo các sheet bị bỏ qua, các cột phải đoán, số dòng trùng. Tên sheet đến từ file nên phải escape. */
function report(res: ParseResult): string {
  const out: string[] = [];
  const skipped = res.sheets.filter(s => !s.used);
  if (skipped.length) {
    out.push(`<div>Bỏ qua ${skipped.length}/${res.sheetsTotal} sheet không có bảng lớp: ${skipped.map(s => '«' + esc(s.name) + '»').join(', ')}.</div>`);
  }
  for (const s of res.sheets) {
    if (!s.used || !s.guessed.length) continue;
    out.push(`<div>Sheet «${esc(s.name)}»: không nhận ra tên cột ${s.guessed.map(k => esc(COL_LABEL[k] || k)).join(', ')}; đã đoán theo nội dung, hãy kiểm tra lại.</div>`);
  }
  const dup = res.sheets.reduce((n, s) => n + s.duplicates, 0);
  if (dup) out.push(`<div>Đã bỏ ${dup.toLocaleString('vi')} dòng trùng y hệt.</div>`);
  return out.join('');
}

export async function loadBuffer(buf: Uint8Array, name: string, store = true): Promise<void> {
  job?.cancel();
  $('fileName').textContent = name;
  progress(0, 'Đang mở file');
  const current = (job = parseFile(buf, name, progress));
  try {
    const res = await current.promise;
    if (!res.classes.size) {
      throw new Error('Không tìm thấy bảng lớp nào (cần các cột Mã_lớp, Mã_HP, Thứ, Thời_gian…).' +
        (res.sheetsTotal ? ` Đã thử ${res.sheetsTotal} sheet.` : ''));
    }
    ctx.data = { classes: res.classes, courses: buildCourses(res.classes) };
    ctx.state.fileName = name;
    $('fileInfo').textContent = `${res.classes.size.toLocaleString('vi')} lớp, ${ctx.data.courses.size.toLocaleString('vi')} học phần · bấm để đổi file`;
    say(report(res), true);
    if (store) void saveFile({ name, buf });
    onLoaded();
  } catch (e) {
    if (e instanceof Error && e.message === 'cancelled') return;
    $('fileName').textContent = 'Chọn file TKB (.xlsx, .xls, .csv)';
    $('fileInfo').textContent = 'hoặc kéo thả file vào đây';
    say('Không đọc được file: ' + (e instanceof Error ? e.message : String(e)));
  } finally {
    if (job === current) { job = null; progress(null); }
  }
}

export function initFile(loaded: () => void): void {
  onLoaded = loaded;
  const input = $<HTMLInputElement>('fileInput');
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    if (!f) return;
    void loadBuffer(new Uint8Array(await f.arrayBuffer()), f.name);
    input.value = '';
  });
  const dz = $('dropZone');
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', async e => {
    e.preventDefault();
    dz.classList.remove('over');
    const f = e.dataTransfer?.files[0];
    if (f) void loadBuffer(new Uint8Array(await f.arrayBuffer()), f.name);
  });
  // nạp lại file đã mở lần trước
  void loadFile().then(f => { if (f?.buf) void loadBuffer(new Uint8Array(f.buf), f.name, false); });
}

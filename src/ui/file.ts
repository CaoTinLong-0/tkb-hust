// Mở file TKB: chọn file, kéo thả, nạp lại file đã lưu.
import { buildCourses } from '../data/model';
import { parseSheets } from '../data/parse';
import { readWorkbook } from '../data/workbook';
import { loadFile, saveFile } from '../store';
import { ctx } from './ctx';
import { $ } from './dom';
import { say } from './msg';

export async function loadBuffer(buf: Uint8Array, name: string, store = true): Promise<void> {
  $('fileName').textContent = 'Đang đọc ' + name + '…';
  await new Promise(r => setTimeout(r, 20));
  try {
    const sheets = readWorkbook(buf, name);
    const res = parseSheets(sheets.map(s => s.rows));
    if (!res.classes.size) throw new Error('Không tìm thấy bảng lớp nào (cần các cột Mã_lớp, Mã_HP, Thứ, Thời_gian…).');
    ctx.data = { classes: res.classes, courses: buildCourses(res.classes) };
    ctx.state.fileName = name;
    $('fileName').textContent = name;
    $('fileInfo').textContent = `${res.classes.size.toLocaleString('vi')} lớp, ${ctx.data.courses.size.toLocaleString('vi')} học phần · bấm để đổi file`;
    if (res.sheetsUsed < res.sheetsTotal) say(`Đã đọc ${res.sheetsUsed}/${res.sheetsTotal} sheet; các sheet còn lại không có bảng lớp nên bỏ qua.`);
    else say('');
    if (store) void saveFile({ name, buf });
    onLoaded();
  } catch (e) {
    $('fileName').textContent = 'Chọn file TKB (.xlsx)';
    say('Không đọc được file: ' + (e instanceof Error ? e.message : String(e)));
  }
}

let onLoaded = () => {};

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

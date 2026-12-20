// Dán / chọn / kéo thả ảnh chụp danh sách môn -> nhận chữ -> tách mã học phần -> chọn rồi thêm.
import { extractCodes } from '../data/codes';
import { recognize } from '../ocr/ocr';
import { addCodes } from './courses';
import { ctx } from './ctx';
import { $, esc } from './dom';

let busy = false;

const box = () => $('ocrBox');

function status(text: string, fraction?: number): void {
  box().hidden = false;
  box().innerHTML = `<div class="ocr-status"><b>Đọc mã từ ảnh</b><span>${esc(text)}${fraction != null ? ' · ' + Math.round(fraction * 100) + '%' : ''}</span></div>
    ${fraction != null ? `<progress class="load" max="1" value="${fraction}"></progress>` : ''}`;
}

function nameOf(code: string): string {
  if (!ctx.data) return '';
  for (const co of ctx.data.courses.values()) if (co.hp === code) return co.name;
  return '';
}

function showResult(found: string[], unknown: string[]): void {
  const hasData = !!ctx.data;
  const added = new Set(ctx.state.courses.map(k => k.split('|')[0]));
  if (!found.length && !unknown.length) {
    box().innerHTML = `<div class="ocr-status"><b>Đọc mã từ ảnh</b><span>Không thấy mã học phần nào trong ảnh. Thử chụp rõ hơn hoặc phóng to vùng có mã.</span></div>
      <div class="row"><button type="button" class="small ghost" data-ocr="close">Đóng</button></div>`;
    return;
  }
  box().innerHTML = `<div class="ocr-status"><b>Tìm thấy ${found.length} mã học phần</b><span>${hasData ? 'Bỏ chọn mã không cần rồi bấm Thêm.' : 'Mở file TKB để thêm các môn này.'}</span></div>
    <div class="chips">${found.map(c => `<label class="chip ${added.has(c) ? 'done' : ''}"><input type="checkbox" value="${esc(c)}" ${added.has(c) ? 'disabled' : 'checked'}><b>${esc(c)}</b>${nameOf(c) ? `<span>${esc(nameOf(c))}</span>` : ''}${added.has(c) ? '<span>đã có</span>' : ''}</label>`).join('')}</div>
    ${unknown.length ? `<p class="ocr-miss">Không có trong file TKB: ${unknown.map(esc).join(', ')}</p>` : ''}
    <div class="row">
      <button type="button" class="primary small" data-ocr="add" ${hasData ? '' : 'disabled'}>Thêm các môn đã chọn</button>
      <button type="button" class="small ghost" data-ocr="close">Đóng</button>
    </div>`;
}

export async function readImage(img: Blob): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    status('Đang tải bộ nhận chữ', 0);
    const text = await recognize(img, (f, s) => status(s, f));
    if (import.meta.env.DEV) (window as unknown as { __ocrText: string }).__ocrText = text; // để gỡ lỗi
    const known = ctx.data ? new Set([...ctx.data.courses.values()].map(c => c.hp)) : undefined;
    const { found, unknown } = extractCodes(text, known);
    showResult(found, unknown);
    // chưa mở file: để sẵn các mã vào ô nhập
    if (!ctx.data && found.length) $<HTMLInputElement>('codeInput').value = found.join(' ');
  } catch (e) {
    box().innerHTML = `<div class="ocr-status"><b>Không đọc được ảnh</b><span>${esc(e instanceof Error ? e.message : String(e))}</span></div>
      <div class="row"><button type="button" class="small ghost" data-ocr="close">Đóng</button></div>`;
  } finally {
    busy = false;
  }
}

const imageOf = (items: DataTransferItemList | FileList | undefined | null): File | null => {
  if (!items) return null;
  for (const it of Array.from(items as ArrayLike<DataTransferItem | File>)) {
    const f = it instanceof File ? it : it.kind === 'file' ? it.getAsFile() : null;
    if (f && f.type.startsWith('image/')) return f;
  }
  return null;
};

export function initOcr(): void {
  // Ctrl+V / Cmd+V ảnh ở bất kỳ đâu trên trang
  document.addEventListener('paste', e => {
    const img = imageOf(e.clipboardData?.items);
    if (!img) return;
    e.preventDefault();
    void readImage(img);
  });
  const input = $<HTMLInputElement>('imgInput');
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    if (f) void readImage(f);
    input.value = '';
  });
  const form = $('addForm');
  form.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); form.classList.add('over'); } });
  form.addEventListener('dragleave', () => form.classList.remove('over'));
  form.addEventListener('drop', e => {
    const img = imageOf(e.dataTransfer?.files);
    form.classList.remove('over');
    if (!img) return;
    e.preventDefault();
    void readImage(img);
  });
  box().addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-ocr]');
    if (!b) return;
    if (b.dataset.ocr === 'add') {
      const codes = [...box().querySelectorAll<HTMLInputElement>('input:checked')].map(i => i.value);
      if (codes.length) addCodes(codes);
    }
    box().hidden = true;
    box().innerHTML = '';
  });
}

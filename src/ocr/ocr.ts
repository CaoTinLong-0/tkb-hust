// Nhận chữ trong ảnh bằng Tesseract.js, chạy hoàn toàn trong trình duyệt (ảnh không gửi đi đâu).
// Thư viện và dữ liệu (~15 MB) chỉ tải ở lần dùng đầu tiên, sau đó trình duyệt lưu lại.
import type { Worker as OcrWorker } from 'tesseract.js';

export type OcrProgress = (fraction: number, status: string) => void;

let workerP: Promise<OcrWorker> | null = null;
let report: OcrProgress = () => {};
let psm: typeof import('tesseract.js').PSM;

const STATUS: Record<string, string> = {
  'loading tesseract core': 'Đang tải bộ nhận chữ',
  'initializing tesseract': 'Đang khởi động bộ nhận chữ',
  'loading language traineddata': 'Đang tải dữ liệu chữ',
  'loading language traineddata (from cache)': 'Đang tải dữ liệu chữ',
  'initializing api': 'Đang khởi động bộ nhận chữ',
  'recognizing text': 'Đang đọc chữ trong ảnh',
};

const asset = (p: string) => new URL(import.meta.env.BASE_URL + 'ocr/' + p, location.href).href;

function getWorker(): Promise<OcrWorker> {
  workerP ??= import('tesseract.js').then(async ({ createWorker, OEM, PSM }) => {
    const w = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: asset('worker.min.js'),
      corePath: asset('core'),
      langPath: asset('lang'),
      workerBlobURL: false,
      logger: m => report(m.progress ?? 0, STATUS[m.status] || 'Đang xử lý'),
    });
    psm = PSM;
    return w;
  }).catch(e => { workerP = null; throw e; });
  return workerP;
}

/** Phóng to ảnh chụp màn hình nhỏ và chuyển xám để nhận chữ chính xác hơn. */
async function prepare(img: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(img);
  const scale = Math.min(3, Math.max(1, 1800 / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.filter = 'grayscale(1) contrast(1.2)';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

/**
 * Đọc chữ 2 lượt rồi gộp: lượt 1 coi ảnh là một khối chữ (đọc bảng/danh sách gọn gàng tốt nhất),
 * lượt 2 tìm chữ rải rác khắp ảnh (ảnh chụp trang web, bố cục lộn xộn).
 */
export async function recognize(img: Blob, onProgress: OcrProgress): Promise<string> {
  onProgress(0, 'Đang tải bộ nhận chữ');
  report = onProgress;
  const [w, canvas] = await Promise.all([getWorker(), prepare(img)]);
  const texts: string[] = [];
  const passes = [psm.SINGLE_BLOCK, psm.SPARSE_TEXT];
  for (let i = 0; i < passes.length; i++) {
    report = (f, s) => onProgress((i + f) / passes.length, s);
    await w.setParameters({ tessedit_pageseg_mode: passes[i] });
    texts.push((await w.recognize(canvas)).data.text);
  }
  return texts.join('\n');
}

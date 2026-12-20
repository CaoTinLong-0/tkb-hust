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

/**
 * Chuẩn bị ảnh cho bộ nhận chữ: phóng to ảnh nhỏ, chuyển xám, kéo giãn tương phản,
 * và đảo màu ảnh chụp chế độ tối (chữ sáng trên nền tối) vì Tesseract đọc tốt nhất chữ tối trên nền sáng.
 * Xử lý từng điểm ảnh để kết quả như nhau trên mọi trình duyệt.
 */
async function prepare(img: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(img);
  const scale = Math.min(3, Math.max(1, 1800 / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height); // ảnh PNG trong suốt
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();

  const im = g.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  const n = d.length / 4;
  const gray = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const v = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
    gray[j] = v; hist[v]++;
  }
  // màu nền = độ sáng phổ biến nhất; nền tối (ảnh chụp chế độ tối) thì đảo màu
  let bg = 0;
  for (let v = 1; v < 256; v++) if (hist[v] > hist[bg]) bg = v;
  const dark = bg < 128;
  if (dark) { bg = 255 - bg; hist.reverse(); for (let j = 0; j < n; j++) gray[j] = 255 - gray[j]; }
  // mực = vùng tối nhất có đủ điểm ảnh (bỏ nhiễu lẻ tẻ)
  let ink = 0, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.0005) { ink = v; break; } }
  // kéo giãn: nền -> trắng, mực -> đen
  const span = Math.max(16, bg - ink);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const v = ((gray[j] - ink) * 255) / span;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  if (import.meta.env.DEV) Object.assign(window, { __ocrDark: dark, __ocrCanvas: c, __ocrStat: { bg, ink, w: c.width, h: c.height } }); // để gỡ lỗi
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

import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// Tự lưu trữ Tesseract.js (nhận chữ trong ảnh) để không phụ thuộc CDN: chép từ node_modules vào public/ocr.
// Chỉ bản LSTM (đủ dùng, nhẹ nhất) và dữ liệu tiếng Anh. Trình duyệt chỉ tải khi người dùng dán ảnh.
const OCR_FILES: [string, string][] = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'core/tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'core/tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz'],
];
for (const [from, to] of OCR_FILES) {
  const src = resolve('node_modules', from), dst = resolve('public/ocr', to);
  if (!existsSync(src)) continue;
  if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue;
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
}

export default defineConfig({
  // đường dẫn tương đối để chạy được trên GitHub Pages (username.github.io/<repo>/)
  base: './',
  worker: { format: 'es' },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});

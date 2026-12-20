# Tự chọn thời khóa biểu HUST

Trang web tĩnh để xếp thời khóa biểu từ file TKB Excel của ĐHBK Hà Nội, cho phép **tự bấm chọn từng lớp**
thay vì chỉ để máy tự xếp. Lịch tuần luôn nằm trong khung nhìn khi cuộn danh sách lớp.

## Chạy

```bash
npm install
npm run dev        # mở http://localhost:5173
npm run build      # xuất ra dist/ (đưa lên GitHub Pages / Netlify)
```

## Kiểm tra

```bash
npm run fixtures   # sinh file TKB giả vào test/fixtures/out/
npm test           # unit test (vitest)
npm run test:e2e   # e2e (Playwright, cần `npx playwright install chromium` lần đầu)
```

File TKB thật của trường **không** đưa lên repo (`*.xlsx`, `*.xls` đã nằm trong `.gitignore`).

## Cấu trúc

- `src/data/parse.ts` – đọc bảng lớp từ các sheet (dò dòng tiêu đề, tên cột, giờ, tuần).
- `src/data/model.ts` – kiểu dữ liệu, gom học phần, ghép lớp LT–BT thành phương án.
- `src/data/workbook.ts`, `worker.ts`, `load.ts` – đọc .xlsx/.xls/.csv bằng SheetJS trong Web Worker, có tiến độ.
- `src/data/codes.ts`, `src/ocr/ocr.ts`, `src/ui/ocr.ts` – dán ảnh để lấy mã học phần (Tesseract.js, chạy trong trình duyệt).
- `src/engine/conflict.ts`, `src/engine/auto.ts` – kiểm tra trùng, tự xếp.
- `src/store.ts` – trạng thái, lưu localStorage / IndexedDB.
- `src/ui/` – giao diện (danh sách môn, lưới tuần, công cụ).
- `legacy/` – bản HTML/JS thuần ban đầu, giữ làm chuẩn so sánh hành vi (`test/legacy.test.ts`).
- `PLAN.md` – kế hoạch theo giai đoạn.

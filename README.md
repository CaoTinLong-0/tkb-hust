# Tự chọn thời khóa biểu HUST

Trang web tĩnh để xếp thời khóa biểu từ file TKB Excel của ĐHBK Hà Nội. Bạn **tự bấm chọn từng lớp**,
rê chuột để xem trước trên lịch, và chỉ nhờ máy tự xếp khi muốn. Mọi thứ chạy trong trình duyệt:
file TKB không được gửi đi đâu cả.

**Dùng ngay:** https://caotinlong-0.github.io/tkb-hust/ · [Góp ý, báo lỗi](https://github.com/CaoTinLong-0/tkb-hust/issues/new?template=gop-y.yml)

![Chọn lớp, xem trước trên lịch](docs/img/chon-lop.png)

## Cách dùng

1. **Mở file TKB** (.xlsx, .xls hoặc .csv) tải từ trang của trường. Kéo thả hoặc bấm vào ô chọn file.
   Lần sau mở trang, file được nhớ sẵn.
2. **Chọn chương trình** (CT CHUẨN, ELITECH…) và **khóa của bạn** (K69, K70…) để ẩn lớp dành cho khóa khác.
3. **Thêm học phần**: gõ mã (`IT3100 MI1114`, nhiều mã một lần) hoặc gõ tên không dấu (`giai tich`) rồi chọn
   trong gợi ý. Có thể **dán ảnh chụp** danh sách môn (Ctrl/⌘ + V) để lấy mã tự động.
4. **Chọn lớp**: bấm "Chọn lớp" ở từng môn. Mỗi môn có các phần chọn riêng: lớp lý thuyết, **lớp bài tập**
   (chỉ hiện lớp kèm đúng lớp lý thuyết đã chọn; chọn bài tập trước thì tự chọn lý thuyết đi kèm) và lớp thí nghiệm.
   - Rê chuột (điện thoại: chạm giữ) lên một lớp để xem trước bằng khối nét đứt; viền đỏ là trùng lịch.
   - Lớp trùng ghi rõ trùng môn nào, buổi nào. Nhãn vàng "Sát giờ" là hai buổi liền nhau ở hai khu nhà khác nhau.
   - Sắp xếp theo mã / thứ-giờ / còn nhiều chỗ; lọc ẩn lớp trùng, lớp đầy, lớp vướng giờ bận, theo thứ.
   - Bấm "🔓 Khóa" để giữ một lớp khi tự xếp hoặc "Bỏ chọn tất cả".
   - **Giờ bận**: mở "Giờ bận và tùy chọn tự xếp" để nghỉ cả buổi (sáng / chiều) hoặc thêm khung giờ không muốn học,
     vd T3, T5 từ 15:00 đến 17:30. Lịch tô xám các giờ này; lớp lấn vào dù chỉ vài phút cũng tính là vướng.
     Lớp đã chọn mà rơi vào giờ bận thì được gạch chéo, viền vàng trên lịch và cảnh báo ở môn đó.
5. **Tự xếp lớp còn trống** (tùy chọn): máy tìm nhiều phương án không trùng, chấm điểm theo tiêu chí bạn chọn
   (ít ngày lên trường, ít giờ trống, tránh tiết 1, tránh buổi tối). Bấm Trước / Sau để duyệt, "Áp dụng" để dùng.
   Nếu không xếp được, trang chỉ ra môn bị chặn và lớp gây chặn.

   ![Tự xếp, chế độ tối](docs/img/tu-xep-toi.png)

6. **Nhiều phương án** A, B, C…: nhân bản để thử, đổi tên, bấm "So sánh" để xem nhanh tín chỉ, số ngày lên trường, giờ trống.
7. **Chia sẻ và xuất**:
   - "Chia sẻ link": sao chép link có danh sách mã lớp (`#c=160001.160003…`); người nhận mở cùng file TKB là thấy.
   - "Sao chép mã lớp" để dán khi đăng ký.
   - "Xuất": lịch `.ics` (nhập ngày thứ Hai của tuần 1; nhập vào Google Calendar qua Cài đặt → Nhập),
     ảnh PNG, hoặc in.

Trên điện thoại, lịch chiếm màn hình; danh sách môn là ngăn kéo kéo từ dưới lên.

<p>
  <img src="docs/img/dien-thoai.png" alt="Điện thoại: lịch" width="260">
  <img src="docs/img/dien-thoai-mo.png" alt="Điện thoại: ngăn kéo chọn lớp" width="260">
</p>

Phím tắt: `/` vào ô thêm môn, `Esc` thu gọn mọi môn, `↑ ↓ Enter` chọn gợi ý, Tab + Enter trên một buổi học
của lịch để mở môn đó.

> Chỉ để tham khảo. Luôn kiểm tra lại lớp trên trang đăng ký chính thức của trường.

## Chạy

```bash
npm install
npm run dev        # mở http://localhost:5173
npm run build      # xuất ra dist/ (đưa lên GitHub Pages / Netlify)
```

`.github/workflows/deploy.yml` chạy test rồi đưa `dist/` lên GitHub Pages mỗi lần push lên `main`.

## Kiểm tra

```bash
npm run fixtures   # sinh file TKB giả vào test/fixtures/out/
npm test           # unit test (vitest)
npm run test:e2e   # e2e (Playwright, cần `npx playwright install chromium` lần đầu)
```

File TKB thật của trường **không** đưa lên repo (`*.xlsx`, `*.xls` đã nằm trong `.gitignore`).
Ảnh trong `docs/img/` chụp từ dữ liệu giả của fixture.

## Cấu trúc

- `src/data/parse.ts`: đọc bảng lớp từ các sheet (dò dòng tiêu đề, tên cột, giờ, tuần).
- `src/data/model.ts`: kiểu dữ liệu, gom học phần; lớp lý thuyết / bài tập kèm / thí nghiệm là các phần chọn riêng.
- `src/data/workbook.ts`, `worker.ts`, `load.ts`: đọc .xlsx/.xls/.csv bằng SheetJS trong Web Worker, có tiến độ.
- `src/data/codes.ts`, `src/ocr/ocr.ts`, `src/ui/ocr.ts`: dán ảnh để lấy mã học phần (Tesseract.js, chạy trong trình duyệt).
- `src/engine/conflict.ts`: kiểm tra trùng chi tiết, cảnh báo sát giờ khác khu nhà.
- `src/engine/busy.ts`: giờ bận (nghỉ cả buổi, khung giờ tự đặt).
- `src/engine/pick.ts`: gợi ý học phần, sắp xếp / lọc phương án.
- `src/engine/search.ts`, `search.worker.ts`, `run-search.ts`: tự xếp nhiều phương án có chấm điểm, chạy trong Web Worker.
- `src/export/`: nhiều phương án, link chia sẻ, lịch .ics, ảnh PNG.
- `src/store.ts`: trạng thái, lưu localStorage / IndexedDB.
- `src/ui/`: giao diện (danh sách môn, lưới tuần, tự xếp, phương án, chia sẻ, ngăn kéo điện thoại).

© 2026 CTL. Dự án cá nhân, không phải trang chính thức của trường.

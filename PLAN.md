# Kế hoạch: Web tự chọn thời khóa biểu HUST

Mục tiêu: một trang web tĩnh, tương tự https://hungitb.github.io/tkb-hust/ (đọc file TKB Excel của
trường, thêm môn, xếp lịch), nhưng trọng tâm là **người dùng tự chọn từng lớp**, có xem trước,
báo trùng, và tự xếp chỉ là công cụ phụ cho các môn chưa chọn.

Thư mục này đã có bản chạy được (`index.html`, `core.js`, `app.js`, `style.css`). Kế hoạch dưới đây
nâng nó thành project có cấu trúc, có test, rồi bổ sung tính năng. Làm **lần lượt từng giai đoạn**,
mỗi giai đoạn xong phải qua hết tiêu chí kiểm tra rồi mới commit và sang giai đoạn sau.

---

## Giai đoạn 0. Dựng project

- Vite + TypeScript (vanilla, không framework), `vitest` cho unit test, `@playwright/test` cho e2e.
- SheetJS cài qua npm (`xlsx`), không tải từ CDN.
- Cấu trúc:
  ```
  src/
    data/parse.ts        đọc workbook -> danh sách lớp
    data/model.ts        kiểu dữ liệu, gom học phần, lớp LT / BT kèm / TN
    engine/conflict.ts   kiểm tra trùng
    engine/auto.ts       tự xếp
    ui/…                 các phần giao diện
    store.ts             trạng thái + lưu trữ
    main.ts
  test/fixtures/         file xlsx mẫu (tạo bằng script, KHÔNG commit file thật của trường)
  e2e/
  ```
- Chuyển logic trong `core.js` sang `src/data` và `src/engine`, giữ nguyên hành vi.
- Script `npm run fixtures` sinh các file xlsx mẫu (dùng SheetJS ghi file) cho test.
- GitHub Actions: chạy `npm test`, build, deploy lên GitHub Pages.

**Kiểm tra:** `npm run dev` mở được trang và chạy y như bản hiện tại; `npm test`, `npm run build` xanh.

## Giai đoạn 1. Đọc file TKB chắc chắn

Định dạng file của trường: có vài dòng tiêu đề phía trên, rồi một dòng tên cột, mỗi dòng là **một buổi học**
(một lớp có thể nhiều dòng). Các cột thường gặp:
`Kỳ, Trường_Viện_Khoa, Mã_lớp, Mã_lớp_kèm, Mã_HP, Tên_HP, Tên_HP_Tiếng_Anh, Khối_lượng, Ghi_chú, Buổi_số,
Thứ, Thời_gian, BĐ, KT, Kíp, Tuần, Phòng, Cần_TN, SLĐK, SL_Max, Trạng_thái, Loại_lớp, Đợt_mở, Mã_QL`.

- Dò dòng tiêu đề trong 30 dòng đầu của **mọi sheet**, so tên cột sau khi bỏ dấu, viết thường, bỏ ký tự đặc biệt,
  có bảng tên thay thế (xem `ALIAS` trong `core.js`). Sheet không dò được thì bỏ qua và báo cho người dùng.
- Khi tên cột không khớp, đoán cột theo nội dung (ví dụ cột toàn số 6 chữ số là mã lớp) giống trang gốc.
- `Thời_gian` dạng `0645-0910`; nếu trống thì tính từ `Kíp` + tiết `BĐ`/`KT` (sáng, chiều **và tối**).
- `Tuần` dạng `2-9,11-18`; `Thứ` là `2`..`7`, `8`/`CN`.
- Giá trị `NULL` hoặc rỗng coi là không có. Bỏ dòng trùng y hệt.
- Hỗ trợ `.xlsx`, `.xls`, `.csv`. Đọc file trong Web Worker để file vài MB không làm treo trang; có thanh tiến độ.

**Kiểm tra (unit test):** fixture có dòng tiêu đề lệch, 2 sheet (1 sheet rác), cột đổi tên, Thời_gian trống,
lớp buổi tối, tuần lẻ `3,5,7`, lớp CN. Tất cả đọc đúng số lớp, số buổi, giờ, tuần.
Thêm một bước thủ công: người dùng thử với file thật `TKB20262-FULL.xlsx` và so số lớp với trang gốc.

## Bổ sung: lấy mã học phần từ ảnh (đã làm, theo yêu cầu người dùng)

- Dán (Ctrl/⌘+V), chọn hoặc kéo thả ảnh chụp danh sách môn / chương trình đào tạo → nhận chữ bằng Tesseract.js
  ngay trong trình duyệt (ảnh không gửi đi đâu; thư viện tự lưu trữ trong `public/ocr`, chỉ tải khi dùng lần đầu).
- Đọc 2 lượt (khối chữ + chữ rải rác), tách mã bằng `src/data/codes.ts`, sửa lỗi nhận dạng O/0, I/1, S/5, B/8
  khi mã có trong file TKB; hiện danh sách để bỏ chọn rồi thêm.

## Giai đoạn 2. Mô hình học phần và "phương án lớp"

- Học phần xác định bởi `Mã_HP + Mã_QL` (cùng mã có thể mở ở CT CHUẨN, ELITECH, SIE).
- Ghép lớp kèm: lớp có `Mã_lớp_kèm` khác chính nó và trỏ tới lớp tồn tại trong cùng học phần là lớp con.
  Lớp con là lớp bài tập thì thành thành phần "Lớp bài tập" riêng (xem cập nhật bên dưới); lớp TN kèm TN thì ghép
  thành một phương án.
- Lớp thí nghiệm (`Loại_lớp` = TN) đứng riêng là một **thành phần** chọn riêng. Môn chỉ có lớp TN thì coi là lớp chính.
- Nhận biết lớp dành cho sinh viên năm nhất / theo khóa (Ghi_chú chứa `K69`, `K70`…, "toàn trường", "học lại")
  và cho phép lọc như trang gốc.
- Đánh dấu lớp đầy (`SLĐK >= SL_Max`), lớp hủy (`Trạng_thái` chứa "hủy").

**Cập nhật (theo yêu cầu):** lớp bài tập kèm lớp lý thuyết là thành phần riêng "Lớp bài tập" (giống thí nghiệm),
chỉ cho chọn lớp BT kèm đúng lớp LT đã chọn; chọn BT trước thì tự chọn LT đi kèm; LT không có BT thì không bắt chọn BT.
Lựa chọn cũ dạng `LT+BT` được tự tách khi mở file.

**Kiểm tra:** test cho LT có 3 lớp BT kèm ra 1 lớp lý thuyết + 3 lớp bài tập; lớp LT+BT gộp ra 1 phương án; môn có TN ra 2 thành phần.

## Giai đoạn 3. Kiểm tra trùng

- Hai buổi trùng khi cùng thứ, giờ giao nhau **và** có tuần chung (tuần trống coi như mọi tuần).
- API: `clashes(unit, selected)` trả về danh sách môn bị trùng kèm buổi cụ thể.
- Tùy chọn cảnh báo "sát giờ, khác tòa nhà" (hai buổi liền nhau ở hai khu khác nhau) dạng cảnh báo nhẹ.

**Kiểm tra:** test các trường hợp cùng giờ khác tuần (không trùng), chạm mép giờ (không trùng), chồng 5 phút (trùng).

## Giai đoạn 4. Giao diện tự chọn lớp (trọng tâm)

- Cột trái: mở file, chọn chương trình, ô thêm mã (gợi ý theo mã và theo tên, thêm nhiều mã một lúc,
  nhớ "học phần gần đây"), danh sách môn có tổng tín chỉ.
- Mỗi môn mở ra danh sách phương án: mã lớp, loại lớp, lịch từng buổi, tuần, phòng, ĐK/Max, ghi chú.
  - Sắp xếp theo thứ, giờ, độ trống; lọc: ẩn lớp trùng, ẩn lớp đầy, chỉ lớp không rơi vào buổi nghỉ, lọc theo thứ.
  - Rê chuột (hoặc chạm giữ trên điện thoại) → xem trước trên lưới bằng khung nét đứt, trùng thì viền đỏ.
  - Bấm để chọn, bấm lại để bỏ. Có nút **khóa** lớp để tự xếp không đụng vào.
- Lưới tuần bên phải: Thứ 2 → CN, 6:45 → 21:00, các buổi chồng nhau chia làn, buổi trùng gạch sọc đỏ.
  Bấm vào một buổi trên lưới thì mở môn đó ở cột trái.
- Chọn tuần cụ thể để xem lịch tuần đó.
- Thanh trạng thái: số tín chỉ, số môn đã đủ lớp, số chỗ trùng.
- Phím tắt: `/` vào ô thêm mã, `Esc` thu gọn.

**Kiểm tra (e2e Playwright):** mở fixture, thêm 3 môn, chọn tay 2 lớp, rê lên lớp thứ 3 thấy khung xem trước,
chọn lớp trùng thì cả hai môn hiện cảnh báo, tải lại trang vẫn còn nguyên lựa chọn.

## Giai đoạn 5. Tự xếp (phụ trợ)

- Chỉ xếp các thành phần chưa chọn; lớp đã chọn hoặc khóa giữ nguyên.
- Ràng buộc: không trùng, tránh buổi nghỉ, tùy chọn bỏ lớp đầy / lớp hủy.
- Tiêu chí ưu tiên chọn được: ít ngày lên trường nhất, ít tiết trống giữa các buổi, tránh tiết 1, tránh buổi tối.
- Tìm nhiều phương án (backtracking có giới hạn, sắp theo điểm), cho người dùng bấm **Trước/Sau** để duyệt rồi
  "Áp dụng". Chạy trong Web Worker, có nút dừng.
- Khi không xếp được: chỉ ra môn nào bị chặn và bởi lớp nào.

**Kiểm tra:** unit test ra kết quả không trùng với nhiều bộ dữ liệu ngẫu nhiên; trường hợp vô nghiệm báo đúng môn.

## Giai đoạn 6. Lưu, chia sẻ, xuất

- Lưu file TKB đã mở vào IndexedDB, lựa chọn vào localStorage (bọc try/catch).
- Nhiều **phương án** song song (A, B, C…), đổi tên, nhân bản, so sánh nhanh.
- Chia sẻ: mã hóa danh sách mã lớp vào hash URL (`#c=160001.160010.160011`); người nhận mở cùng file TKB là thấy.
- Sao chép mã lớp để đăng ký; xuất ảnh PNG lưới (vẽ canvas); in; xuất `.ics` để thêm vào Google Calendar
  (tính ngày thật từ ngày bắt đầu kỳ do người dùng nhập).

**Kiểm tra:** e2e mở link chia sẻ khôi phục đúng lớp; file `.ics` mở được bằng Google Calendar.

## Giai đoạn 7. Hoàn thiện

- Điện thoại: cột trái thành ngăn kéo, lưới cuộn ngang, nút đủ lớn (44px).
- Chế độ tối, focus nhìn thấy được, aria cho nút chọn lớp.
- Thống kê mở lớp các kỳ (như trang gốc) nếu người dùng mở nhiều file kỳ khác nhau — để sau cùng, không bắt buộc.
- README hướng dẫn sử dụng có ảnh chụp.

## Ngoài phạm vi
- Không gọi API hay đăng nhập hệ thống đăng ký của trường, không tự đăng ký lớp.
- Không đưa file TKB thật của trường lên repo.

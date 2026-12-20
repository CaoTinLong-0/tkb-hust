# Tự chọn thời khóa biểu HUST

Trang web tĩnh (HTML/CSS/JS thuần) để xếp thời khóa biểu từ file TKB Excel của ĐHBK Hà Nội,
cho phép **tự bấm chọn từng lớp** thay vì chỉ để máy tự xếp.

## Chạy
- Mở `index.html` bằng trình duyệt là dùng được (cần mạng để tải thư viện SheetJS từ cdnjs).
- Hoặc đưa cả thư mục lên GitHub Pages / Netlify.

## Tính năng
- Đọc file TKB `.xlsx` của trường (tự dò dòng tiêu đề, bỏ qua sheet không có bảng lớp).
- Lọc theo chương trình (CT CHUẨN, ELITECH, SIE…), thêm nhiều mã học phần một lúc, có gợi ý mã.
- Mỗi môn hiện danh sách lớp: lịch, tuần học, phòng, số đăng ký/tối đa, ghi chú.
  Lớp LT có lớp BT kèm được ghép thành từng cặp; lớp thí nghiệm là mục chọn riêng.
- Rê chuột lên lớp để xem trước trên lịch (khung nét đứt), bấm để chọn, bấm lại để bỏ.
- Báo trùng lịch (có xét tuần học, nên lớp học nửa kỳ đầu và nửa kỳ sau không bị coi là trùng).
- Xem lịch theo từng tuần.
- "Tự xếp lớp còn trống": giữ nguyên lớp đã chọn tay, tìm lớp cho các môn còn lại,
  tránh buổi muốn nghỉ, tùy chọn bỏ qua lớp đầy.
- Sao chép danh sách mã lớp để đăng ký, in thời khóa biểu.
- Tự nhớ file, môn và lựa chọn trong trình duyệt.

## Cấu trúc
- `core.js`: đọc file, gom lớp, kiểm tra trùng, thuật toán tự xếp (không phụ thuộc DOM, chạy được bằng Node).
- `app.js`: giao diện.
- `style.css`, `index.html`.

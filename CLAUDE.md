# Hướng dẫn cho Claude Code

- Đọc `PLAN.md` trước. Làm từng giai đoạn theo thứ tự; xong một giai đoạn thì chạy `npm test`
  (và e2e nếu có), báo kết quả, commit với thông điệp `giai-doan-N: ...`, rồi dừng lại hỏi trước khi sang giai đoạn sau.
- `legacy/core.js` / `legacy/app.js` là bản mẫu đã chạy được: dùng làm chuẩn hành vi khi chuyển sang TypeScript.
- Viết test cho logic (đọc file, ghép lớp, trùng lịch, tự xếp) trước khi viết giao diện.
- Dữ liệu test: tạo fixture bằng script trong `test/fixtures`. Không commit file TKB thật của trường.
  Nếu có file thật trong thư mục, chỉ đọc để kiểm tra, không sửa.
- Giao diện và chữ hiển thị bằng tiếng Việt. Hệ màu theo design system Gamut của Codecademy (biến màu ở đầu
  `src/style.css`): sáng = nền trắng, khối beige `#FFF0E5`, chữ navy `#10162F`, nút hyper `#3A10E5`;
  tối = nền navy, khối `#0A0D1C`, chữ trắng, nút vàng `#FFD300`. Đỏ chỉ dùng cho báo trùng/lỗi. Font Archivo.
- Mọi giá trị lấy từ file Excel phải hiển thị bằng `textContent` hoặc được escape, không chèn thẳng vào HTML.
- Không thêm thư viện nặng nếu không cần; không dùng framework UI.

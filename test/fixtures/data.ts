// Dữ liệu TKB GIẢ để test, mô phỏng cấu trúc file của trường (không phải dữ liệu thật).
// Dùng chung cho unit test (dựng workbook trong bộ nhớ) và `npm run fixtures` (ghi ra file).

export const HEADER = [
  'Kỳ', 'Trường_Viện_Khoa', 'Mã_lớp', 'Mã_lớp_kèm', 'Mã_HP', 'Tên_HP', 'Tên_HP_Tiếng_Anh', 'Khối_lượng', 'Ghi_chú',
  'Buổi_số', 'Thứ', 'Thời_gian', 'BĐ', 'KT', 'Kíp', 'Tuần', 'Phòng', 'Cần_TN', 'SLĐK', 'SL_Max', 'Trạng_thái',
  'Loại_lớp', 'Đợt_mở', 'Mã_QL',
];

export interface R {
  id: string; kem?: string; hp: string; name: string; en?: string; kl?: string; note?: string; buoi?: number;
  thu: string; tg?: string; bd?: number | string; kt?: number | string; kip?: string; tuan?: string; phong?: string;
  tn?: string; dk?: number; max?: number; tt?: string; loai?: string; ql?: string; school?: string;
}

const N = 'NULL';
export const toRow = (r: R): (string | number)[] => [
  '20262', r.school ?? 'Trường CNTT&TT', r.id, r.kem ?? N, r.hp, r.name, r.en ?? N, r.kl ?? '3(3-1-0-6)', r.note ?? N,
  r.buoi ?? 1, r.thu, r.tg ?? N, r.bd ?? N, r.kt ?? N, r.kip ?? 'Sáng', r.tuan ?? '2-9,11-18', r.phong ?? 'D9-101',
  r.tn ?? N, r.dk ?? 10, r.max ?? 60, r.tt ?? 'Điều chỉnh đăng ký', r.loai ?? 'LT+BT', 'A', r.ql ?? 'CT CHUẨN',
];

/** Các lớp của bộ dữ liệu chuẩn. */
export const STANDARD: R[] = [
  // IT3100: 1 lớp LT + 3 lớp BT kèm -> 3 phương án
  { id: '160001', kem: '160001', hp: 'IT3100', name: 'Lập trình hướng đối tượng', kl: '2(2-1-0-4)', thu: '2', tg: '0645-0910', bd: 1, kt: 3, loai: 'LT', dk: 120, max: 150 },
  { id: '160002', kem: '160001', hp: 'IT3100', name: 'Lập trình hướng đối tượng', kl: '2(2-1-0-4)', thu: '4', tg: '0645-0820', bd: 1, kt: 2, loai: 'BT', phong: 'D9-201' },
  { id: '160003', kem: '160001', hp: 'IT3100', name: 'Lập trình hướng đối tượng', kl: '2(2-1-0-4)', thu: '5', tg: '1230-1355', bd: 1, kt: 2, kip: 'Chiều', loai: 'BT', phong: 'D9-202' },
  { id: '160004', kem: '160001', hp: 'IT3100', name: 'Lập trình hướng đối tượng', kl: '2(2-1-0-4)', thu: '6', tg: '0825-1005', bd: 3, kt: 4, loai: 'BT', dk: 40, max: 40 },
  // MI1114: lớp LT+BT gộp, mỗi lớp 2 buổi -> 2 phương án
  { id: '160010', hp: 'MI1114', name: 'Giải tích I', kl: '4(3-2-0-8)', buoi: 1, thu: '3', tg: '0645-0910', bd: 1, kt: 3, note: 'K70' },
  { id: '160010', hp: 'MI1114', name: 'Giải tích I', kl: '4(3-2-0-8)', buoi: 2, thu: '5', tg: '0645-0910', bd: 1, kt: 3, note: 'K70' },
  { id: '160011', hp: 'MI1114', name: 'Giải tích I', kl: '4(3-2-0-8)', buoi: 1, thu: '2', tg: '1230-1455', bd: 1, kt: 3, kip: 'Chiều' },
  { id: '160011', hp: 'MI1114', name: 'Giải tích I', kl: '4(3-2-0-8)', buoi: 2, thu: '4', tg: '1230-1455', bd: 1, kt: 3, kip: 'Chiều' },
  // dòng trùng y hệt
  { id: '160011', hp: 'MI1114', name: 'Giải tích I', kl: '4(3-2-0-8)', buoi: 2, thu: '4', tg: '1230-1455', bd: 1, kt: 3, kip: 'Chiều' },
  // PH1110: lớp LT+BT và lớp thí nghiệm riêng -> 2 thành phần
  { id: '160020', hp: 'PH1110', name: 'Vật lý đại cương I', kl: '3(2-1-1-6)', thu: '6', tg: '1230-1455', bd: 1, kt: 3, kip: 'Chiều', tn: 'TN' },
  { id: '160021', hp: 'PH1110', name: 'Vật lý đại cương I', kl: '3(2-1-1-6)', thu: '7', tg: '0645-1005', bd: 1, kt: 4, loai: 'TN', tuan: '3,5,7', phong: 'D3-TN' },
  { id: '160022', hp: 'PH1110', name: 'Vật lý đại cương I', kl: '3(2-1-1-6)', thu: '7', tg: '1230-1550', bd: 1, kt: 4, kip: 'Chiều', loai: 'TN', tuan: '4,6,8', phong: 'D3-TN' },
  // cùng mã nhưng chương trình khác
  { id: '170001', hp: 'IT3100', name: 'Object-oriented programming', kl: '2(2-1-0-4)', thu: '3', tg: '1230-1455', bd: 1, kt: 3, kip: 'Chiều', ql: 'ELITECH' },
  // lớp buổi tối
  { id: '160030', hp: 'EM1010', name: 'Quản trị học đại cương', kl: '2(2-0-0-4)', thu: '4', tg: '1745-2010', bd: 13, kt: 15, kip: 'Tối', loai: 'LT' },
  // lớp Chủ nhật: viết "CN" và viết "8"
  { id: '160040', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: 'CN', tg: '0645-0910', bd: 1, kt: 3, loai: 'LT', note: 'Dành cho K69' },
  { id: '160041', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: '8', tg: '1230-1455', bd: 1, kt: 3, kip: 'Chiều', loai: 'LT', note: 'Lớp mở toàn trường' },
  // lớp hủy, lớp đầy
  { id: '160050', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: '3', tg: '0645-0910', bd: 1, kt: 3, loai: 'LT', tt: 'Hủy lớp' },
  { id: '160051', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: '5', tg: '0645-0910', bd: 1, kt: 3, loai: 'LT', dk: 80, max: 80, note: 'Học lại' },
  // lớp chưa có lịch (đồ án)
  { id: '160060', hp: 'IT3930', name: 'Project I', kl: '2(0-0-4-8)', thu: N, tg: N, kip: N, tuan: N, phong: N, loai: 'ĐA' },
];

/** Bảng dạng file trường: 2 dòng tiêu đề + 1 dòng trống + dòng tên cột + dữ liệu. */
export function standardSheet(): (string | number)[][] {
  return [
    ['ĐẠI HỌC BÁCH KHOA HÀ NỘI'],
    ['THỜI KHÓA BIỂU HỌC KỲ 20262 (dữ liệu giả để test)'],
    [],
    HEADER,
    ...STANDARD.map(toRow),
  ];
}

// ---------------------------------------------------------------------------
// Bộ dữ liệu "khó" cho Giai đoạn 1: dòng tiêu đề lệch, cột đổi tên, Thời_gian trống,
// lớp buổi tối, tuần lẻ, lớp CN, dòng trùng, giá trị NULL, kèm 1 sheet rác.

/** Tên cột khác file chuẩn: vài cột không có trong bảng tên thay thế -> phải đoán theo nội dung. */
export const MESSY_HEADER = [
  'Kỳ học', 'Khoa', 'Mã lớp học', 'Lớp đi kèm', 'Mã HP', 'Tên môn', 'Thứ', 'Khung giờ', 'Tiết BĐ', 'Tiết KT', 'Kíp',
  'Tuần học', 'Phòng', 'Loại lớp', 'Mã_QL',
];

type M = [id: string, kem: string, hp: string, name: string, thu: string, tg: string, bd: string, kt: string, kip: string, tuan: string, phong: string, loai: string];
export const MESSY: M[] = [
  ['180001', '180001', 'IT4000', 'Cơ sở dữ liệu', '2', '0645-0910', '1', '3', 'Sáng', '2-9,11-18', 'TC-201', 'LT'],
  ['180002', '180001', 'IT4000', 'Cơ sở dữ liệu', '3', '', '1', '3', 'Chiều', '2-9, 11-18', 'TC-202', 'BT'], // Thời_gian trống, kíp chiều
  ['180003', '180001', 'IT4000', 'Cơ sở dữ liệu', '4', 'NULL', '4', '6', 'Sáng', '2 - 9', 'TC-203', 'BT'], // NULL, tuần có khoảng trắng
  ['180010', 'NULL', 'IT4100', 'Mạng máy tính', '4', '1745-2010', '13', '15', 'Tối', '2-9,11-18', 'D5-101', 'LT+BT'], // buổi tối có giờ
  ['180011', 'NULL', 'IT4100', 'Mạng máy tính', '5', '', '1', '3', 'Tối', '2-9,11-18', 'D5-102', 'LT+BT'], // buổi tối, giờ trống, tiết 1-3 của kíp tối
  ['180012', 'NULL', 'IT4100', 'Mạng máy tính', '6', '', '13', '14', '', '2-9,11-18', 'D5-103', 'LT+BT'], // tiết 13-14, không ghi kíp
  ['180020', 'NULL', 'PH2000', 'Vật lý ứng dụng', '7', '0645-1005', '1', '4', 'Sáng', '3,5,7', 'D3-TN', 'TN'], // tuần lẻ
  ['180030', 'NULL', 'SSH2000', 'Kinh tế chính trị', 'CN', '0645-0910', '1', '3', 'Sáng', '2-9', 'D7-101', 'LT'], // Chủ nhật
  ['180031', 'NULL', 'SSH2000', 'Kinh tế chính trị', '3', '0645-0910', '1', '3', 'Sáng', '2-9', 'D7-102', 'LT'],
  ['180031', 'NULL', 'SSH2000', 'Kinh tế chính trị', '5', '0645-0910', '1', '3', 'Sáng', '2-9', 'D7-102', 'LT'], // buổi 2
  ['180031', 'NULL', 'SSH2000', 'Kinh tế chính trị', '5', '0645-0910', '1', '3', 'Sáng', '2-9', 'D7-102', 'LT'], // dòng trùng y hệt
];

export function messySheet(): (string | number)[][] {
  return [
    ['BỘ GIÁO DỤC VÀ ĐÀO TẠO'],
    ['ĐẠI HỌC BÁCH KHOA HÀ NỘI', '', '', 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM'],
    [],
    ['THỜI KHÓA BIỂU DỰ KIẾN (dữ liệu giả)'],
    ['Cập nhật ngày 01/12/2026'],
    [],
    MESSY_HEADER,
    ...MESSY.map(m => ['20262', 'Trường CNTT&TT', ...m, 'CT CHUẨN']),
  ];
}

/** Sheet rác: có chữ "Mã lớp" lẻ loi và vài con số nhưng không phải bảng lớp. */
export function junkSheet(): (string | number)[][] {
  return [
    ['Hướng dẫn tra cứu thời khóa biểu'],
    ['Mã lớp', 'là mã 6 chữ số, ví dụ', 123456],
    ['Liên hệ', 'Phòng Đào tạo', '024 3869 0000'],
    [],
    ['1', '2', '3'],
  ];
}

/** Bảng chuẩn nhưng tên cột hoàn toàn lạ -> phải đoán mọi cột theo nội dung. */
export function unnamedSheet(): (string | number)[][] {
  return [HEADER.map((_, i) => 'Cột ' + (i + 1)), ...STANDARD.map(toRow)];
}

/** File lớn (vài MB) để thử đọc trong Web Worker: n lớp, mỗi lớp 2 buổi, sinh tất định. */
export function largeSheet(n = 10000): (string | number)[][] {
  const rows: (string | number)[][] = [['TKB LỚN (dữ liệu giả)'], HEADER];
  const times = ['0645-0910', '0920-1145', '1230-1455', '1505-1730', '1745-2010'];
  for (let i = 0; i < n; i++) {
    const id = String(200000 + i), hp = 'XX' + String(1000 + (i % 3000)).padStart(4, '0');
    for (const buoi of [1, 2]) {
      rows.push(toRow({ id, hp, name: 'Học phần giả số ' + (i % 3000), buoi, thu: String(2 + ((i + buoi * 2) % 6)), tg: times[(i * 7 + buoi) % 5], loai: 'LT+BT', ql: i % 5 ? 'CT CHUẨN' : 'ELITECH', note: 'Lớp giả có ghi chú dài để file nặng hơn một chút' }));
    }
  }
  return rows;
}

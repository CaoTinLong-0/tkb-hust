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
  { id: '160040', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: 'CN', tg: '0645-0910', bd: 1, kt: 3, loai: 'LT' },
  { id: '160041', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: '8', tg: '1230-1455', bd: 1, kt: 3, kip: 'Chiều', loai: 'LT' },
  // lớp hủy, lớp đầy
  { id: '160050', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: '3', tg: '0645-0910', bd: 1, kt: 3, loai: 'LT', tt: 'Hủy lớp' },
  { id: '160051', hp: 'SSH1111', name: 'Triết học Mác - Lênin', kl: '3(3-0-0-6)', thu: '5', tg: '0645-0910', bd: 1, kt: 3, loai: 'LT', dk: 80, max: 80 },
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

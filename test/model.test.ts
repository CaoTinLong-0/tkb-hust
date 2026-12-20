// Giai đoạn 2: học phần, phương án lớp, thành phần, nhãn khóa / học lại, lớp đầy / hủy.
import { describe, expect, it } from 'vitest';
import { btFor, buildCourses, classTags, courseDone, fixSelection, requiredComponents, unitAllowed, type ClassInfo } from '../src/data/model';
import { standardSheet } from './fixtures/data';
import { roundTrip } from './helpers';

let seq = 0;
const cls = (o: Partial<ClassInfo> & { hp: string }): ClassInfo => ({
  id: o.id ?? String(300000 + ++seq), kem: '', name: 'Môn ' + o.hp, nameEn: '', kl: '3(3-0-0-6)', note: '', type: 'LT+BT',
  prog: 'CT CHUẨN', school: '', status: '', needTN: false, dk: 10, max: 50, slots: [], ...o,
});
const build = (list: ClassInfo[]) => buildCourses(new Map(list.map(c => [c.id, c])));
const unitKeys = (list: ClassInfo[], hp = list[0].hp, prog = 'CT CHUẨN') =>
  build(list).get(hp + '|' + prog)!.components.map(c => [c.id, c.units.map(u => u.key)]);

describe('phương án lớp', () => {
  it('1 lớp LT có 3 lớp BT kèm -> thành phần lý thuyết và bài tập chọn riêng', () => {
    const list = [
      cls({ id: '1', kem: '1', hp: 'IT1', type: 'LT' }),
      cls({ id: '2', kem: '1', hp: 'IT1', type: 'BT' }),
      cls({ id: '3', kem: '1', hp: 'IT1', type: 'BT' }),
      cls({ id: '4', kem: '1', hp: 'IT1', type: 'BT' }),
    ];
    expect(unitKeys(list)).toEqual([['main', ['1']], ['bt', ['2', '3', '4']]]);
    const co = build(list).get('IT1|CT CHUẨN')!;
    expect(co.components.map(c => c.label)).toEqual(['Lớp lý thuyết', 'Lớp bài tập']);
    expect(co.components[1].units.map(u => u.parent)).toEqual(['1', '1', '1']);
  });

  it('lớp LT+BT gộp -> 1 phương án', () => {
    expect(unitKeys([cls({ id: '10', hp: 'MI1', type: 'LT+BT' })])).toEqual([['main', ['10']]]);
  });

  it('2 lớp LT, mỗi lớp có BT riêng -> chỉ ghép đúng cặp', () => {
    expect(unitKeys([
      cls({ id: '1', hp: 'IT2', type: 'LT' }), cls({ id: '2', kem: '1', hp: 'IT2', type: 'BT' }),
      cls({ id: '5', hp: 'IT2', type: 'LT' }), cls({ id: '6', kem: '5', hp: 'IT2', type: 'BT' }), cls({ id: '7', kem: '5', hp: 'IT2', type: 'BT' }),
    ])).toEqual([['main', ['1', '5']], ['bt', ['2', '6', '7']]]);
  });

  it('lớp bài tập chỉ đi với đúng lớp lý thuyết; LT không có BT thì không bắt chọn BT', () => {
    const co = build([
      cls({ id: '1', hp: 'IT5', type: 'LT' }), cls({ id: '2', kem: '1', hp: 'IT5', type: 'BT' }),
      cls({ id: '5', hp: 'IT5', type: 'LT' }), cls({ id: '6', kem: '5', hp: 'IT5', type: 'BT' }), cls({ id: '7', kem: '5', hp: 'IT5', type: 'BT' }),
      cls({ id: '9', hp: 'IT5', type: 'LT+BT' }),
    ]).get('IT5|CT CHUẨN')!;
    const bt = co.components.find(c => c.id === 'bt')!;
    expect(btFor(bt, '5').map(u => u.key)).toEqual(['6', '7']);
    expect(btFor(bt, '9')).toEqual([]);
    expect(btFor(bt).length).toBe(3);
    expect(requiredComponents(co, {}).map(c => c.id)).toEqual(['main', 'bt']);
    expect(requiredComponents(co, { main: '9' }).map(c => c.id)).toEqual(['main']);
    expect([courseDone(co, { main: '9' }), courseDone(co, { main: '5' }), courseDone(co, { main: '5', bt: '6' })]).toEqual([true, false, true]);
  });

  it('sửa lựa chọn: dạng cũ "LT+BT" -> tách; BT không kèm LT đã chọn -> bỏ', () => {
    const co = build([
      cls({ id: '1', hp: 'IT6', type: 'LT' }), cls({ id: '2', kem: '1', hp: 'IT6', type: 'BT' }),
      cls({ id: '5', hp: 'IT6', type: 'LT' }), cls({ id: '6', kem: '5', hp: 'IT6', type: 'BT' }),
    ]).get('IT6|CT CHUẨN')!;
    const a: { main?: string; bt?: string } = { main: '1+2' };
    fixSelection(co, a);
    expect(a).toEqual({ main: '1', bt: '2' });
    const b = { main: '5', bt: '2' };
    fixSelection(co, b);
    expect(b).toEqual({ main: '5' });
  });

  it('môn có thí nghiệm -> 2 thành phần chọn riêng', () => {
    expect(unitKeys([
      cls({ id: '20', hp: 'PH1', type: 'LT+BT', needTN: true }),
      cls({ id: '21', hp: 'PH1', type: 'TN' }), cls({ id: '22', hp: 'PH1', type: 'TN' }),
    ])).toEqual([['main', ['20']], ['tn', ['21', '22']]]);
  });

  it('lớp TN có Mã_lớp_kèm trỏ tới lớp LT vẫn là thành phần riêng, không ghép cặp', () => {
    expect(unitKeys([
      cls({ id: '30', hp: 'PH2', type: 'LT' }), cls({ id: '31', kem: '30', hp: 'PH2', type: 'BT' }),
      cls({ id: '32', kem: '30', hp: 'PH2', type: 'TN' }),
    ])).toEqual([['main', ['30']], ['bt', ['31']], ['tn', ['32']]]);
  });

  it('môn chỉ có lớp TN -> coi là lớp chính', () => {
    expect(unitKeys([cls({ id: '40', hp: 'CH1', type: 'TN' }), cls({ id: '41', hp: 'CH1', type: 'TN' })])).toEqual([['main', ['40', '41']]]);
  });

  it('Mã_lớp_kèm trỏ tới lớp không có / khác học phần -> lớp đứng riêng', () => {
    expect(unitKeys([cls({ id: '50', kem: '999999', hp: 'EM1', type: 'BT' }), cls({ id: '51', hp: 'EM1', type: 'LT' })]))
      .toEqual([['main', ['50', '51']]]);
  });

  it('cùng mã HP ở chương trình khác là học phần khác', () => {
    const cos = build([cls({ id: '60', hp: 'IT3', prog: 'CT CHUẨN' }), cls({ id: '61', hp: 'IT3', prog: 'ELITECH' })]);
    expect([...cos.keys()].sort()).toEqual(['IT3|CT CHUẨN', 'IT3|ELITECH']);
  });

  it('đánh dấu lớp đầy (SLĐK >= SL_Max) và lớp hủy', () => {
    const [u1, u2, u3, u4] = build([
      cls({ id: '70', hp: 'X1', dk: 50, max: 50 }), cls({ id: '71', hp: 'X1', dk: 49, max: 50 }),
      cls({ id: '72', hp: 'X1', status: 'Hủy lớp' }), cls({ id: '73', hp: 'X1', dk: NaN, max: NaN }),
    ]).get('X1|CT CHUẨN')!.components[0].units;
    expect([u1.full, u2.full, u3.full, u4.full]).toEqual([true, false, false, false]);
    expect([u1.cancelled, u3.cancelled]).toEqual([false, true]);
  });

  it('lớp BT đầy không làm lớp LT bị coi là đầy (chọn riêng)', () => {
    const [main, bt] = build([cls({ id: '80', hp: 'X2', type: 'LT', dk: 10, max: 100 }), cls({ id: '81', kem: '80', hp: 'X2', type: 'BT', dk: 40, max: 40 })])
      .get('X2|CT CHUẨN')!.components;
    expect([main.units[0].full, bt.units[0].full]).toEqual([false, true]);
  });

  it('file mẫu: đúng số phương án, thành phần', () => {
    const r = roundTrip([{ name: 'TKB', rows: standardSheet() }]);
    const it3100 = r.courses.get('IT3100|CT CHUẨN')!;
    expect(it3100.components.map(c => c.units.map(u => u.key))).toEqual([['160001'], ['160002', '160003', '160004']]);
    expect(it3100.components[1].units[2].full).toBe(true); // 160004 đầy 40/40
    expect(r.courses.get('PH1110|CT CHUẨN')!.components.map(c => c.id)).toEqual(['main', 'tn']);
    expect(r.courses.get('SSH1111|CT CHUẨN')!.components[0].units.map(u => [u.key, u.full, u.cancelled]))
      .toEqual([['160040', false, false], ['160041', false, false], ['160050', false, true], ['160051', true, false]]);
  });
});

describe('nhãn lớp theo khóa / toàn trường / học lại', () => {
  it('đọc khóa trong ghi chú', () => {
    expect(classTags('K70')).toEqual({ cohorts: ['K70'], all: false, retake: false });
    expect(classTags('Dành cho SV K69, K70 Elitech')).toEqual({ cohorts: ['K69', 'K70'], all: false, retake: false });
    expect(classTags('K69-CTTT; k 70')).toEqual({ cohorts: ['K69', 'K70'], all: false, retake: false });
    expect(classTags('Lớp KSTN')).toEqual({ cohorts: [], all: false, retake: false });
  });
  it('toàn trường, học lại', () => {
    expect(classTags('Lớp mở toàn trường')).toEqual({ cohorts: [], all: true, retake: false });
    expect(classTags('Lớp học lại, học cải thiện')).toEqual({ cohorts: [], all: false, retake: true });
    expect(classTags('Dành cho SV học lại K68')).toEqual({ cohorts: ['K68'], all: false, retake: true });
    expect(classTags('')).toEqual({ cohorts: [], all: false, retake: false });
  });

  it('lọc phương án theo khóa của người dùng', () => {
    const c = build([
      cls({ id: '90', hp: 'Y1', note: 'K70' }), cls({ id: '91', hp: 'Y1', note: 'K69' }), cls({ id: '92', hp: 'Y1', note: 'Toàn trường' }),
      cls({ id: '93', hp: 'Y1', note: '' }), cls({ id: '94', hp: 'Y1', note: 'Học lại' }), cls({ id: '95', hp: 'Y1', note: 'K69, K70' }),
    ]).get('Y1|CT CHUẨN')!.components[0].units;
    const keep = (f: { cohort: string; hideRetake: boolean }) => c.filter(u => unitAllowed(u, f)).map(u => u.key);
    expect(keep({ cohort: '', hideRetake: false })).toEqual(['90', '91', '92', '93', '94', '95']);
    expect(keep({ cohort: 'K70', hideRetake: false })).toEqual(['90', '92', '93', '94', '95']);
    expect(keep({ cohort: 'K70', hideRetake: true })).toEqual(['90', '92', '93', '95']);
    expect(keep({ cohort: '', hideRetake: true })).toEqual(['90', '91', '92', '93', '95']);
  });

  it('nhãn của phương án gộp từ mọi lớp trong phương án (TN kèm TN)', () => {
    const [u] = build([cls({ id: '100', hp: 'Y2', type: 'TN', note: 'K69' }), cls({ id: '101', kem: '100', hp: 'Y2', type: 'TN', note: 'Học lại' })])
      .get('Y2|CT CHUẨN')!.components[0].units;
    expect([u.key, u.cohorts, u.retake]).toEqual(['100+101', ['K69'], true]);
  });
});

// Điện thoại: cột trái là tấm kéo từ dưới lên; tiêu đề tóm tắt số môn / tín chỉ / đủ lớp.
import { courseDone, type Course } from '../data/model';
import { course, ctx } from './ctx';
import { $ } from './dom';

const mobile = () => matchMedia('(max-width: 900px)').matches;

export function setDrawer(open: boolean): void {
  const side = $('side');
  if (!mobile()) open = false;
  side.classList.toggle('open', open);
  $('drawerBtn').setAttribute('aria-expanded', String(open));
  $('drawerHint').textContent = open ? 'Đóng' : 'Mở';
}

export function renderDrawer(): void {
  const s = ctx.state;
  const cos = s.courses.map(course).filter((c): c is Course => !!c);
  const cr = cos.reduce((n, c) => n + (c.credits || 0), 0);
  const done = cos.filter(co => courseDone(co, s.sel[co.key])).length;
  $('drawerSum').textContent = cos.length ? `${cos.length} môn · ${cr} tín chỉ · ${done}/${cos.length} đủ lớp` : 'Môn học & lớp';
}

export function initDrawer(): void {
  ctx.openDrawer = () => setDrawer(true);
  $('drawerBtn').addEventListener('click', () => setDrawer(!$('side').classList.contains('open')));
  // vuốt xuống trên thanh kéo để đóng, vuốt lên để mở
  let y0 = -1;
  $('drawerBtn').addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  $('drawerBtn').addEventListener('touchend', e => {
    if (y0 < 0) return;
    const dy = e.changedTouches[0].clientY - y0;
    y0 = -1;
    if (Math.abs(dy) > 30) { e.preventDefault(); setDrawer(dy < 0); }
  });
  matchMedia('(max-width: 900px)').addEventListener('change', () => setDrawer(false));
  // lần đầu (chưa mở file nào): mở sẵn để thấy chỗ chọn file
  if (!ctx.state.fileName) setDrawer(true);
}

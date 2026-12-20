// Lưới tuần bên phải: luôn nằm trong khung nhìn (sticky), tự co giãn chiều cao theo màn hình.
import { fmt, type Component, type ComponentId, type Course, type UnitSlot, type Unit } from '../data/model';
import { slotHitsOff } from '../engine/busy';
import { slotsClash } from '../engine/conflict';
import { assignLanes } from '../engine/lanes';
import { colorOf, comp, course, ctx, DAYS, off, picks, save, slotText, trialPicks, unitOf } from './ctx';
import { $, esc } from './dom';

interface Block { s: UnitSlot; co: Course; c: Component; u: Unit; ghost: boolean; trial?: boolean; clash?: boolean; lane?: number; lanes?: number }

const HOUR_MIN = 30, HOUR_MAX = 56; // chiều cao 1 giờ trên lưới (px)

export function renderWeeks(): void {
  let max = 0;
  if (ctx.data) for (const c of ctx.data.classes.values()) for (const s of c.slots) for (const w of s.weeks) if (w > max && w < 60) max = w;
  if (ctx.state.week > max) ctx.state.week = 0;
  $('weekSel').innerHTML = '<option value="0">Mọi tuần</option>' +
    Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${ctx.state.week === i + 1 ? 'selected' : ''}>Tuần ${i + 1}</option>`).join('');
}

/** Chiều cao 1 giờ sao cho cả khung giờ vừa phần còn trống của bảng điều khiển */
function hourPx(minutes: number): number {
  const wrap = $('gridWrap');
  const panel = $('panel');
  const avail = panel.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top - 40; // trừ dòng tên thứ
  const fit = Math.floor(avail / (minutes / 60));
  return Number.isFinite(fit) ? Math.max(HOUR_MIN, Math.min(HOUR_MAX, fit)) : HOUR_MAX;
}

export function renderGrid(): void {
  const { state, preview } = ctx;
  const list = picks();
  const blocks: Block[] = [];
  const inWeek = (s: UnitSlot) => !state.week || !s.weeks.size || s.weeks.has(state.week);
  for (const p of list) {
    // khi đang xem trước lớp khác của cùng thành phần, ẩn lớp đang chọn
    if (preview && preview.k === p.co.key && preview.c === p.c.id && preview.u !== p.u.key) continue;
    for (const s of p.u.slots) if (inWeek(s)) blocks.push({ s, co: p.co, c: p.c, u: p.u, ghost: false });
  }
  if (preview) {
    const co = course(preview.k), u = co && unitOf(co, preview.c, preview.u);
    if (co && u && state.sel[preview.k]?.[preview.c as ComponentId] !== u.key) {
      for (const s of u.slots) if (inWeek(s)) blocks.push({ s, co, c: comp(co, preview.c)!, u, ghost: true });
    }
  }
  for (const { k, cid, u: key } of trialPicks()) {
    if (preview && preview.k === k && preview.c === cid) continue; // đang xem trước lớp khác của phần này
    const co = course(k), u = co && unitOf(co, cid, key);
    if (co && u) for (const s of u.slots) if (inWeek(s)) blocks.push({ s, co, c: comp(co, cid)!, u, ghost: true, trial: true });
  }
  for (const b of blocks) b.clash = blocks.some(o => o !== b && o.u !== b.u && !(o.co.key === b.co.key && o.c.id === b.c.id) && slotsClash(b.s, o.s));

  let top = 390, bot = 1290; // 6:30 -> 21:30
  for (const b of blocks) { top = Math.min(top, Math.floor(b.s.start / 60) * 60); bot = Math.max(bot, Math.ceil(b.s.end / 60) * 60); }
  const hp = hourPx(bot - top);
  const ppm = hp / 60, H = (bot - top) * ppm;
  const y = (m: number) => (m - top) * ppm;
  $('grid').style.setProperty('--hour', hp + 'px');

  const offs = off();
  let html = '<div class="gh"></div>' + DAYS.map(d => `<div class="gh">${d === 8 ? 'CN' : 'T' + d}</div>`).join('');
  let ticks = '';
  for (let m = Math.ceil((top + 10) / 60) * 60; m <= bot; m += 60) ticks += `<span style="top:${y(m)}px">${m / 60}h</span>`;
  html += `<div class="gt" style="height:${H}px">${ticks}</div>`;
  for (const d of DAYS) {
    const day = assignLanes(blocks.filter(b => b.s.day === d), b => [b.s.start, b.s.end]);
    // giờ bận: tô xám, cắt theo khung giờ của lưới
    const bands = offs.filter(o => o.day === d && o.end > top && o.start < bot).map(o => {
      const a = y(Math.max(o.start, top)), b = y(Math.min(o.end, bot));
      return `<div class="busy-band" aria-hidden="true" style="top:${a}px;height:${b - a}px">Bận</div>`;
    }).join('');
    html += `<div class="gd" style="height:${H}px;background-position:0 ${y(Math.ceil(top / 60) * 60) % hp}px;--noon:${y(720)}px">` + bands + day.map(b => {
      const w = 100 / b.lanes!;
      const short = (b.s.end - b.s.start) * ppm < 58;
      const busy = slotHitsOff(b.s, offs);
      const label = `${b.co.hp} ${b.co.name}, lớp ${b.s.classId}${b.s.type ? ' ' + b.s.type : ''}, ${slotText(b.s)}${b.clash ? ', bị trùng lịch' : ''}${busy ? ', vào giờ bận' : ''}${b.ghost ? ', đang xem trước' : ''}`;
      return `<div class="blk ${b.ghost ? 'ghost' : ''} ${b.clash ? 'clash' : ''} ${short ? 'short' : ''} ${busy ? 'busy-hit' : ''}" data-k="${esc(b.co.key)}" data-comp="${b.c.id}" data-unit="${esc(b.u.key)}" ${b.ghost && !b.trial ? '' : 'role="button" tabindex="0"'} aria-label="${esc(label)}" title="${esc(b.co.hp + ' ' + b.co.name + '\n' + b.s.classId + ' ' + (b.s.type || '') + '\n' + slotText(b.s) + (busy ? '\nVào giờ bận' : ''))}"
        style="top:${y(b.s.start)}px;height:${(b.s.end - b.s.start) * ppm}px;left:calc(${b.lane! * w}% + 2px);width:calc(${w}% - 4px);--c:${colorOf(b.co.key)}">
        <b>${esc(b.co.hp)}</b><span>${esc(b.s.classId)}${b.s.type ? ' · ' + esc(b.s.type) : ''}</span><span>${fmt(b.s.start)}–${fmt(b.s.end)}</span><span>${esc(b.s.room)}</span>${b.s.weeksText ? `<span>T.${esc(b.s.weeksText)}</span>` : ''}</div>`;
    }).join('') + '</div>';
  }
  $('grid').innerHTML = html;
}

export function initGrid(): void {
  $<HTMLSelectElement>('weekSel').addEventListener('change', e => {
    ctx.state.week = +(e.target as HTMLSelectElement).value;
    renderGrid();
    save();
  });
  // bấm (hoặc Enter) vào một buổi trên lưới, kể cả của phương án tự xếp đang xem
  // -> mở môn đó ở cột trái (điện thoại: mở ngăn kéo) và cuộn tới đúng lớp
  const openCourse = (b: HTMLElement | null) => {
    if (!b || !b.hasAttribute('tabindex')) return;
    const { k, comp: c, unit: u } = b.dataset;
    ctx.state.open[k!] = true;
    ctx.renderAll();
    ctx.openDrawer();
    const unit = [...document.querySelectorAll<HTMLElement>('#courseList .unit')].find(x => x.dataset.k === k && x.dataset.c === c && x.dataset.u === u);
    if (!unit) return document.getElementById('c-' + k)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const far = Math.abs(unit.getBoundingClientRect().top) > 2 * innerHeight; // danh sách dài: nhảy thẳng tới cho nhanh
    unit.scrollIntoView({ behavior: far ? 'auto' : 'smooth', block: 'center' });
    unit.classList.add('flash');
  };
  $('grid').addEventListener('click', e => openCourse((e.target as Element).closest<HTMLElement>('.blk')));
  $('grid').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const b = (e.target as Element).closest<HTMLElement>('.blk');
    if (b) { e.preventDefault(); openCourse(b); }
  });
  // vẽ lại khi đổi kích thước cửa sổ / mở tùy chọn
  let raf = 0;
  const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(renderGrid); };
  const ro = new ResizeObserver(again);
  ro.observe($('panel'));
  ro.observe($('opts'));
}

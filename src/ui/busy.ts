// Giờ bận: nút nghỉ cả buổi và biểu mẫu thêm khung giờ không muốn học (chọn thứ, kéo thanh giờ).
import { fmt } from '../data/model';
import { addBusy, busyText, dragRange, grabPart, SLIDER, type DragPart, type TimeRange } from '../engine/busy';
import { ctx, DAYS } from './ctx';
import { $, esc } from './dom';

const dayLabel = (d: number) => (d === 8 ? 'CN' : 'T' + d);
const HALVES = [['s', 'Sáng'], ['c', 'Chiều']] as const;
let chosen: number[] = []; // các thứ đang chọn trong biểu mẫu
let range: TimeRange = { start: 900, end: 1050 }; // khung giờ đang kéo: 15:00 – 17:30

function renderDays(): void {
  $('busyDays').innerHTML = DAYS.map(d => {
    const on = chosen.includes(d);
    return `<button type="button" class="${on ? 'on' : ''}" data-busy-day="${d}" aria-pressed="${on}">${dayLabel(d)}</button>`;
  }).join('');
}

export function renderBusy(): void {
  const s = ctx.state;
  const o = new Set(s.off);
  $('offDays').innerHTML = DAYS.map(d => `<div class="col"><b>${dayLabel(d)}</b>${HALVES.map(([h, n]) =>
    `<button type="button" class="${o.has(d + h) ? 'on' : ''}" data-off="${d + h}" aria-pressed="${o.has(d + h)}" aria-label="Nghỉ ${n.toLowerCase()} ${dayLabel(d)}">${n}</button>`).join('')}</div>`).join('');
  $('busyList').innerHTML = s.busy.map((b, i) =>
    `<li>${esc(busyText(b))}<button type="button" data-busy-del="${i}" aria-label="Xóa khung giờ ${esc(busyText(b))}">×</button></li>`).join('');
  const n = s.off.length + s.busy.length;
  $('busyCount').textContent = `đang đặt ${n}`;
  $('busyCount').hidden = !n;
  renderDays();
}

const pct = (m: number) => ((m - SLIDER.min) / (SLIDER.max - SLIDER.min)) * 100 + '%';

function setRange(r: TimeRange): void {
  range = r;
  const box = $('busySlider');
  box.style.setProperty('--from', pct(r.start));
  box.style.setProperty('--to', pct(r.end));
  for (const [id, m] of [['busyFrom', r.start], ['busyTo', r.end]] as const) {
    const el = $<HTMLInputElement>(id);
    el.value = String(m);
    el.setAttribute('aria-valuetext', fmt(m));
  }
  $('busyTime').textContent = `${fmt(r.start)} – ${fmt(r.end)}`;
}

/** Thanh kéo hai đầu. Chuột / ngón tay xử lý trên cả thanh; hai input range ẩn lo bàn phím và trình đọc màn hình. */
function initSlider(): void {
  const box = $('busySlider'), rail = box.querySelector<HTMLElement>('.slider-rail')!;
  const { min, max, step } = SLIDER;
  for (const part of ['start', 'end'] as const) {
    const el = $<HTMLInputElement>(part === 'start' ? 'busyFrom' : 'busyTo');
    Object.assign(el, { min: String(min), max: String(max), step: String(step) });
    el.addEventListener('input', () => setRange(dragRange(range, part, +el.value - range[part])));
  }
  let ticks = '';
  for (let m = min; m <= max; m += 120) ticks += `<span style="left:${pct(m)}">${m / 60}h</span>`;
  box.querySelector('.slider-ticks')!.innerHTML = ticks;

  let drag: { part: DragPart; from: number; base: TimeRange } | null = null;
  const perPx = () => (max - min) / rail.getBoundingClientRect().width;
  const at = (e: PointerEvent) => min + (e.clientX - rail.getBoundingClientRect().left) * perPx();
  box.addEventListener('pointerdown', e => {
    if (e.button) return;
    const m = at(e), part = grabPart(range, m, 20 * perPx());
    // bấm ngoài khung: đầu gần hơn nhảy tới chỗ bấm rồi kéo tiếp
    const outside = m < range.start || m > range.end;
    if (outside && part !== 'both') setRange(dragRange(range, part, m - range[part]));
    drag = { part, from: m, base: range };
    box.setPointerCapture(e.pointerId);
    box.classList.add('dragging');
    $(part === 'end' ? 'busyTo' : 'busyFrom').focus({ preventScroll: true });
    e.preventDefault();
  });
  box.addEventListener('pointermove', e => { if (drag) setRange(dragRange(drag.base, drag.part, at(e) - drag.from)); });
  const stop = () => { drag = null; box.classList.remove('dragging'); };
  box.addEventListener('pointerup', stop);
  box.addEventListener('pointercancel', stop);
  setRange(range);
}

function showError(text: string): void {
  $('busyErr').textContent = text;
  $('busyErr').hidden = !text;
}

export function initBusy(): void {
  const s = ctx.state;
  const attr = (e: Event, name: string) => (e.target as Element).closest(`[${name}]`)?.getAttribute(name);
  $('optsBtn').addEventListener('click', () => {
    const open = $('opts').hidden;
    $('opts').hidden = !open;
    $('optsBtn').setAttribute('aria-expanded', String(open));
  });
  initSlider();
  $('offDays').addEventListener('click', e => {
    const k = attr(e, 'data-off');
    if (!k) return;
    s.off = s.off.includes(k) ? s.off.filter(x => x !== k) : [...s.off, k];
    ctx.renderAll();
  });
  $('busyDays').addEventListener('click', e => {
    const d = +(attr(e, 'data-busy-day') ?? 0);
    if (!d) return;
    chosen = chosen.includes(d) ? chosen.filter(x => x !== d) : [...chosen, d];
    showError('');
    renderDays();
    $('busyDays').querySelector<HTMLElement>(`[data-busy-day="${d}"]`)?.focus();
  });
  $('busyForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!chosen.length) return showError('Chọn ít nhất một thứ.');
    showError('');
    s.busy = addBusy(s.busy, { days: chosen, ...range });
    chosen = [];
    ctx.renderAll();
  });
  $('busyList').addEventListener('click', e => {
    const i = attr(e, 'data-busy-del');
    if (i == null) return;
    s.busy = s.busy.filter((_, j) => j !== +i);
    ctx.renderAll();
  });
}

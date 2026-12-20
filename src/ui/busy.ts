// Giờ bận: nút nghỉ cả buổi và biểu mẫu thêm khung giờ không muốn học.
import { addBusy, busyText, parseHM } from '../engine/busy';
import { ctx, DAYS } from './ctx';
import { $, esc } from './dom';

const dayLabel = (d: number) => (d === 8 ? 'CN' : 'T' + d);
const HALVES = [['s', 'Sáng'], ['c', 'Chiều'], ['t', 'Tối']] as const;
let chosen: number[] = []; // các thứ đang chọn trong biểu mẫu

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
    const start = parseHM($<HTMLInputElement>('busyFrom').value), end = parseHM($<HTMLInputElement>('busyTo').value);
    if (!chosen.length) return showError('Chọn ít nhất một thứ.');
    if (start === null || end === null) return showError('Nhập đủ giờ bắt đầu và giờ kết thúc.');
    if (end <= start) return showError('Giờ kết thúc phải sau giờ bắt đầu.');
    showError('');
    s.busy = addBusy(s.busy, { days: chosen, start, end });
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

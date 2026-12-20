// Gợi ý học phần khi gõ: theo mã hoặc theo tên (không dấu). Chọn bằng chuột hoặc ↑ ↓ Enter.
import { searchCourses, type Suggestion } from '../engine/pick';
import { addCourse, codesIn } from './courses';
import { ctx } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';

let items: Suggestion[] = [];
let active = -1;

const input = () => $<HTMLInputElement>('codeInput');
const box = () => $('suggest');

/** Phần đang gõ dở: nếu cả ô là các mã hoàn chỉnh thì không gợi ý; nếu gõ tên thì lấy cả ô */
function query(): string {
  const v = input().value;
  const last = v.split(/[,;]/).pop()!.trim();
  // nhiều mã cách nhau bởi khoảng trắng: gợi ý cho mã cuối
  if (/^([A-Za-z]{2,4}\d{3,5}[A-Za-z]?\s+)+[A-Za-z0-9]*$/.test(last)) return last.split(/\s+/).pop()!;
  return last;
}

export function closeSuggest(): void {
  items = [];
  active = -1;
  box().hidden = true;
  input().setAttribute('aria-expanded', 'false');
  input().removeAttribute('aria-activedescendant');
}

function render(): void {
  if (!items.length) return closeSuggest();
  box().hidden = false;
  input().setAttribute('aria-expanded', 'true');
  const have = new Set(ctx.state.courses);
  box().innerHTML = items.map((s, i) => `<li role="option" id="sg-${i}" class="${i === active ? 'on' : ''}" aria-selected="${i === active}" data-i="${i}">
      <b>${esc(s.hp)}</b><span>${esc(s.name)}</span><small>${esc(s.prog)}${have.has(s.key) ? ' · đã thêm' : ''}</small></li>`).join('');
  if (active >= 0) input().setAttribute('aria-activedescendant', 'sg-' + active);
  else input().removeAttribute('aria-activedescendant');
}

function update(): void {
  if (!ctx.data) return closeSuggest();
  const q = query();
  items = searchCourses(ctx.data.courses.values(), q, ctx.state.prog);
  active = -1;
  render();
}

function choose(i: number): void {
  const s = items[i];
  if (!s) return;
  addCourse(s.key);
  // bỏ phần vừa gõ khỏi ô, giữ các mã khác đang gõ dở
  const v = input().value, q = query();
  input().value = v.slice(0, v.lastIndexOf(q)).trimEnd();
  closeSuggest();
  say('');
  ctx.renderAll();
  input().focus();
}

export function initSuggest(): void {
  const el = input();
  el.addEventListener('input', update);
  el.addEventListener('focus', update);
  el.addEventListener('blur', () => setTimeout(closeSuggest, 150));
  el.addEventListener('keydown', e => {
    if (box().hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; render(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(active); }
    // gõ tên môn rồi Enter: lấy gợi ý đầu tiên
    else if (e.key === 'Enter' && !codesIn(el.value).length) { e.preventDefault(); choose(0); }
    else if (e.key === 'Escape') { e.stopPropagation(); closeSuggest(); }
  });
  box().addEventListener('mousedown', e => {
    const li = (e.target as Element).closest<HTMLElement>('[data-i]');
    if (!li) return;
    e.preventDefault();
    choose(+li.dataset.i!);
  });
}

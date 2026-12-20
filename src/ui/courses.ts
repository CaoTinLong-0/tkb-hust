// Cột trái: chương trình, thêm môn, danh sách môn và các phương án lớp.
import { btFor, courseDone, fixSelection, requiredComponents, unitAllowed, type ComponentId, type Course } from '../data/model';
import { slotHitsOff, unitHitsOff, type OffRange } from '../engine/busy';
import { unitsClash } from '../engine/conflict';
import { sortUnits, unitInDays, vacancy } from '../engine/pick';
import { clashesWith, clashText, colorOf, course, ctx, DAYS, off, picks, save, shortSlot, slotText, trialPicks, unitOf, warningsWith, type Pick } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';
import { closeAuto } from './auto';

const CODE_RE = /^[A-Z]{2,4}\d{3,5}[A-Z]?$/;
const RECENT_MAX = 12;

/** Thêm môn vào danh sách; môn mới mặc định thu gọn (bấm "Chọn lớp" để mở). */
export function addCourse(key: string): void {
  const s = ctx.state;
  const hp = key.split('|')[0];
  s.recent = [hp, ...s.recent.filter(x => x !== hp)].slice(0, RECENT_MAX);
  if (s.courses.includes(key)) return;
  s.courses.push(key);
  delete s.open[key];
}

export function renderProg(): void {
  const data = ctx.data;
  const progs = data ? [...new Set([...data.courses.values()].map(c => c.prog))].sort() : [];
  $('progSel').innerHTML = '<option value="">Tất cả</option>' +
    progs.map(p => `<option ${p === ctx.state.prog ? 'selected' : ''}>${esc(p)}</option>`).join('');
}

/** Danh sách khóa xuất hiện trong ghi chú của file (mới nhất trước) */
export function renderCohorts(): void {
  const data = ctx.data;
  const all = new Set<string>();
  if (data) for (const co of data.courses.values()) for (const c of co.components) for (const u of c.units) u.cohorts.forEach(k => all.add(k));
  const s = ctx.state;
  if (s.cohort && !all.has(s.cohort)) all.add(s.cohort);
  $('cohortSel').innerHTML = '<option value="">Không lọc</option>' +
    [...all].sort().reverse().map(k => `<option ${k === s.cohort ? 'selected' : ''}>${esc(k)}</option>`).join('');
  $<HTMLInputElement>('hideRetake').checked = s.hideRetake;
}

/** "Học phần gần đây": mã đã thêm trước đó mà hiện không có trong danh sách */
export function renderRecent(): void {
  const s = ctx.state;
  const now = new Set(s.courses.map(k => k.split('|')[0]));
  const list = s.recent.filter(hp => !now.has(hp));
  $('recent').innerHTML = ctx.data && list.length
    ? `<span>Gần đây:</span>${list.map(hp => `<button type="button" class="small ghost" data-recent="${esc(hp)}">${esc(hp)}</button>`).join('')}`
    : '';
}

/** Số cặp lựa chọn trùng lịch nhau */
export function clashCount(list: Pick[] = picks()): number {
  let n = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (unitsClash(list[i].u, list[j].u)) n++;
  return n;
}

export function renderSum(): void {
  const s = ctx.state;
  const cos = s.courses.map(course).filter((c): c is Course => !!c);
  const cr = cos.reduce((n, c) => n + (c.credits || 0), 0);
  const done = cos.filter(co => courseDone(co, s.sel[co.key])).length;
  const clash = clashCount();
  $('sum').innerHTML = cos.length
    ? `<div class="stat"><b>${cr}</b><span>tín chỉ</span></div><div class="stat"><b>${cos.length}</b><span>môn</span></div>` +
      `<div class="stat ${done === cos.length ? 'good' : ''}"><b>${done}/${cos.length}</b><span>đủ lớp</span></div>` +
      `<div class="stat ${clash ? 'bad' : ''}" id="clashStat"><b>${clash}</b><span>chỗ trùng</span></div>`
    : `<p class="hint">${ctx.data ? 'Chưa có môn nào. Nhập mã hoặc tên học phần ở trên.' : 'Mở file TKB để bắt đầu.'}</p>`;
}

export function renderCourses(): void {
  const s = ctx.state;
  const list = picks();
  const offS = off();
  // vẽ lại thì giữ chỗ đang cuộn trong từng danh sách lớp
  const lists = () => [...document.querySelectorAll<HTMLElement>('#courseList .units')];
  const tops = new Map(lists().map(el => [el.dataset.list, el.scrollTop]));
  $('courseList').innerHTML = s.courses.map(key => {
    const co = course(key);
    if (!co) {
      return `<article class="course missing"><div class="course-head"><span class="bar"></span><div><h3>${esc(key.split('|')[0])}</h3><div class="meta">Không có trong file hiện tại.</div></div><div class="btns"><button class="small ghost" data-act="del" data-k="${esc(key)}">Xóa</button></div></div></article>`;
    }
    const sel = s.sel[key] || {};
    const states = requiredComponents(co, sel).map(c => {
      const id = sel[c.id];
      const u = id ? unitOf(co, c.id, id) : undefined;
      if (!u) return `<span class="state warn">${esc(c.label)}: chưa chọn</span>`;
      const cl = clashesWith(co, c.id, u, list);
      const wn = cl.length ? [] : warningsWith(co, c.id, u, list);
      const busy = u.slots.filter(x => slotHitsOff(x, offS));
      const locked = !!s.locks[key]?.[c.id];
      return `<span class="state ${cl.length ? 'warn' : 'ok'}">${esc(c.label)}: ${esc(u.key.replace('+', ' + '))}${cl.length ? ' · trùng ' + esc(clashText(cl)) : ''}
          <button type="button" class="lock ${locked ? 'on' : ''}" data-act="lock" data-k="${esc(key)}" data-c="${c.id}" aria-pressed="${locked}" title="${locked ? 'Đang khóa: tự xếp và “Bỏ chọn tất cả” không đổi lớp này. Bấm để mở khóa.' : 'Khóa lớp này để tự xếp không đổi'}">${locked ? '🔒 Đã khóa' : '🔓 Khóa'}</button></span>` +
        (wn.length ? `<span class="state soft">Sát giờ, khác khu: ${esc(wn.map(w => `${w.from} → ${w.to}`).join(', '))}</span>` : '') +
        (busy.length ? `<span class="state soft">Vào giờ bận: ${esc([...new Set(busy.map(shortSlot))].join(', '))}</span>` : '');
    }).join('');
    const open = !!s.open[key];
    return `<article class="course ${open ? 'open' : ''}" id="c-${esc(key)}" style="--c:${colorOf(key)}">
      <div class="course-head">
        <span class="bar"></span>
        <div>
          <h3>${esc(co.hp)} <small>${esc(co.prog)}</small></h3>
          <p class="nm">${esc(co.name)}</p>
          <div class="meta">${co.credits != null ? co.credits + ' tín chỉ' : 'Không rõ tín chỉ'}${co.kl ? ' (' + esc(co.kl) + ')' : ''} · ${co.classes.length} lớp${co.needTN ? ' · có thí nghiệm' : ''}</div>
          <div class="states">${states}</div>
        </div>
        <div class="btns">
          <button class="small ${open ? '' : 'primary'}" data-act="toggle" data-k="${esc(key)}" aria-expanded="${open}">${open ? 'Thu gọn' : 'Chọn lớp'}</button>
          <button class="small ghost" data-act="del" data-k="${esc(key)}" aria-label="Xóa ${esc(co.hp)}">Xóa</button>
        </div>
      </div>
      ${open ? renderPickers(co, list, offS) : ''}
    </article>`;
  }).join('');
  for (const el of lists()) el.scrollTop = tops.get(el.dataset.list) ?? 0;
}

function renderFilters(): string {
  const s = ctx.state;
  return `<div class="filters">
      <label class="sort">Sắp xếp
        <select data-f="sortBy">
          <option value="id" ${s.sortBy === 'id' ? 'selected' : ''}>Mã lớp</option>
          <option value="time" ${s.sortBy === 'time' ? 'selected' : ''}>Thứ, giờ</option>
          <option value="vacancy" ${s.sortBy === 'vacancy' ? 'selected' : ''}>Còn nhiều chỗ</option>
        </select>
      </label>
      <label class="chk"><input type="checkbox" data-f="hideClash" ${s.hideClash ? 'checked' : ''}> Ẩn lớp bị trùng</label>
      <label class="chk"><input type="checkbox" data-f="hideFull" ${s.hideFull ? 'checked' : ''}> Ẩn lớp đầy, hủy</label>
      <label class="chk"><input type="checkbox" data-f="hideOff" ${s.hideOff ? 'checked' : ''}> Tránh giờ bận</label>
      <div class="days" role="group" aria-label="Chỉ hiện lớp học vào các thứ">${DAYS.map(d => {
        const on = s.days.includes(d);
        return `<button type="button" class="day ${on ? 'on' : ''}" data-day="${d}" aria-pressed="${on}">${d === 8 ? 'CN' : 'T' + d}</button>`;
      }).join('')}</div>
    </div>`;
}

function renderPickers(co: Course, list: Pick[], offS: OffRange[]): string {
  const s = ctx.state;
  const sel = s.sel[co.key] || {};
  const trial = trialPicks().filter(t => t.k === co.key);
  return `<div class="pickers">
    ${renderFilters()}
    ${co.components.map(c => {
      let otherCohort = 0, filtered = 0;
      const isBT = c.id === 'bt';
      if (isBT && !requiredComponents(co, sel).includes(c)) {
        return `<div class="comp"><h4>${esc(c.label)}</h4><div class="empty">Lớp lý thuyết ${esc(sel.main ?? '')} không có lớp bài tập kèm.</div></div>`;
      }
      const pool = isBT ? btFor(c, sel.main) : c.units;
      const rows = sortUnits(pool, s.sortBy).map(u => {
        const trying = trial.some(t => t.cid === c.id && t.u === u.key);
        const on = sel[c.id] === u.key;
        const cl = clashesWith(co, c.id, u, list);
        const hitsOff = unitHitsOff(u, offS);
        if (!on && !trying && !unitAllowed(u, s)) { otherCohort++; return ''; }
        if (!on && !trying && ((s.hideClash && cl.length) || (s.hideFull && (u.full || u.cancelled)) || (s.hideOff && hitsOff) || !unitInDays(u, s.days))) { filtered++; return ''; }
        const tags: string[] = [];
        if (trying) tags.push('<span class="tag trying">phương án đang xem</span>');
        if (u.parent) tags.push(`<span class="tag kem" title="Lớp bài tập này đi kèm lớp lý thuyết ${esc(u.parent)}">kèm LT ${esc(u.parent)}</span>`);
        for (const k of u.cohorts) tags.push(`<span class="tag cohort">${esc(k)}</span>`);
        if (u.forAll) tags.push('<span class="tag cohort">Toàn trường</span>');
        if (u.retake) tags.push('<span class="tag cohort">Học lại</span>');
        u.classes.forEach(x => { if (x.type) tags.push(`<span class="tag">${esc(x.id)}: ${esc(x.type)}</span>`); });
        const dk = u.classes.map(x => (x.max ? `${isNaN(x.dk) ? '?' : x.dk}/${x.max}` : '')).filter(Boolean).join(', ');
        const vac = vacancy(u);
        if (dk) tags.push(`<span class="tag ${u.full ? 'red' : ''}" title="Đăng ký / tối đa">ĐK ${dk}${u.full ? ' · đầy' : isNaN(vac) ? '' : ` · còn ${vac}`}</span>`);
        if (u.cancelled) tags.push('<span class="tag red">Hủy</span>');
        if (hitsOff) tags.push('<span class="tag warn">vào giờ bận</span>');
        if (cl.length) tags.push(`<span class="tag red">Trùng ${esc(clashText(cl))}</span>`);
        else for (const w of warningsWith(co, c.id, u, list)) tags.push(`<span class="tag warn" title="Hai buổi chỉ cách ${w.gap} phút">Sát giờ ${esc(w.item.co.hp)}: ${esc(w.from)} → ${esc(w.to)}</span>`);
        // ghi chú chỉ là tên khóa (vd "K70") đã hiện thành nhãn khóa ở trên
        const notes = [...new Set(u.classes.map(x => x.note).filter(n => n && !u.cohorts.includes(n.trim().toUpperCase().replace(/\s+/g, ''))))];
        if (notes.length) tags.push(`<span class="tag note">${esc(notes.join(' · '))}</span>`);
        return `<button type="button" class="unit ${on ? 'on' : ''} ${trying ? 'trying' : ''} ${cl.length ? 'clash' : ''} ${hitsOff ? 'busy-hit' : ''}" data-act="pick" data-k="${esc(co.key)}" data-c="${c.id}" data-u="${esc(u.key)}" aria-pressed="${on}" aria-label="${on ? 'Bỏ chọn' : 'Chọn'} lớp ${esc(u.key.replace('+', ' và '))}${cl.length ? ', bị trùng lịch' : ''}${hitsOff ? ', vào giờ bận' : ''}">
          <span class="tick" aria-hidden="true"></span>
          <span class="id">${esc(u.key.replace('+', ' + '))}</span>
          <span class="ss">${u.slots.length ? u.slots.map(x => `<div>${esc(slotText(x))}</div>`).join('') : '<div>Chưa có lịch</div>'}</span>
          <span class="tags">${tags.join('')}</span>
        </button>`;
      }).join('');
      const hidden: string[] = [];
      if (otherCohort) hidden.push(`${otherCohort} lớp ${s.cohort ? 'khóa khác' : ''}${s.cohort && s.hideRetake ? ' / ' : ''}${s.hideRetake ? 'học lại' : ''}`);
      if (filtered) hidden.push(`${filtered} lớp theo bộ lọc`);
      const hiddenNote = hidden.length ? ` <small>(ẩn ${hidden.join(', ')})</small>` : '';
      const btNote = isBT ? `<p class="comp-note">${sel.main ? `Chỉ hiện lớp bài tập kèm lớp lý thuyết <b>${esc(sel.main)}</b>.` : 'Chưa chọn lớp lý thuyết: chọn một lớp bài tập sẽ tự chọn lớp lý thuyết đi kèm.'}</p>` : '';
      return `<div class="comp"><h4>${esc(c.label)} · ${pool.length} phương án${hiddenNote}${sel[c.id] ? ` · <a href="#" data-act="unpick" data-k="${esc(co.key)}" data-c="${c.id}">bỏ chọn</a>` : ''}</h4>
        ${btNote}<div class="units" data-list="${esc(co.key)}#${c.id}">${rows || '<div class="empty">Không còn lớp nào sau khi lọc.</div>'}</div></div>`;
    }).join('')}
  </div>`;
}

/** Thêm các học phần theo mã; mã mở ở nhiều chương trình thì hỏi chọn. */
export function addCodes(codes: string[]): void {
  const data = ctx.data;
  if (!data) return;
  const s = ctx.state;
  const miss: string[] = [], multi: Course[][] = [];
  for (const code of new Set(codes)) {
    const found = [...data.courses.values()].filter(co => co.hp === code && (!s.prog || co.prog === s.prog));
    if (!found.length) miss.push(code);
    else if (found.length === 1) addCourse(found[0].key);
    else multi.push(found);
  }
  let html = '';
  if (miss.length) html += `<div>Không có lớp nào của ${esc(miss.join(', '))}${s.prog ? ' trong chương trình ' + esc(s.prog) : ''}.</div>`;
  for (const f of multi) {
    html += `<div>${esc(f[0].hp)} mở ở nhiều chương trình, chọn một:</div><div class="row">${f.map(co => `<button class="small" type="button" data-add="${esc(co.key)}">${esc(co.prog)} (${co.classes.length} lớp)</button>`).join('')}</div>`;
  }
  say(html, true);
  ctx.renderAll();
}

/** Tách các mã học phần từ ô nhập (nhiều mã cách nhau bởi khoảng trắng, dấu phẩy…) */
export const codesIn = (text: string) => text.toUpperCase().split(/[\s,;—]+/).filter(x => CODE_RE.test(x));

/** Thu gọn mọi môn (phím Esc) */
export function collapseAll(): void {
  ctx.state.open = {};
  ctx.preview = null;
  ctx.renderAll();
}

/** Bỏ chọn một thành phần; bỏ lớp lý thuyết thì bỏ luôn lớp bài tập kèm nó */
function unpick(key: string, cid: ComponentId): void {
  const s = ctx.state;
  delete s.sel[key]?.[cid];
  delete s.locks[key]?.[cid];
  if (cid === 'main' && s.sel[key]?.bt) { delete s.sel[key].bt; delete s.locks[key]?.bt; }
}

/** Giữ nguyên vị trí cuộn khi vẽ lại */
function rerender(): void {
  const y = window.scrollY;
  ctx.renderAll();
  window.scrollTo(0, y);
}

export function initCourses(): void {
  const s = ctx.state;
  $('addForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $<HTMLInputElement>('codeInput');
    if (!ctx.data) return say('Hãy mở file TKB trước.');
    const codes = codesIn(input.value);
    if (!codes.length) return say('Nhập mã học phần (vd IT3100) hoặc gõ tên môn rồi chọn trong gợi ý.');
    addCodes(codes);
    input.value = '';
  });
  $('msg').addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-add]');
    if (!b) return;
    addCourse(b.dataset.add!);
    b.remove();
    ctx.renderAll();
  });
  $('recent').addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-recent]');
    if (b) addCodes([b.dataset.recent!]);
  });
  $<HTMLSelectElement>('cohortSel').addEventListener('change', e => {
    s.cohort = (e.target as HTMLSelectElement).value;
    ctx.renderAll();
  });
  $<HTMLInputElement>('hideRetake').addEventListener('change', e => {
    s.hideRetake = (e.target as HTMLInputElement).checked;
    ctx.renderAll();
  });
  $<HTMLSelectElement>('progSel').addEventListener('change', e => {
    s.prog = (e.target as HTMLSelectElement).value;
    save();
  });

  const cl = $('courseList');
  let suppressClick = false; // sau khi chạm giữ để xem trước thì không chọn lớp
  cl.addEventListener('click', e => {
    const day = (e.target as Element).closest<HTMLElement>('[data-day]');
    if (day) {
      const d = +day.dataset.day!;
      s.days = s.days.includes(d) ? s.days.filter(x => x !== d) : [...s.days, d].sort();
      return rerender();
    }
    const b = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!b) return;
    if (suppressClick) { suppressClick = false; e.preventDefault(); return; }
    const key = b.dataset.k!, act = b.dataset.act, cid = b.dataset.c as ComponentId;
    if (act === 'toggle') s.open[key] = !s.open[key];
    if (act === 'del') { s.courses = s.courses.filter(k => k !== key); delete s.sel[key]; delete s.open[key]; delete s.locks[key]; }
    if (act === 'pick' || act === 'unpick' || act === 'del') closeAuto();
    if (act === 'pick') {
      const sel = s.sel[key] || (s.sel[key] = {});
      const co = course(key);
      if (sel[cid] === b.dataset.u) unpick(key, cid);
      else {
        sel[cid] = b.dataset.u;
        if (co && cid === 'bt') {
          // chọn lớp bài tập -> chọn luôn lớp lý thuyết mà nó đi kèm
          const u = co.components.find(c => c.id === 'bt')?.units.find(x => x.key === b.dataset.u);
          if (u?.parent && sel.main !== u.parent) {
            sel.main = u.parent;
            say(`Đã chọn kèm lớp lý thuyết ${u.parent} của lớp bài tập ${u.key}.`);
          }
        }
        if (co) fixSelection(co, sel); // đổi lớp lý thuyết -> bỏ lớp bài tập không còn kèm
      }
      ctx.preview = null;
    }
    if (act === 'unpick') { e.preventDefault(); unpick(key, cid); }
    if (act === 'lock') {
      const l = s.locks[key] || (s.locks[key] = {});
      if (l[cid]) delete l[cid]; else l[cid] = true;
    }
    rerender();
  });
  cl.addEventListener('change', e => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    const f = t.dataset.f;
    if (f === 'sortBy') s.sortBy = t.value as typeof s.sortBy;
    else if (f === 'hideClash' || f === 'hideFull' || f === 'hideOff') s[f] = (t as HTMLInputElement).checked;
    else return;
    rerender();
  });

  // rê chuột lên một phương án -> xem trước trên lưới
  const previewOf = (el: Element | null) => {
    const b = el?.closest<HTMLElement>('.unit');
    return b ? { k: b.dataset.k!, c: b.dataset.c!, u: b.dataset.u! } : null;
  };
  const setPreview = (p: ReturnType<typeof previewOf>) => {
    if (JSON.stringify(p) === JSON.stringify(ctx.preview)) return;
    ctx.preview = p;
    ctx.renderGrid();
  };
  cl.addEventListener('mouseover', e => setPreview(previewOf(e.target as Element)));
  cl.addEventListener('mouseleave', () => setPreview(null));

  // điện thoại: chạm giữ để xem trước, thả tay thì thôi
  let timer = 0;
  cl.addEventListener('touchstart', e => {
    const p = previewOf(e.target as Element);
    if (!p) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => { suppressClick = true; setPreview(p); navigator.vibrate?.(15); }, 450);
  }, { passive: true });
  const cancel = () => { clearTimeout(timer); if (suppressClick) setPreview(null); };
  cl.addEventListener('touchmove', () => clearTimeout(timer), { passive: true });
  cl.addEventListener('touchend', cancel);
  cl.addEventListener('touchcancel', cancel);
  cl.addEventListener('contextmenu', e => { if (suppressClick) e.preventDefault(); });
}

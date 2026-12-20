// Cột trái: chương trình, thêm môn, danh sách môn và các phương án lớp.
import { unitAllowed, type Course } from '../data/model';
import { unitHitsOff } from '../engine/conflict';
import { clashesWith, clashText, colorOf, course, ctx, off, picks, save, slotText, unitOf, warningsWith, type Pick } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';

const CODE_RE = /^[A-Z]{2,4}\d{3,5}[A-Z]?$/;

/** Thêm môn vào danh sách; môn mới mặc định thu gọn (bấm "Chọn lớp" để mở). */
function addCourse(key: string) {
  const s = ctx.state;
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

/** Gợi ý mã học phần */
export function renderList(): void {
  const data = ctx.data;
  if (!data) return;
  const prog = ctx.state.prog;
  const seen = new Set<string>();
  $('codeList').innerHTML = [...data.courses.values()]
    .filter(co => !prog || co.prog === prog)
    .filter(co => !seen.has(co.hp + co.name) && !!seen.add(co.hp + co.name))
    .map(co => `<option value="${esc(co.hp)}">${esc(co.name)}${prog ? '' : ' · ' + esc(co.prog)}</option>`).join('');
}

export function renderSum(): void {
  const s = ctx.state;
  const cos = s.courses.map(course).filter((c): c is Course => !!c);
  const cr = cos.reduce((n, c) => n + (c.credits || 0), 0);
  const done = cos.filter(co => co.components.every(c => s.sel[co.key]?.[c.id])).length;
  $('sum').innerHTML = cos.length
    ? `<div class="stat"><b>${cr}</b><span>tín chỉ</span></div><div class="stat"><b>${cos.length}</b><span>môn</span></div><div class="stat"><b>${done}/${cos.length}</b><span>đủ lớp</span></div>`
    : `<p class="hint">${ctx.data ? 'Chưa có môn nào. Nhập mã học phần ở trên.' : 'Mở file TKB để bắt đầu.'}</p>`;
}

export function renderCourses(): void {
  const s = ctx.state;
  const list = picks();
  const offS = off();
  $('courseList').innerHTML = s.courses.map(key => {
    const co = course(key);
    if (!co) {
      return `<article class="course missing"><div class="course-head"><span class="bar"></span><div><h3>${esc(key.split('|')[0])}</h3><div class="meta">Không có trong file hiện tại.</div></div><div class="btns"><button class="small ghost" data-act="del" data-k="${esc(key)}">Xóa</button></div></div></article>`;
    }
    const sel = s.sel[key] || {};
    const states = co.components.map(c => {
      const id = sel[c.id];
      const u = id ? unitOf(co, c.id, id) : undefined;
      if (!u) return `<span class="state warn">${esc(c.label)}: chưa chọn</span>`;
      const cl = clashesWith(co, c.id, u, list);
      const wn = cl.length ? [] : warningsWith(co, c.id, u, list);
      return `<span class="state ${cl.length ? 'warn' : 'ok'}">${esc(c.label)}: ${esc(u.key.replace('+', ' + '))}${cl.length ? ' · trùng ' + esc(clashText(cl)) : ''}</span>` +
        (wn.length ? `<span class="state soft">Sát giờ, khác khu: ${esc(wn.map(w => `${w.from} → ${w.to}`).join(', '))}</span>` : '');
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
}

function renderPickers(co: Course, list: Pick[], offS: Set<string>): string {
  const s = ctx.state;
  const sel = s.sel[co.key] || {};
  return `<div class="pickers">
    <div class="filters">
      <label class="chk"><input type="checkbox" data-f="hideClash" ${s.hideClash ? 'checked' : ''}> Ẩn lớp bị trùng</label>
      <label class="chk"><input type="checkbox" data-f="hideFull" ${s.hideFull ? 'checked' : ''}> Ẩn lớp đầy, lớp hủy</label>
    </div>
    ${co.components.map(c => {
      let otherCohort = 0;
      const rows = c.units.map(u => {
        const on = sel[c.id] === u.key;
        const cl = clashesWith(co, c.id, u, list);
        if (!on && !unitAllowed(u, s)) { otherCohort++; return ''; }
        if (!on && ((s.hideClash && cl.length) || (s.hideFull && (u.full || u.cancelled)))) return '';
        const tags: string[] = [];
        for (const k of u.cohorts) tags.push(`<span class="tag cohort">${esc(k)}</span>`);
        if (u.forAll) tags.push('<span class="tag cohort">Toàn trường</span>');
        if (u.retake) tags.push('<span class="tag cohort">Học lại</span>');
        u.classes.forEach(x => { if (x.type) tags.push(`<span class="tag">${esc(x.id)}: ${esc(x.type)}</span>`); });
        const dk = u.classes.map(x => (x.max ? `${isNaN(x.dk) ? '?' : x.dk}/${x.max}` : '')).filter(Boolean).join(', ');
        if (dk) tags.push(`<span class="tag ${u.full ? 'red' : ''}">ĐK ${dk}${u.full ? ' · đầy' : ''}</span>`);
        if (u.cancelled) tags.push('<span class="tag red">Hủy</span>');
        if (unitHitsOff(u, offS)) tags.push('<span class="tag">vào buổi muốn nghỉ</span>');
        if (cl.length) tags.push(`<span class="tag red">Trùng ${esc(clashText(cl))}</span>`);
        else for (const w of warningsWith(co, c.id, u, list)) tags.push(`<span class="tag warn" title="Hai buổi chỉ cách ${w.gap} phút">Sát giờ ${esc(w.item.co.hp)}: ${esc(w.from)} → ${esc(w.to)}</span>`);
        const notes = [...new Set(u.classes.map(x => x.note).filter(Boolean))];
        if (notes.length) tags.push(`<span class="tag note">${esc(notes.join(' · '))}</span>`);
        return `<button type="button" class="unit ${on ? 'on' : ''} ${cl.length ? 'clash' : ''}" data-act="pick" data-k="${esc(co.key)}" data-c="${c.id}" data-u="${esc(u.key)}" aria-pressed="${on}">
          <span class="tick" aria-hidden="true"></span>
          <span class="id">${esc(u.key.replace('+', ' + '))}</span>
          <span class="ss">${u.slots.length ? u.slots.map(x => `<div>${esc(slotText(x))}</div>`).join('') : '<div>Chưa có lịch</div>'}</span>
          <span class="tags">${tags.join('')}</span>
        </button>`;
      }).join('');
      const hiddenNote = otherCohort ? ` <small>(ẩn ${otherCohort} lớp ${s.cohort ? 'khóa khác' : ''}${s.cohort && s.hideRetake ? ' / ' : ''}${s.hideRetake ? 'học lại' : ''})</small>` : '';
      return `<div class="comp"><h4>${esc(c.label)} · ${c.units.length} phương án${hiddenNote}${sel[c.id] ? ` · <a href="#" data-act="unpick" data-k="${esc(co.key)}" data-c="${c.id}">bỏ chọn</a>` : ''}</h4>
        <div class="units">${rows || '<div class="empty">Không còn lớp nào sau khi lọc.</div>'}</div></div>`;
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

export function initCourses(): void {
  const s = ctx.state;
  $('addForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $<HTMLInputElement>('codeInput');
    if (!ctx.data) return say('Hãy mở file TKB trước.');
    const codes = input.value.toUpperCase().split(/[\s,;—-]+/).filter(x => CODE_RE.test(x));
    if (!codes.length) return say('Nhập mã học phần, ví dụ IT3100.');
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
    renderList();
    save();
  });

  const cl = $('courseList');
  cl.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!b) return;
    const key = b.dataset.k!, act = b.dataset.act;
    if (act === 'toggle') s.open[key] = !s.open[key];
    if (act === 'del') { s.courses = s.courses.filter(k => k !== key); delete s.sel[key]; delete s.open[key]; }
    if (act === 'pick') {
      const sel = s.sel[key] || (s.sel[key] = {});
      const c = b.dataset.c as 'main' | 'tn';
      if (sel[c] === b.dataset.u) delete sel[c]; else sel[c] = b.dataset.u;
      ctx.preview = null;
    }
    if (act === 'unpick') { e.preventDefault(); delete s.sel[key]?.[b.dataset.c as 'main' | 'tn']; }
    const y = window.scrollY;
    ctx.renderAll();
    window.scrollTo(0, y);
  });
  cl.addEventListener('change', e => {
    const t = e.target as HTMLInputElement;
    const f = t.dataset.f as 'hideClash' | 'hideFull' | undefined;
    if (!f) return;
    s[f] = t.checked;
    ctx.renderAll();
  });
  // rê chuột lên một phương án -> xem trước trên lưới
  cl.addEventListener('mouseover', e => {
    const b = (e.target as Element).closest<HTMLElement>('.unit');
    const p = b ? { k: b.dataset.k!, c: b.dataset.c!, u: b.dataset.u! } : null;
    if (JSON.stringify(p) === JSON.stringify(ctx.preview)) return;
    ctx.preview = p;
    ctx.renderGrid();
  });
  cl.addEventListener('mouseleave', () => { if (ctx.preview) { ctx.preview = null; ctx.renderGrid(); } });
}

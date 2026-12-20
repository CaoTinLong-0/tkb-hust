// Thanh phương án A / B / C…: chuyển, thêm, nhân bản, đổi tên, xóa, so sánh nhanh.
import type { Course, Unit } from '../data/model';
import { unitsClash } from '../engine/conflict';
import { scheduleStats } from '../engine/search';
import { addPlan, duplicatePlan, removePlan, renamePlan, switchPlan, syncPlan, type PlanData } from '../export/plans';
import { closeAuto } from './auto';
import { ctx } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';

let editing = -1;
let comparing = false;

/** Lớp đã chọn của một phương án (theo file đang mở) */
function unitsOfPlan(p: PlanData): { cos: Course[]; units: Unit[] } {
  const cos: Course[] = [], units: Unit[] = [];
  for (const key of p.courses) {
    const co = ctx.data?.courses.get(key);
    if (!co) continue;
    cos.push(co);
    for (const c of co.components) {
      const k = p.sel[key]?.[c.id];
      const u = k ? c.units.find(x => x.key === k) : undefined;
      if (u) units.push(u);
    }
  }
  return { cos, units };
}

function compareHtml(): string {
  const s = ctx.state;
  const rows = s.plans.map((p, i) => {
    const { cos, units } = unitsOfPlan(p);
    const cr = cos.reduce((n, c) => n + (c.credits || 0), 0);
    const done = cos.filter(co => co.components.every(c => p.sel[co.key]?.[c.id])).length;
    let clash = 0;
    for (let a = 0; a < units.length; a++) for (let b = a + 1; b < units.length; b++) if (unitsClash(units[a], units[b])) clash++;
    const st = units.length ? scheduleStats(units) : { days: 0, gapMin: 0, early: 0, evening: 0, full: 0 };
    return `<tr class="${i === s.plan ? 'on' : ''}" data-plan="${i}">
      <th scope="row">${esc(p.name)}</th><td>${cr}</td><td>${done}/${cos.length}</td>
      <td class="${clash ? 'bad' : ''}">${clash}</td><td>${st.days}</td><td>${Math.round(st.gapMin / 6) / 10}</td><td>${st.early}</td><td>${st.evening}</td><td>${st.full}</td></tr>`;
  }).join('');
  return `<table class="cmp"><caption>So sánh các phương án (bấm một dòng để mở)</caption>
    <thead><tr><th>Phương án</th><th>Tín chỉ</th><th>Đủ lớp</th><th>Trùng</th><th>Ngày lên trường</th><th>Giờ trống</th><th>Tiết 1</th><th>Buổi tối</th><th>Lớp đầy</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

export function renderPlans(): void {
  const s = ctx.state;
  syncPlan(s);
  $('plans').innerHTML = `<div class="tabs" role="tablist" aria-label="Phương án thời khóa biểu">${s.plans.map((p, i) => i === editing
    ? `<input class="tab-edit" id="planName" value="${esc(p.name)}" maxlength="40" aria-label="Tên phương án">`
    : `<button type="button" role="tab" class="tab ${i === s.plan ? 'on' : ''}" aria-selected="${i === s.plan}" data-plan="${i}">${esc(p.name)}</button>`).join('')}</div>
    <div class="plan-acts">
      <button type="button" class="small" data-pact="new" title="Phương án mới, trống">+ Mới</button>
      <button type="button" class="small" data-pact="dup" title="Chép phương án đang mở">Nhân bản</button>
      <button type="button" class="small" data-pact="rename">Đổi tên</button>
      <button type="button" class="small" data-pact="del" ${s.plans.length < 2 ? 'disabled' : ''}>Xóa</button>
      <button type="button" class="small ${comparing ? 'on' : ''}" data-pact="cmp" aria-expanded="${comparing}" aria-controls="planCmp">So sánh</button>
    </div>`;
  const cmp = $('planCmp');
  cmp.hidden = !comparing;
  if (comparing) cmp.innerHTML = compareHtml();
  if (editing >= 0) {
    const el = $<HTMLInputElement>('planName');
    el.focus();
    el.select();
  }
}

function go(i: number): void {
  closeAuto();
  switchPlan(ctx.state, i);
  ctx.preview = null;
  ctx.renderAll();
}

function commitRename(save: boolean): void {
  if (editing < 0) return;
  const el = document.getElementById('planName') as HTMLInputElement | null;
  if (save && el) renamePlan(ctx.state, editing, el.value);
  editing = -1;
  ctx.renderAll();
}

export function initPlans(): void {
  const s = ctx.state;
  syncPlan(s);
  $('plans').addEventListener('click', e => {
    const t = e.target as Element;
    const tab = t.closest<HTMLElement>('[data-plan]');
    if (tab) return go(+tab.dataset.plan!);
    const act = t.closest<HTMLElement>('[data-pact]')?.dataset.pact;
    if (!act) return;
    if (act === 'new') { closeAuto(); addPlan(s); say(`Đã tạo phương án ${s.plans[s.plan].name}.`); }
    if (act === 'dup') { closeAuto(); duplicatePlan(s); say(`Đã nhân bản thành “${s.plans[s.plan].name}”.`); }
    if (act === 'rename') editing = s.plan;
    if (act === 'del') {
      const name = s.plans[s.plan].name;
      if (!confirm(`Xóa phương án “${name}”?`)) return;
      closeAuto();
      removePlan(s, s.plan);
      say(`Đã xóa phương án “${name}”.`);
    }
    if (act === 'cmp') comparing = !comparing;
    ctx.renderAll();
  });
  $('plans').addEventListener('keydown', e => {
    if (!(e.target as Element).matches('#planName')) return;
    if (e.key === 'Enter') { e.preventDefault(); commitRename(true); }
    if (e.key === 'Escape') { e.stopPropagation(); commitRename(false); }
  });
  $('plans').addEventListener('focusout', e => { if ((e.target as Element).matches('#planName')) commitRename(true); });
  $('planCmp').addEventListener('click', e => {
    const tr = (e.target as Element).closest<HTMLElement>('[data-plan]');
    if (tr) go(+tr.dataset.plan!);
  });
}

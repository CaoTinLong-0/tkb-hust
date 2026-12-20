// Tự xếp: chạy tìm kiếm trong worker, duyệt các phương án (Trước / Sau), Áp dụng hoặc Hủy.
import { btFor, makeUnit, requiredComponents, unitAllowed, type ComponentId, type Unit } from '../data/model';
import { runSearch, type SearchJob } from '../engine/run-search';
import { unitsClash } from '../engine/conflict';
import { scheduleStats, type Blocked, type FixedPick, type Prefs, type SearchGroup, type Solution } from '../engine/search';
import { course, ctx, off, picks, save, trialPicks, unitOf } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';

let job: SearchJob | null = null;
const label = (hp: string, cid: ComponentId) => hp + (cid === 'tn' ? ' (TN)' : cid === 'bt' ? ' (BT)' : '');
let all: Solution[] = []; // mọi phương án tìm được
let sols: Solution[] = []; // các phương án còn hợp với lớp người dùng tự chọn thêm
let at = 0;

const box = () => $('autoBox');
const fmtH = (min: number) => (min % 60 ? (min / 60).toFixed(1).replace('.', ',') : String(min / 60));
const btns = (running: boolean) => {
  $('autoStop').hidden = !running;
  for (const id of ['autoPrev', 'autoNext', 'autoApply']) $(id).hidden = running;
};

/** Các lớp chưa áp dụng của một phương án */
const unitsOf = (s: Solution) => trialPicks(s.pick).map(t => unitOf(course(t.k)!, t.cid, t.u)).filter(u => !!u);

/** Ghi thông tin phương án đang xem lên khung duyệt (chưa vẽ lại lịch) */
function describe(): void {
  const s = sols[at];
  if (!s) return;
  ctx.trial = s.pick;
  box().hidden = false;
  btns(false);
  $('autoTitle').textContent = `Phương án ${at + 1}/${sols.length}`;
  const mine = unitsOf(s), chosen = picks().map(p => p.u);
  const st = scheduleStats([...chosen, ...mine]);
  const bad = mine.filter(u => chosen.some(v => unitsClash(u, v))).length;
  $('autoStats').textContent = [
    bad ? `${bad} lớp trùng với lớp bạn chọn` : '',
    `${st.days} ngày lên trường`,
    st.gapMin ? `trống ${fmtH(st.gapMin)} giờ` : 'không giờ trống',
    st.early ? `${st.early} buổi tiết 1` : '',
    st.evening ? `${st.evening} buổi tối` : '',
    st.full ? `${st.full} lớp đã đầy` : '',
  ].filter(Boolean).join(' · ');
  $<HTMLButtonElement>('autoPrev').disabled = at === 0;
  $<HTMLButtonElement>('autoNext').disabled = at === sols.length - 1;
}

function show(): void {
  describe();
  ctx.renderAll();
}

/** Người dùng tự chọn / bỏ một lớp khi đang xem phương án: giữ phương án, chỉ thay phần vừa chọn.
 *  Phương án khác thì bỏ bớt cái trùng với lớp vừa chọn và cái giống hệt nhau. Nơi gọi tự vẽ lại. */
export function syncAuto(): void {
  const cur = sols[at];
  if (job || !cur || !trialPicks().length) return closeAuto();
  const chosen = picks().map(p => p.u);
  const id = (s: Solution) => JSON.stringify(trialPicks(s.pick));
  const seen = new Set([id(cur)]);
  sols = all.filter(s => {
    if (s === cur) return true;
    const k = id(s);
    if (seen.has(k) || unitsOf(s).some(u => chosen.some(v => unitsClash(u, v)))) return false;
    seen.add(k);
    return true;
  });
  at = sols.indexOf(cur);
  describe();
}

/** Đóng khung duyệt phương án */
export function closeAuto(): void {
  job?.stop();
  job = null;
  all = sols = [];
  if (!ctx.trial && box().hidden) return;
  ctx.trial = null;
  box().hidden = true;
  ctx.renderAll();
}

/** Giải thích vì sao không xếp được (chữ từ file Excel đều được escape) */
export function blockedHtml(b: Blocked[]): string {
  return b.map(x => {
    const name = esc(x.label);
    if (!x.total) return `<div><b>${name}</b>: không có lớp nào hợp khóa / bộ lọc học lại.</div>`;
    const parts = x.reasons.map(r =>
      r.kind === 'clash' ? `${r.n} lớp trùng với ${esc(r.by.join(', '))}`
      : r.kind === 'off' ? `${r.n} lớp vào giờ bận`
      : r.kind === 'full' ? `${r.n} lớp đã đầy`
      : `${r.n} lớp bị hủy`);
    return `<div><b>${name}</b> bị chặn: ${parts.join('; ')}.</div>`;
  }).join('') + '<div class="hint">Thử bỏ chọn / mở khóa lớp gây chặn, bớt giờ bận, hoặc bỏ “Bỏ qua lớp đã đầy”.</div>';
}

function start(): void {
  const s = ctx.state;
  if (!ctx.data || !s.courses.length) return say('Thêm môn trước khi tự xếp.');
  closeAuto();
  const list = picks();
  const fixed: FixedPick[] = list.map(p => ({ ref: p.co.key + '#' + p.c.id, label: label(p.co.hp, p.c.id), u: p.u }));
  const groups: SearchGroup[] = [];
  for (const key of s.courses) {
    const co = course(key);
    if (!co) continue;
    const sel = s.sel[key] ?? {};
    const ok = (u: Unit) => unitAllowed(u, s);
    const bt = co.components.find(c => c.id === 'bt');
    for (const c of requiredComponents(co, sel)) {
      if (sel[c.id] && list.some(p => p.co.key === key && p.c.id === c.id)) continue;
      if (c.id === 'main' && bt && !sel.bt) {
        // chưa chọn cả lý thuyết lẫn bài tập: xếp theo cặp (LT, BT kèm nó); LT không có BT thì đứng một mình
        const units = c.units.filter(ok).flatMap(lt => {
          const kids = btFor(bt, lt.key);
          return kids.length ? kids.filter(ok).map(k => makeUnit([...lt.classes, ...k.classes])) : [lt];
        });
        groups.push({ ref: key + '#main+bt', label: co.hp, units });
      } else if (c.id === 'main' && sel.bt) {
        const parent = bt?.units.find(u => u.key === sel.bt)?.parent;
        groups.push({ ref: key + '#main', label: label(co.hp, 'main'), units: c.units.filter(u => ok(u) && (!parent || u.key === parent)) });
      } else if (c.id === 'bt') {
        if (!sel.main) continue; // đã xếp cùng lớp lý thuyết ở trên
        groups.push({ ref: key + '#bt', label: label(co.hp, 'bt'), units: btFor(c, sel.main).filter(ok) });
      } else {
        groups.push({ ref: key + '#' + c.id, label: label(co.hp, c.id), units: c.units.filter(ok) });
      }
    }
  }
  if (!groups.length) return say('Tất cả môn đã có lớp. Bỏ chọn môn nào muốn xếp lại (lớp đã khóa sẽ giữ nguyên) rồi bấm lại.');
  say('');
  box().hidden = false;
  btns(true);
  $('autoTitle').textContent = 'Đang tìm phương án…';
  $('autoStats').textContent = `${groups.length} thành phần cần xếp, giữ ${fixed.length} lớp đã chọn`;
  const t0 = performance.now();
  job = runSearch({ groups, fixed, off: off(), skipFull: s.skipFull, prefs: s.prefs }, (steps, best) => {
    $('autoStats').textContent = `Đã thử ${steps.toLocaleString('vi-VN')} tổ hợp · có ${best.length} phương án`;
  });
  const mine = job;
  job.promise.then(r => {
    if (job !== mine) return; // đã bị hủy / chạy lại
    job = null;
    all = sols = r.solutions;
    at = 0;
    if (sols.length) {
      show();
      if (!r.complete) say(`Dừng sau ${Math.round((performance.now() - t0) / 100) / 10} giây; đây là ${sols.length} phương án tốt nhất tìm được tới lúc đó.`);
      return;
    }
    box().hidden = true;
    ctx.trial = null;
    if (r.blocked.length) say(blockedHtml(r.blocked), true);
    else say(r.complete ? 'Không có cách xếp nào không trùng.' : 'Quá nhiều tổ hợp mà chưa tìm được cách xếp. Hãy chọn tay vài môn rồi tự xếp tiếp.');
  }).catch(e => {
    job = null;
    box().hidden = true;
    say('Lỗi khi tự xếp: ' + (e instanceof Error ? e.message : String(e)));
  });
}

function apply(): void {
  const s = sols[at];
  if (!s) return;
  const list = trialPicks(s.pick), n = list.length;
  for (const { k, cid, u } of list) {
    const sel = (ctx.state.sel[k] ||= {});
    sel[cid] = u;
    const lt = cid === 'bt' && unitOf(course(k)!, cid, u)?.parent;
    if (lt) sel.main = lt; // lớp bài tập luôn đi cùng lớp lý thuyết của nó
  }
  closeAuto();
  say(`Đã áp dụng phương án: xếp ${n} lớp.`);
  ctx.renderAll();
}

export function renderPrefs(): void {
  const p = ctx.state.prefs;
  for (const el of document.querySelectorAll<HTMLInputElement>('[data-pref]')) el.checked = p[el.dataset.pref as keyof Prefs];
}

export function initAuto(): void {
  $('autoBtn').addEventListener('click', start);
  $('autoStop').addEventListener('click', () => job?.stop());
  $('autoPrev').addEventListener('click', () => { if (at > 0) { at--; show(); } });
  $('autoNext').addEventListener('click', () => { if (at < sols.length - 1) { at++; show(); } });
  $('autoApply').addEventListener('click', apply);
  $('autoClose').addEventListener('click', closeAuto);
  $('prefs').addEventListener('change', e => {
    const el = e.target as HTMLInputElement;
    ctx.state.prefs[el.dataset.pref as keyof Prefs] = el.checked;
    save();
  });
  renderPrefs();
}

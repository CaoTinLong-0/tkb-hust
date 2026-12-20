// Bảng lớp đã chọn, buổi muốn nghỉ, và các nút công cụ (tự xếp, bỏ chọn, sao chép, in).
import type { ComponentId } from '../data/model';
import { closeAuto } from './auto';
import { ctx, DAYS, off, picks, save, slotText } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';

export function renderPicked(): void {
  const list = picks();
  if (!list.length) { $('picked').innerHTML = ''; return; }
  $('picked').innerHTML = `<h2>Lớp đã chọn</h2><table class="stack"><thead><tr><th>Mã HP</th><th>Tên học phần</th><th>Mã lớp</th><th>Lịch học</th></tr></thead><tbody>${
    list.map(p => p.u.classes.map(x => `<tr><td data-l="Mã HP">${esc(p.co.hp)}</td><td data-l="Tên">${esc(p.co.name)}</td><td data-l="Mã lớp"><b>${esc(x.id)}</b>${x.type ? ' · ' + esc(x.type) : ''}</td><td data-l="Lịch">${x.slots.map(s => esc(slotText(s))).join('<br>') || 'Chưa có lịch'}</td></tr>`).join('')).join('')
  }</tbody></table>`;
}

export function renderOff(): void {
  const o = off();
  $('offDays').innerHTML = DAYS.map(d => `<div class="col"><b>${d === 8 ? 'CN' : 'T' + d}</b>${([['s', 'Sáng'], ['c', 'Chiều']] as const).map(([h, n]) => `<button type="button" class="${o.has(d + h) ? 'on' : ''}" data-off="${d + h}" aria-pressed="${o.has(d + h)}">Nghỉ ${n.toLowerCase()}</button>`).join('')}</div>`).join('');
  $<HTMLInputElement>('skipFull').checked = !!ctx.state.skipFull;
}

export function initTools(): void {
  const s = ctx.state;
  $('offDays').addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-off]');
    if (!b) return;
    const o = off();
    const k = b.dataset.off!;
    if (o.has(k)) o.delete(k); else o.add(k);
    s.off = [...o];
    ctx.renderAll();
  });
  $<HTMLInputElement>('skipFull').addEventListener('change', e => { s.skipFull = (e.target as HTMLInputElement).checked; save(); });

  // bỏ chọn tất cả, trừ các lớp đã khóa
  $('clearBtn').addEventListener('click', () => {
    closeAuto();
    for (const key of Object.keys(s.sel)) {
      for (const cid of Object.keys(s.sel[key]) as ComponentId[]) if (!s.locks[key]?.[cid]) delete s.sel[key][cid];
    }
    const kept = Object.values(s.locks).reduce((n, l) => n + Object.values(l).filter(Boolean).length, 0);
    say(kept ? `Đã bỏ chọn; giữ ${kept} lớp đang khóa.` : '');
    ctx.renderAll();
  });
  $('copyBtn').addEventListener('click', async () => {
    const ids = [...new Set(picks().flatMap(p => p.u.classes.map(x => x.id)))];
    if (!ids.length) return say('Chưa chọn lớp nào.');
    const text = ids.join('\n');
    try { await navigator.clipboard.writeText(text); say(`Đã sao chép ${ids.length} mã lớp.`); }
    catch { say(`<div>Mã lớp đã chọn:</div><textarea rows="${Math.min(ids.length, 10)}" style="width:100%" readonly>${esc(text)}</textarea>`, true); }
  });
  $('printBtn').addEventListener('click', () => { try { window.print(); } catch { /* không in được */ } });
}

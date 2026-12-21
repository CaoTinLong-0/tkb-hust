// Chia sẻ link, xuất ảnh PNG, lịch .ics, bảng Excel, in.
import { buildIcs, isDate, type IcsSession } from '../export/ics';
import { addPlan } from '../export/plans';
import { drawSchedule, type PngBlock } from '../export/png';
import { parseShareHash, restoreFromIds, shareHash } from '../export/share';
import { slotsClash } from '../engine/conflict';
import { closeAuto } from './auto';
import { colorOf, ctx, picks, save } from './ctx';
import { $, esc } from './dom';
import { say } from './msg';
import { current } from './theme';

let pending: string[] | null = null;

const ids = () => [...new Set(picks().flatMap(p => p.u.classes.map(x => x.id)))];
const planName = () => ctx.state.plans[ctx.state.plan]?.name ?? 'A';
/** Tổng tín chỉ (mỗi môn tính một lần) */
const credits = (list = picks()) => list.reduce((n, p, i) => n + (list.findIndex(q => q.co.key === p.co.key) === i ? p.co.credits || 0 : 0), 0);
const safeName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tkb';

function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

async function copy(text: string, ok: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    say(ok);
  } catch {
    say(`<div>${esc(label)}</div><textarea rows="3" style="width:100%" readonly>${esc(text)}</textarea>`, true);
  }
}

/** Áp dụng link chia sẻ (khi đã có file TKB): mở thành một phương án mới, không ghi đè phương án đang có */
export function applyShare(): void {
  const list = pending ?? parseShareHash(location.hash);
  if (!list) return;
  if (!ctx.data) {
    pending = list;
    say('Link chia sẻ có ' + list.length + ' mã lớp. Mở file TKB (cùng file với người gửi) để xem.');
    return;
  }
  pending = null;
  history.replaceState(null, '', location.pathname + location.search);
  if (!list.length) return;
  const r = restoreFromIds(list, ctx.data.courses.values());
  if (!r.courses.length) {
    say(`Không tìm thấy lớp nào trong link chia sẻ (${esc(list.slice(0, 8).join(', '))}${list.length > 8 ? '…' : ''}) ở file đang mở.`, true);
    return;
  }
  closeAuto();
  const s = ctx.state;
  addPlan(s, { courses: r.courses, sel: r.sel, locks: {} }, 'Được chia sẻ');
  say(`Đã mở ${list.length - r.missing.length} lớp từ link chia sẻ vào phương án “${esc(s.plans[s.plan].name)}”.` +
    (r.missing.length ? ` Không có trong file: ${esc(r.missing.join(', '))}.` : ''), true);
  ctx.renderAll();
}

function exportIcs(): void {
  const list = picks();
  if (!list.length) return say('Chưa chọn lớp nào.');
  const input = $<HTMLInputElement>('termStart');
  if (!isDate(input.value)) { input.focus(); return say('Nhập ngày bắt đầu kỳ (thứ Hai của tuần 1) trước khi xuất lịch.'); }
  // lùi về thứ Hai của tuần chứa ngày đã nhập
  const d = new Date(input.value + 'T00:00:00Z');
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  const monday = d.toISOString().slice(0, 10);
  let maxWeek = 0;
  if (ctx.data) for (const c of ctx.data.classes.values()) for (const s of c.slots) for (const w of s.weeks) if (w > maxWeek && w < 60) maxWeek = w;
  const allWeeks = Array.from({ length: maxWeek || 18 }, (_, i) => i + 1);
  const sessions: IcsSession[] = list.flatMap(p => p.u.slots.map(s => ({
    uid: s.classId,
    title: `${p.co.hp} ${p.co.name}${s.type ? ' · ' + s.type : ''}`,
    description: `Mã lớp ${s.classId}${s.type ? ' (' + s.type + ')' : ''}${s.weeksText ? '\nTuần học: ' + s.weeksText : ''}`,
    location: s.room,
    day: s.day, start: s.start, end: s.end,
    weeks: s.weeks.size ? [...s.weeks] : allWeeks,
  })));
  const ics = buildIcs(sessions, monday);
  const events = (ics.match(/BEGIN:VEVENT/g) || []).length;
  download(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `tkb-${safeName(planName())}.ics`);
  say(`Đã tải lịch .ics (${events} buổi học, tuần 1 bắt đầu thứ Hai ${monday.split('-').reverse().join('/')}).` +
    (back ? ' Ngày đã nhập không phải thứ Hai nên đã lùi về thứ Hai cùng tuần.' : '') +
    ' Mở Google Calendar → Cài đặt → Nhập để thêm vào lịch.');
}

async function exportPng(): Promise<void> {
  const list = picks();
  if (!list.length) return say('Chưa chọn lớp nào.');
  // canvas không tự chờ font: nạp trước để ảnh dùng đúng Archivo
  try { await Promise.all([400, 500, 800, 900].map(w => document.fonts.load(`${w} 14px "Archivo Variable"`, 'Thời khóa biểu'))); } catch { /* dùng font dự phòng */ }
  const week = ctx.state.week;
  const blocks: PngBlock[] = [];
  for (const p of list) for (const s of p.u.slots) {
    if (week && s.weeks.size && !s.weeks.has(week)) continue;
    blocks.push({ day: s.day, start: s.start, end: s.end, color: colorOf(p.co.key), title: p.co.hp, lines: [`${s.classId}${s.type ? ' · ' + s.type : ''}`, s.room, s.weeksText ? 'T.' + s.weeksText : ''].filter(Boolean),
      clash: list.some(q => q !== p && q.u.slots.some(t => slotsClash(s, t))) });
  }
  const cr = credits(list);
  const dark = current() === 'dark';
  const cv = drawSchedule(blocks, {
    title: `Thời khóa biểu · ${planName()}`,
    subtitle: `${cr} tín chỉ · ${ids().length} lớp${week ? ' · tuần ' + week : ''}${ctx.state.fileName ? ' · ' + ctx.state.fileName : ''}`,
    dark,
  });
  cv.toBlob(b => {
    if (!b) return say('Trình duyệt không tạo được ảnh.');
    download(b, `tkb-${safeName(planName())}.png`);
    say('Đã tải ảnh thời khóa biểu.');
  }, 'image/png');
}

async function exportXlsx(): Promise<void> {
  const list = picks();
  if (!list.length) return say('Chưa chọn lớp nào.');
  let mod: typeof import('../export/xlsx');
  // SheetJS chỉ nạp khi bấm xuất, trang mở ra không nặng thêm
  try { mod = await import('../export/xlsx'); } catch { return say('Không tải được phần xuất Excel. Kiểm tra mạng rồi thử lại.'); }
  const bytes = mod.buildXlsx(list.map(p => ({ key: p.co.key, hp: p.co.hp, name: p.co.name, credits: p.co.credits, classes: p.u.classes })), {
    title: `Thời khóa biểu · ${planName()}`,
    subtitle: `${credits(list)} tín chỉ · ${ids().length} lớp${ctx.state.fileName ? ' · ' + ctx.state.fileName : ''}`,
  });
  download(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `tkb-${safeName(planName())}.xlsx`);
  say('Đã tải bảng Excel (sheet “Danh sách lớp” và “Lịch tuần”).');
}

export function initShare(): void {
  const s = ctx.state;
  $<HTMLInputElement>('termStart').value = s.termStart;
  $('termStart').addEventListener('change', e => { s.termStart = (e.target as HTMLInputElement).value; save(); });
  $('shareBtn').addEventListener('click', () => {
    const list = ids();
    if (!list.length) return say('Chưa chọn lớp nào để chia sẻ.');
    const url = location.origin + location.pathname + shareHash(list);
    void copy(url, `Đã sao chép link chia sẻ ${list.length} lớp. Người nhận mở link và cùng file TKB là thấy.`, 'Link chia sẻ:');
  });
  $('icsBtn').addEventListener('click', exportIcs);
  $('xlsxBtn').addEventListener('click', () => void exportXlsx());
  $('pngBtn').addEventListener('click', () => void exportPng());
  window.addEventListener('hashchange', applyShare);
}

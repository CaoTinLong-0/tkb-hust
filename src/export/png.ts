// Vẽ thời khóa biểu ra canvas để tải ảnh PNG (không cần thư viện chụp màn hình).
import { assignLanes } from '../engine/lanes';

export interface PngBlock { day: number; start: number; end: number; color: string; title: string; lines: string[]; clash?: boolean }
export interface PngOptions { title: string; subtitle?: string; dark?: boolean; scale?: number }

const DAYS = [2, 3, 4, 5, 6, 7, 8];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function drawSchedule(blocks: PngBlock[], o: PngOptions): HTMLCanvasElement {
  const scale = o.scale ?? 2;
  const C = o.dark
    ? { bg: '#10162f', head: '#0a0d1c', ink: '#ffffff', mute: '#b3b5bd', line: '#2e3352' }
    : { bg: '#ffffff', head: '#10162f', ink: '#10162f', mute: '#5c6070', line: '#d6d7dc' };
  const days = blocks.some(b => b.day === 8) ? DAYS : DAYS.slice(0, 6);
  let top = 6 * 60 + 30, bot = 17 * 60 + 30;
  for (const b of blocks) { top = Math.min(top, Math.floor(b.start / 60) * 60); bot = Math.max(bot, Math.ceil(b.end / 60) * 60); }
  const W = 1200, padX = 24, timeW = 48, titleH = o.subtitle ? 74 : 54, headH = 34, hourH = 58;
  const colW = (W - padX * 2 - timeW) / days.length;
  const H = titleH + headH + ((bot - top) / 60) * hourH + 40;
  const cv = document.createElement('canvas');
  cv.width = W * scale;
  cv.height = H * scale;
  const g = cv.getContext('2d')!;
  g.scale(scale, scale);
  const font = (w: number, px: number) => `${w} ${px}px "Archivo Variable", Archivo, "Helvetica Neue", Arial, sans-serif`;
  const fit = (t: string, max: number) => {
    if (g.measureText(t).width <= max) return t;
    while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  };

  g.fillStyle = C.bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = C.ink;
  g.font = font(800, 22);
  g.textBaseline = 'top';
  g.fillText(fit(o.title, W - padX * 2), padX, 18);
  if (o.subtitle) { g.fillStyle = C.mute; g.font = font(500, 14); g.fillText(fit(o.subtitle, W - padX * 2), padX, 48); }

  const x0 = padX + timeW, y0 = titleH + headH;
  const y = (m: number) => y0 + ((m - top) / 60) * hourH;
  // dòng tên thứ
  g.fillStyle = C.head;
  g.fillRect(padX, titleH, W - padX * 2, headH);
  g.fillStyle = '#ffffff';
  g.font = font(800, 14);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  days.forEach((d, i) => g.fillText(d === 8 ? 'CN' : 'T' + d, x0 + colW * (i + 0.5), titleH + headH / 2));
  // đường kẻ giờ
  g.textAlign = 'right';
  g.font = font(600, 11);
  for (let m = Math.ceil(top / 60) * 60; m <= bot; m += 60) {
    g.strokeStyle = C.line;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0, y(m) + 0.5); g.lineTo(W - padX, y(m) + 0.5); g.stroke();
    g.fillStyle = C.mute;
    g.fillText(m / 60 + 'h', x0 - 8, y(m));
  }
  days.forEach((_, i) => { g.beginPath(); g.moveTo(x0 + colW * i + 0.5, y0); g.lineTo(x0 + colW * i + 0.5, y(bot)); g.stroke(); });
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.strokeRect(padX, titleH, W - padX * 2, y(bot) - titleH);

  // các buổi học
  g.textAlign = 'left';
  g.textBaseline = 'top';
  days.forEach((d, i) => {
    for (const b of assignLanes(blocks.filter(x => x.day === d), x => [x.start, x.end])) {
      const w = colW / b.lanes, bx = x0 + colW * i + w * b.lane + 3, by = y(b.start) + 2, bw = w - 6, bh = y(b.end) - y(b.start) - 4;
      g.fillStyle = b.color;
      g.fillRect(bx, by, bw, bh);
      g.strokeStyle = b.clash ? '#e91c11' : C.ink;
      g.lineWidth = b.clash ? 3 : 1.5;
      g.strokeRect(bx, by, bw, bh);
      g.save();
      g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
      g.fillStyle = '#ffffff';
      g.font = font(900, 13);
      g.fillText(fit(b.title, bw - 10), bx + 5, by + 5);
      g.font = font(500, 11);
      const lines = [`${hhmm(b.start)}–${hhmm(b.end)}`, ...b.lines];
      lines.forEach((t, k) => { if (by + 24 + k * 14 + 12 < by + bh) g.fillText(fit(t, bw - 10), bx + 5, by + 23 + k * 14); });
      g.restore();
    }
  });
  g.fillStyle = C.mute;
  g.font = font(500, 11);
  g.fillText('Chỉ để tham khảo, kiểm tra lại trên trang đăng ký chính thức.', padX, y(bot) + 12);
  return cv;
}

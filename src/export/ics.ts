// Xuất lịch .ics (RFC 5545) để thêm vào Google Calendar / Apple Calendar / Outlook.
// Giờ Việt Nam là UTC+7 quanh năm, nên ghi thẳng giờ UTC ("Z") cho chắc ở mọi ứng dụng lịch.

export interface IcsSession {
  uid: string; // định danh ổn định, vd mã lớp
  title: string;
  description: string;
  location: string;
  day: number; // 2..8 (8 = CN)
  start: number; // phút từ 0h
  end: number;
  weeks: number[]; // tuần học (đã bung "mọi tuần" ra danh sách cụ thể)
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Escape theo RFC 5545: \ ; , và xuống dòng */
export const icsText = (s: string) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Gấp dòng dài hơn 75 byte UTF-8 (dòng tiếp theo bắt đầu bằng một dấu cách) */
export function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '', size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const max = out.length ? 74 : 75; // dòng gấp đã tốn 1 byte cho dấu cách
    if (size + n > max) { out.push(cur); cur = ''; size = 0; }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** "20270105T234500Z" */
const utc = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;

/** Thứ Hai của tuần 1 (yyyy-mm-dd) -> thời điểm (UTC) của buổi học ở tuần w, thứ day, phút m (giờ VN) */
export function sessionDate(termStart: string, week: number, day: number, minutes: number): Date {
  const [y, mo, d] = termStart.split('-').map(Number);
  // 0h giờ VN = 17h UTC hôm trước
  return new Date(Date.UTC(y, mo - 1, d + (week - 1) * 7 + (day - 2), 0, minutes) - 7 * 3600_000);
}

export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

export function buildIcs(sessions: IcsSession[], termStart: string, now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tkb-tu-chon//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Thời khóa biểu', 'X-WR-TIMEZONE:Asia/Ho_Chi_Minh'];
  for (const s of sessions) {
    for (const w of [...new Set(s.weeks)].sort((a, b) => a - b)) {
      const a = sessionDate(termStart, w, s.day, s.start), b = sessionDate(termStart, w, s.day, s.end);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${icsText(s.uid)}-w${w}-d${s.day}-${s.start}@tkb-tu-chon`,
        `DTSTAMP:${utc(now)}`,
        `DTSTART:${utc(a)}`,
        `DTEND:${utc(b)}`,
        `SUMMARY:${icsText(s.title)}`,
        ...(s.location ? [`LOCATION:${icsText(s.location)}`] : []),
        `DESCRIPTION:${icsText(s.description + (s.description ? '\n' : '') + 'Tuần ' + w)}`,
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

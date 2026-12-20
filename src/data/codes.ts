// Tách mã học phần (vd IT3100, MI1114, SSH1111, IT4409Q) từ chữ nhận dạng được trong ảnh.
// Chữ OCR hay nhầm O↔0, I/l↔1, S↔5, B↔8, Z↔2, G↔6 nên thử sửa rồi đối chiếu với các mã có trong file TKB.

export const CODE_RE = /^[A-Z]{2,4}\d{3,5}[A-Z]?$/;

const TO_DIGIT: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', '|': '1', Z: '2', S: '5', B: '8', G: '6' };
const TO_LETTER: Record<string, string> = { '0': 'O', '1': 'I', '5': 'S', '8': 'B', '2': 'Z', '6': 'G', '7': 'T', '|': 'I' };

interface Cand { code: string; fixes: number }

// chữ cái hay bị nhầm với chữ cái khác (chữ "l" thường bị đọc thành "L")
const ALT_LETTER: Record<string, string> = { L: 'I' };

/** Các cách đọc một cụm ký tự thành mã học phần, kèm số ký tự phải sửa (ít sửa nhất trước). */
function candidates(tok: string): Cand[] {
  const out: Cand[] = [];
  for (let p = 2; p <= 4; p++) {
    for (let d = 3; d <= 5; d++) {
      for (const suffix of [0, 1]) {
        if (p + d + suffix !== tok.length) continue;
        // chữ cái cuối (vd IT4409Q) chỉ nhận khi đúng là chữ, không sửa từ số
        if (suffix && !/[A-Z]/.test(tok[tok.length - 1])) continue;
        // mỗi vị trí: các ký tự có thể là, kèm "chi phí" sửa
        const opts: [string, number][][] = [];
        for (let i = 0; i < tok.length; i++) {
          const ch = tok[i];
          const o: [string, number][] = [];
          if (i < p || (suffix && i === tok.length - 1)) {
            if (/[A-Z]/.test(ch)) o.push([ch, 0]);
            if (TO_LETTER[ch]) o.push([TO_LETTER[ch], 1]);
            if (ALT_LETTER[ch] && i < p) o.push([ALT_LETTER[ch], 1]);
          } else {
            if (/\d/.test(ch)) o.push([ch, 0]);
            if (TO_DIGIT[ch]) o.push([TO_DIGIT[ch], 1]);
          }
          if (!o.length) break;
          opts.push(o);
        }
        if (opts.length !== tok.length) continue;
        let acc: Cand[] = [{ code: '', fixes: 0 }];
        for (const o of opts) {
          acc = acc.flatMap(a => o.map(([c, f]) => ({ code: a.code + c, fixes: a.fixes + f })));
          if (acc.length > 256) acc = acc.sort((x, y) => x.fixes - y.fixes).slice(0, 256);
        }
        out.push(...acc.filter(c => CODE_RE.test(c.code)));
      }
    }
  }
  return out.sort((a, b) => a.fixes - b.fixes);
}

/**
 * Chữ "I" rất mảnh nên hay bị OCR bỏ mất ("IT3090" -> "T3090", "MI2020" -> "M2020").
 * Thử chèn lại một chữ I vào phần chữ cái; chỉ nhận khi đúng một mã như vậy có trong file.
 */
function lostI(tok: string, known: Set<string>): Cand | undefined {
  const hits = new Map<string, Cand>();
  for (let i = 0; i <= 3 && i <= tok.length; i++) {
    for (const c of candidates(tok.slice(0, i) + 'I' + tok.slice(i))) if (known.has(c.code)) hits.set(c.code, { code: c.code, fixes: c.fixes + 2 });
  }
  return hits.size === 1 ? [...hits.values()][0] : undefined;
}

export interface Extracted {
  /** mã có trong file TKB (hoặc mọi mã hợp lệ nếu chưa có file), theo thứ tự xuất hiện */
  found: string[];
  /** mã đúng dạng nhưng không có trong file TKB */
  unknown: string[];
}

/**
 * Tìm mã học phần trong một đoạn chữ.
 * known: tập mã HP có trong file TKB đang mở. Có known thì cho phép sửa lỗi nhận dạng;
 * không có thì chỉ nhận mã đúng dạng nguyên văn, 4 chữ số.
 */
export function extractCodes(text: string, known?: Set<string>): Extracted {
  const toks = text.toUpperCase().split(/[^A-Z0-9|]+/).filter(Boolean);
  // gộp "IT 3100" thành "IT3100"
  const units: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    const a = toks[i], b = toks[i + 1];
    if (b && /^[A-Z]{2,4}$/.test(a) && /^[0-9OIL|SBZG]{3,5}[A-Z]?$/.test(b) && /\d/.test(b)) { units.push(a + b); i++; }
    else units.push(a);
  }
  const found: string[] = [], unknown: string[] = [];
  const add = (list: string[], c: string) => { if (!found.includes(c) && !unknown.includes(c)) list.push(c); };
  for (const u of units) {
    if (u.length < 5 || u.length > 10 || !/\d/.test(u)) continue;
    const cs = candidates(u);
    if (!cs.length && !known) continue;
    if (known) {
      const hit = cs.find(c => known.has(c.code)) || lostI(u, known);
      if (hit) add(found, hit.code);
      else if (cs[0]?.fixes === 0) add(unknown, cs[0].code);
    } else {
      const exact = cs.find(c => c.fixes === 0 && /^[A-Z]{2,4}\d{4}[A-Z]?$/.test(c.code));
      if (exact) add(found, exact.code);
    }
  }
  return { found, unknown };
}

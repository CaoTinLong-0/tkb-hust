// Phần lõi: đọc file TKB HUST, gom lớp, kiểm tra trùng lịch, tự xếp.
// Không đụng tới DOM để có thể chạy thử bằng Node.
(function (g) {
  'use strict';

  // Bỏ dấu, viết thường, bỏ ký tự không phải chữ/số: "Mã_lớp_kèm" -> "malopkem"
  const norm = s => String(s ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');

  // Các tên cột có thể gặp trong file của trường (qua nhiều kỳ tên cột đổi đôi chút)
  const ALIAS = {
    term: ['Kỳ', 'Kì'],
    school: ['Trường_Viện_Khoa', 'Khoa_Viện', 'Trường', 'Viện'],
    id: ['Mã_lớp', 'Mã lớp', 'Class', 'Class id', 'Class code'],
    kem: ['Mã_lớp_kèm', 'Lớp kèm', 'Mã lớp kèm', 'Attach class', 'Tutoring class'],
    hp: ['Mã_HP', 'Mã học phần'],
    name: ['Tên_HP', 'Tên học phần', 'Name', 'Subject name'],
    nameEn: ['Tên_HP_Tiếng_Anh', 'Tên học phần tiếng anh'],
    kl: ['Khối_lượng', 'KLượng'],
    note: ['Ghi_chú', 'GChú', 'Note', 'Class note'],
    session: ['Buổi_số', 'Buổi thứ'],
    day: ['Thứ'],
    time: ['Thời_gian', 'Thời gian học', 'Thời gian', 'Time', 'Tg học'],
    bd: ['BĐ', 'Bắt đầu', 'Start'],
    kt: ['KT', 'Kết thúc', 'End'],
    kip: ['Kíp', 'Ca'],
    weeks: ['Tuần', 'Tuần học', 'Các tuần', 'Week', 'Weeks'],
    room: ['Phòng', 'Địa điểm'],
    tn: ['Cần_TN', 'Cần thí nghiệm', 'Need lab'],
    dk: ['SLĐK', 'Số lượng đăng ký', 'SL đăng ký'],
    max: ['SL_Max', 'Số lượng max', 'MaxEnrollment'],
    status: ['Trạng_thái', 'TThái', 'Tình trạng'],
    type: ['Loại_lớp', 'Kiểu lớp', 'Loại lớp', 'Class type', 'Type'],
    prog: ['Mã_QL', 'Mã quản lý', 'TenQL', 'Chương trình đào tạo', 'CTĐT', 'Hệ'],
  };
  const ALIAS_N = Object.fromEntries(Object.entries(ALIAS).map(([k, v]) => [k, v.map(norm)]));

  // Tìm dòng tiêu đề trong 30 dòng đầu của một sheet
  function findHeader(rows) {
    for (let i = 0; i < Math.min(30, rows.length); i++) {
      const cells = (rows[i] || []).map(norm);
      const col = {};
      for (const [key, names] of Object.entries(ALIAS_N)) {
        // khớp chính xác trước
        let idx = cells.findIndex(c => c && names.includes(c));
        if (idx >= 0 && !(key in col)) col[key] = idx;
      }
      if ('id' in col && 'hp' in col && ('day' in col || 'time' in col)) return { row: i, col };
    }
    return null;
  }

  const S_START = { 1: 405, 2: 450, 3: 505, 4: 560, 5: 615, 6: 660, 7: 750, 8: 795, 9: 850, 10: 905, 11: 960, 12: 1005, 13: 1065 };
  const S_END = { 1: 450, 2: 495, 3: 550, 4: 605, 5: 660, 6: 705, 7: 795, 8: 840, 9: 895, 10: 950, 11: 1005, 12: 1050, 15: 1210 };

  function parseTime(t) {
    const m = String(t ?? '').match(/(\d{1,2})[:hH.]?(\d{2})\s*[-–]\s*(\d{1,2})[:hH.]?(\d{2})/);
    if (!m) return null;
    const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    return b > a ? [a, b] : null;
  }

  // Dự phòng khi cột Thời_gian trống: tính từ kíp + tiết bắt đầu/kết thúc
  function timeFromPeriods(kip, bd, kt) {
    let a = parseInt(bd, 10), b = parseInt(kt, 10);
    if (!a || !b) return null;
    const k = norm(kip);
    if (k.includes('chieu') && a <= 6) { a += 6; b += 6; }
    const s = S_START[a], e = S_END[b];
    return s && e && e > s ? [s, e] : null;
  }

  function parseWeeks(w) {
    const out = new Set();
    for (const part of String(w ?? '').split(/[,;\s]+/)) {
      const m = part.match(/^(\d+)(?:-(\d+))?$/);
      if (!m) continue;
      const a = +m[1], b = m[2] ? +m[2] : a;
      for (let i = a; i <= b && i - a < 60; i++) out.add(i);
    }
    return out;
  }

  function parseDay(d) {
    const n = norm(d);
    if (!n) return null;
    if (n === 'cn' || n.includes('chunhat')) return 8;
    const m = n.match(/(\d)/);
    const v = m ? +m[1] : null;
    return v >= 2 && v <= 8 ? v : null;
  }

  const empty = v => { const s = String(v ?? '').trim(); return !s || s.toUpperCase() === 'NULL'; };
  const clean = v => (empty(v) ? '' : String(v).trim());

  // Chuyển mảng các sheet (mỗi sheet là mảng dòng) thành dữ liệu
  function parseSheets(sheets) {
    const classes = new Map();
    let used = 0;
    for (const rows of sheets) {
      const h = findHeader(rows);
      if (!h) continue;
      used++;
      const { col } = h;
      const get = (r, k) => (k in col ? clean(r[col[k]]) : '');
      for (let i = h.row + 1; i < rows.length; i++) {
        const r = rows[i] || [];
        const id = get(r, 'id'), hp = get(r, 'hp').toUpperCase();
        if (!id || !hp || !/^\d{4,8}$/.test(id)) continue;
        let c = classes.get(id);
        if (!c) {
          c = {
            id, hp,
            kem: get(r, 'kem'),
            name: get(r, 'name'),
            nameEn: get(r, 'nameEn'),
            kl: get(r, 'kl'),
            note: get(r, 'note'),
            type: get(r, 'type'),
            prog: get(r, 'prog') || 'Không rõ',
            school: get(r, 'school'),
            status: get(r, 'status'),
            needTN: ['tn', 'cantn', 'yes', 'co', 'canthinghiem'].includes(norm(get(r, 'tn'))),
            dk: parseInt(get(r, 'dk'), 10),
            max: parseInt(get(r, 'max'), 10),
            slots: [],
          };
          classes.set(id, c);
        }
        const day = parseDay(get(r, 'day'));
        const time = parseTime(get(r, 'time')) || timeFromPeriods(get(r, 'kip'), get(r, 'bd'), get(r, 'kt'));
        if (day && time) {
          const weeksText = get(r, 'weeks');
          const slot = { day, start: time[0], end: time[1], weeksText, weeks: parseWeeks(weeksText), room: get(r, 'room') };
          // tránh trùng dòng y hệt
          if (!c.slots.some(s => s.day === slot.day && s.start === slot.start && s.weeksText === slot.weeksText && s.room === slot.room)) c.slots.push(slot);
        }
      }
    }
    return { classes, sheetsUsed: used, sheetsTotal: sheets.length, courses: buildCourses(classes) };
  }

  function credits(kl) {
    const m = String(kl ?? '').match(/^\s*(\d+(?:[.,]\d+)?)/);
    return m ? parseFloat(m[1].replace(',', '.')) : null;
  }

  const isTN = c => { const t = norm(c.type); return t === 'tn' || t === 'thinghiem'; };

  // Gom lớp thành học phần, mỗi học phần có các "thành phần" cần chọn (lớp chính, lớp thí nghiệm)
  // Mỗi phương án (unit) là 1 lớp, hoặc lớp LT + 1 lớp BT kèm theo.
  function buildCourses(classes) {
    const byKey = new Map();
    for (const c of classes.values()) {
      const key = c.hp + '|' + c.prog;
      let co = byKey.get(key);
      if (!co) {
        co = { key, hp: c.hp, prog: c.prog, name: c.name, nameEn: c.nameEn, kl: c.kl, credits: credits(c.kl), needTN: false, classes: [] };
        byKey.set(key, co);
      }
      if (!co.name && c.name) co.name = c.name;
      if (c.needTN) co.needTN = true;
      co.classes.push(c);
    }
    for (const co of byKey.values()) {
      co.classes.sort((a, b) => a.id.localeCompare(b.id));
      const ids = new Set(co.classes.map(c => c.id));
      const isChild = c => c.kem && c.kem !== c.id && ids.has(c.kem);
      const comps = { main: [], tn: [] };
      for (const p of co.classes) {
        if (isChild(p)) continue;
        const kids = co.classes.filter(c => c !== p && isChild(c) && c.kem === p.id);
        const comp = isTN(p) ? 'tn' : 'main';
        if (kids.length) for (const k of kids) comps[comp].push(makeUnit([p, k]));
        else comps[comp].push(makeUnit([p]));
      }
      // Nếu môn chỉ có lớp TN thì coi đó là lớp chính
      if (!comps.main.length && comps.tn.length) { comps.main = comps.tn; comps.tn = []; }
      co.components = [];
      if (comps.main.length) co.components.push({ id: 'main', label: 'Lớp học', units: comps.main });
      if (comps.tn.length) co.components.push({ id: 'tn', label: 'Lớp thí nghiệm', units: comps.tn });
    }
    return byKey;
  }

  function makeUnit(cls) {
    return {
      key: cls.map(c => c.id).join('+'),
      classes: cls,
      slots: cls.flatMap(c => c.slots.map(s => ({ ...s, classId: c.id, type: c.type }))),
      full: cls.some(c => c.max > 0 && c.dk >= c.max),
      cancelled: cls.some(c => norm(c.status).includes('huy')),
    };
  }

  function weeksOverlap(a, b) {
    if (!a.size || !b.size) return true;
    for (const w of a) if (b.has(w)) return true;
    return false;
  }
  const slotsClash = (s, t) => s.day === t.day && s.start < t.end && t.start < s.end && weeksOverlap(s.weeks, t.weeks);
  const unitsClash = (u, v) => u.slots.some(s => v.slots.some(t => slotsClash(s, t)));

  // Buổi học rơi vào nửa ngày muốn nghỉ? off: Set các chuỗi "2s", "2c", ... (s = sáng, c = chiều, t = tối)
  const halfOf = s => (s.start < 720 ? 's' : s.start < 1050 ? 'c' : 't');
  const unitHitsOff = (u, off) => u.slots.some(s => off.has(s.day + halfOf(s)));

  // Tự xếp: giữ các lựa chọn đã có, tìm phương án cho các thành phần còn trống.
  // groups: [{ref, units}], fixed: [unit]. Trả về Map ref -> unit, hoặc null.
  function autoSchedule(groups, fixed, { off = new Set(), skipFull = false, random = true, limit = 300000 } = {}) {
    const shuffle = a => { a = a.slice(); if (random) for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const cand = groups.map(g => ({
      ref: g.ref,
      units: shuffle(g.units.filter(u => !u.cancelled && !(skipFull && u.full) && !unitHitsOff(u, off) && !fixed.some(f => unitsClash(u, f)))),
    }));
    if (cand.some(c => !c.units.length)) return { ok: false, blocked: cand.filter(c => !c.units.length).map(c => c.ref) };
    cand.sort((a, b) => a.units.length - b.units.length);
    const chosen = [];
    let steps = 0;
    const dfs = i => {
      if (i === cand.length) return true;
      for (const u of cand[i].units) {
        if (++steps > limit) return false;
        if (chosen.some(v => unitsClash(u, v))) continue;
        chosen.push(u);
        if (dfs(i + 1)) return true;
        chosen.pop();
      }
      return false;
    };
    if (!dfs(0)) return { ok: false, blocked: [], tooHard: steps > limit };
    return { ok: true, pick: new Map(cand.map((c, i) => [c.ref, chosen[i]])) };
  }

  const fmt = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const dayName = d => (d === 8 ? 'CN' : 'Thứ ' + d);

  const api = { norm, findHeader, parseSheets, parseTime, parseWeeks, parseDay, timeFromPeriods, unitsClash, slotsClash, unitHitsOff, halfOf, autoSchedule, fmt, dayName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.TKB = api;
})(typeof window !== 'undefined' ? window : globalThis);

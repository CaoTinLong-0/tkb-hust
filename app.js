// Giao diện: thêm môn, tự chọn lớp, xem trước, lưới tuần, tự xếp.
{
  const T = window.TKB;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#c8102e', '#1f5fbf', '#1b7f4b', '#8a3fb5', '#d26a00', '#0f7f86', '#b3245f', '#4a5a12', '#5b4bd6', '#7a4a21', '#2f6f9f', '#a3361b'];
  const DAYS = [2, 3, 4, 5, 6, 7, 8];
  const STORE = 'tkb-tu-chon:v1';

  let data = null;          // kết quả TKB.parseSheets
  let preview = null;       // {course, comp, unit} khi rê chuột
  let state = { prog: '', courses: [], sel: {}, off: [], open: {}, week: 0, hideClash: false, hideFull: false, skipFull: false, fileName: '' };

  // ---------- lưu trữ ----------
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {} };
  try { Object.assign(state, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch {}

  const idb = (mode, fn) => new Promise((ok, no) => {
    try {
      const req = indexedDB.open('tkb-tu-chon', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('f');
      req.onerror = () => no(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('f', mode), st = tx.objectStore('f');
        const r = fn(st);
        tx.oncomplete = () => ok(r && r.result);
        tx.onerror = () => no(tx.error);
      };
    } catch (e) { no(e); }
  });

  // ---------- tiện ích dữ liệu ----------
  const course = key => data && data.courses.get(key);
  const comp = (co, id) => co.components.find(c => c.id === id);
  const unitOf = (co, compId, key) => { const c = comp(co, compId); return c && c.units.find(u => u.key === key); };
  const colorOf = key => COLORS[state.courses.indexOf(key) % COLORS.length];

  function picks() {
    const out = [];
    for (const key of state.courses) {
      const co = course(key); if (!co) continue;
      for (const c of co.components) {
        const k = state.sel[key]?.[c.id];
        const u = k && unitOf(co, c.id, k);
        if (u) out.push({ co, c, u });
      }
    }
    return out;
  }
  // Lớp u (của môn co, thành phần cid) trùng với lựa chọn nào khác?
  const clashesWith = (co, cid, u, list = picks()) =>
    list.filter(p => !(p.co.key === co.key && p.c.id === cid) && T.unitsClash(u, p.u));

  const slotText = s => `${T.dayName(s.day)} ${T.fmt(s.start)}–${T.fmt(s.end)}` + (s.weeksText ? ` · tuần ${s.weeksText}` : '') + (s.room ? ` · ${s.room}` : '');
  const off = () => new Set(state.off);

  // ---------- đọc file ----------
  async function loadBuffer(buf, name, store = true) {
    if (!window.XLSX) return say('Chưa tải được thư viện đọc Excel. Kiểm tra mạng rồi tải lại trang.');
    $('fileName').textContent = 'Đang đọc ' + name + '…';
    await new Promise(r => setTimeout(r, 20));
    try {
      const wb = XLSX.read(buf, { type: 'array' });
      const sheets = wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false }));
      const d = T.parseSheets(sheets);
      if (!d.classes.size) throw new Error('Không tìm thấy bảng lớp nào (cần các cột Mã_lớp, Mã_HP, Thứ, Thời_gian…).');
      data = d;
      state.fileName = name;
      $('fileName').textContent = name;
      $('fileInfo').textContent = `${d.classes.size.toLocaleString('vi')} lớp, ${d.courses.size.toLocaleString('vi')} học phần · bấm để đổi file`;
      if (d.sheetsUsed < d.sheetsTotal) say(`Đã đọc ${d.sheetsUsed}/${d.sheetsTotal} sheet; các sheet còn lại không có bảng lớp nên bỏ qua.`);
      else say('');
      if (store) idb('readwrite', st => st.put({ name, buf }, 'file')).catch(() => {});
      renderProg(); renderList(); renderWeeks(); renderAll();
    } catch (e) {
      $('fileName').textContent = 'Chọn file TKB (.xlsx)';
      say('Không đọc được file: ' + e.message);
    }
  }
  $('fileInput').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    loadBuffer(new Uint8Array(await f.arrayBuffer()), f.name);
    e.target.value = '';
  });
  const dz = $('dropZone');
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', async e => {
    e.preventDefault(); dz.classList.remove('over');
    const f = e.dataTransfer.files[0]; if (f) loadBuffer(new Uint8Array(await f.arrayBuffer()), f.name);
  });

  // ---------- thông báo ----------
  function say(html, isHtml = false) {
    const m = $('msg');
    if (!html) { m.hidden = true; m.innerHTML = ''; return; }
    m.hidden = false;
    if (isHtml) m.innerHTML = html; else m.textContent = html;
  }

  // ---------- thêm môn ----------
  function addCourse(key) {
    if (!state.courses.includes(key)) state.courses.push(key);
    state.open[key] = true;
  }
  $('addForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!data) return say('Hãy mở file TKB trước.');
    const codes = $('codeInput').value.toUpperCase().split(/[\s,;—-]+/).filter(x => /^[A-Z]{2,4}\d{3,5}[A-Z]?$/.test(x));
    if (!codes.length) return say('Nhập mã học phần, ví dụ IT3100.');
    const miss = [], multi = [];
    for (const code of codes) {
      const found = [...data.courses.values()].filter(co => co.hp === code && (!state.prog || co.prog === state.prog));
      if (!found.length) miss.push(code);
      else if (found.length === 1) addCourse(found[0].key);
      else multi.push(found);
    }
    let html = '';
    if (miss.length) html += `<div>Không có lớp nào của ${esc(miss.join(', '))}${state.prog ? ' trong chương trình ' + esc(state.prog) : ''}.</div>`;
    for (const f of multi) html += `<div>${esc(f[0].hp)} mở ở nhiều chương trình, chọn một:</div><div class="row">${f.map(co => `<button class="small" type="button" data-add="${esc(co.key)}">${esc(co.prog)} (${co.classes.length} lớp)</button>`).join('')}</div>`;
    say(html, true);
    $('codeInput').value = '';
    renderAll();
  });
  $('msg').addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    addCourse(b.dataset.add); b.remove(); renderAll();
  });
  $('progSel').addEventListener('change', e => { state.prog = e.target.value; renderList(); save(); });

  // ---------- danh sách môn ----------
  function renderProg() {
    const progs = data ? [...new Set([...data.courses.values()].map(c => c.prog))].sort() : [];
    $('progSel').innerHTML = '<option value="">Tất cả</option>' + progs.map(p => `<option ${p === state.prog ? 'selected' : ''}>${esc(p)}</option>`).join('');
  }
  function renderList() {
    if (!data) return;
    const seen = new Set();
    $('codeList').innerHTML = [...data.courses.values()]
      .filter(co => !state.prog || co.prog === state.prog)
      .filter(co => !seen.has(co.hp + co.name) && seen.add(co.hp + co.name))
      .map(co => `<option value="${esc(co.hp)}">${esc(co.name)}${state.prog ? '' : ' · ' + esc(co.prog)}</option>`).join('');
  }

  function renderSum() {
    const cos = state.courses.map(course).filter(Boolean);
    const cr = cos.reduce((s, c) => s + (c.credits || 0), 0);
    const done = cos.filter(co => co.components.every(c => state.sel[co.key]?.[c.id])).length;
    $('sum').innerHTML = cos.length
      ? `<b>${cr}</b><span>tín chỉ · ${cos.length} môn · đã chọn đủ lớp ${done}/${cos.length}</span>`
      : `<span>${data ? 'Chưa có môn nào. Nhập mã học phần ở trên.' : 'Mở file TKB để bắt đầu.'}</span>`;
  }

  function renderCourses() {
    const list = picks();
    const offS = off();
    $('courseList').innerHTML = state.courses.map(key => {
      const co = course(key);
      if (!co) return `<div class="course"><div class="course-head"><span class="bar"></span><div><h3>${esc(key.split('|')[0])}</h3><div class="meta">Không có trong file hiện tại.</div></div><div class="btns"><button class="small" data-act="del" data-k="${esc(key)}">Xóa</button></div></div></div>`;
      const sel = state.sel[key] || {};
      const states = co.components.map(c => {
        const u = sel[c.id] && unitOf(co, c.id, sel[c.id]);
        if (!u) return `<span class="state warn">${esc(c.label)}: chưa chọn</span>`;
        const cl = clashesWith(co, c.id, u, list);
        return `<span class="state ${cl.length ? 'warn' : ''}">${esc(c.label)}: ${esc(u.key.replace('+', ' + '))}${cl.length ? ' · trùng ' + esc([...new Set(cl.map(p => p.co.hp))].join(', ')) : ''}</span>`;
      }).join('<br>');
      const open = !!state.open[key];
      return `<div class="course" id="c-${esc(key)}">
        <div class="course-head">
          <span class="bar" style="background:${colorOf(key)}"></span>
          <div>
            <h3>${esc(co.hp)} <small>· ${esc(co.prog)}</small></h3>
            <p class="nm">${esc(co.name)}</p>
            <div class="meta">${co.credits != null ? co.credits + ' tín chỉ' : 'Không rõ tín chỉ'}${co.kl ? ' (' + esc(co.kl) + ')' : ''} · ${co.classes.length} lớp${co.needTN ? ' · có thí nghiệm' : ''}</div>
            ${states}
          </div>
          <div class="btns">
            <button class="small" data-act="toggle" data-k="${esc(key)}" aria-expanded="${open}">${open ? 'Thu gọn' : 'Chọn lớp'}</button>
            <button class="small" data-act="del" data-k="${esc(key)}">Xóa</button>
          </div>
        </div>
        ${open ? renderPickers(co, list, offS) : ''}
      </div>`;
    }).join('');
  }

  function renderPickers(co, list, offS) {
    const sel = state.sel[co.key] || {};
    return `<div class="pickers">
      <div class="filters">
        <label class="chk"><input type="checkbox" data-f="hideClash" ${state.hideClash ? 'checked' : ''}> Ẩn lớp bị trùng</label>
        <label class="chk"><input type="checkbox" data-f="hideFull" ${state.hideFull ? 'checked' : ''}> Ẩn lớp đầy</label>
      </div>
      ${co.components.map(c => {
        const rows = c.units.map(u => {
          const on = sel[c.id] === u.key;
          const cl = clashesWith(co, c.id, u, list);
          if (!on && ((state.hideClash && cl.length) || (state.hideFull && u.full))) return '';
          const tags = [];
          u.classes.forEach(x => { if (x.type) tags.push(`<span class="tag">${esc(x.id)}: ${esc(x.type)}</span>`); });
          const dk = u.classes.map(x => (x.max ? `${isNaN(x.dk) ? '?' : x.dk}/${x.max}` : '')).filter(Boolean).join(', ');
          if (dk) tags.push(`<span class="tag ${u.full ? 'red' : ''}">ĐK ${dk}${u.full ? ' · đầy' : ''}</span>`);
          if (u.cancelled) tags.push('<span class="tag red">Hủy</span>');
          if (T.unitHitsOff(u, offS)) tags.push('<span class="tag">vào buổi muốn nghỉ</span>');
          if (cl.length) tags.push(`<span class="tag red">Trùng ${esc([...new Set(cl.map(p => p.co.hp))].join(', '))}</span>`);
          const notes = [...new Set(u.classes.map(x => x.note).filter(Boolean))];
          if (notes.length) tags.push(`<span class="tag">${esc(notes.join(' · '))}</span>`);
          return `<button type="button" class="unit ${on ? 'on' : ''} ${cl.length ? 'clash' : ''}" data-act="pick" data-k="${esc(co.key)}" data-c="${c.id}" data-u="${esc(u.key)}" aria-pressed="${on}">
            <span class="id">${esc(u.key.replace('+', ' + '))}</span>
            <span class="ss">${u.slots.length ? u.slots.map(s => `<div>${esc(slotText(s))}</div>`).join('') : '<div>Chưa có lịch</div>'}</span>
            <span class="tags">${tags.join('')}</span>
          </button>`;
        }).join('');
        return `<div class="comp"><h4>${esc(c.label)} · ${c.units.length} phương án${sel[c.id] ? ` · <a href="#" data-act="unpick" data-k="${esc(co.key)}" data-c="${c.id}">bỏ chọn</a>` : ''}</h4>
          <div class="units">${rows || '<div class="empty">Không còn lớp nào sau khi lọc.</div>'}</div></div>`;
      }).join('')}
    </div>`;
  }

  const cl = $('courseList');
  cl.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const key = b.dataset.k, act = b.dataset.act;
    if (act === 'toggle') state.open[key] = !state.open[key];
    if (act === 'del') { state.courses = state.courses.filter(k => k !== key); delete state.sel[key]; delete state.open[key]; }
    if (act === 'pick') {
      const s = state.sel[key] || (state.sel[key] = {});
      s[b.dataset.c] = s[b.dataset.c] === b.dataset.u ? undefined : b.dataset.u;
      preview = null;
    }
    if (act === 'unpick') { e.preventDefault(); if (state.sel[key]) delete state.sel[key][b.dataset.c]; }
    const y = window.scrollY;
    renderAll();
    window.scrollTo(0, y);
  });
  cl.addEventListener('change', e => {
    const f = e.target.dataset.f; if (!f) return;
    state[f] = e.target.checked; renderAll();
  });
  cl.addEventListener('mouseover', e => {
    const b = e.target.closest('.unit');
    const p = b ? { k: b.dataset.k, c: b.dataset.c, u: b.dataset.u } : null;
    if (JSON.stringify(p) === JSON.stringify(preview)) return;
    preview = p; renderGrid();
  });
  cl.addEventListener('mouseleave', () => { if (preview) { preview = null; renderGrid(); } });

  // ---------- lưới tuần ----------
  function renderWeeks() {
    let max = 0;
    if (data) for (const c of data.classes.values()) for (const s of c.slots) for (const w of s.weeks) if (w > max && w < 60) max = w;
    if (state.week > max) state.week = 0;
    $('weekSel').innerHTML = '<option value="0">Mọi tuần</option>' + Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${state.week === i + 1 ? 'selected' : ''}>Tuần ${i + 1}</option>`).join('');
  }
  $('weekSel').addEventListener('change', e => { state.week = +e.target.value; renderGrid(); save(); });

  function renderGrid() {
    const list = picks();
    const blocks = [];
    const inWeek = s => !state.week || !s.weeks.size || s.weeks.has(state.week);
    for (const p of list) {
      // khi đang xem trước lớp khác của cùng thành phần, ẩn lớp đang chọn
      if (preview && preview.k === p.co.key && preview.c === p.c.id && preview.u !== p.u.key) continue;
      for (const s of p.u.slots) if (inWeek(s)) blocks.push({ s, co: p.co, c: p.c, u: p.u, ghost: false });
    }
    if (preview) {
      const co = course(preview.k), u = co && unitOf(co, preview.c, preview.u);
      if (u && state.sel[preview.k]?.[preview.c] !== u.key) for (const s of u.slots) if (inWeek(s)) blocks.push({ s, co, c: comp(co, preview.c), u, ghost: true });
    }
    for (const b of blocks) b.clash = blocks.some(o => o !== b && o.u !== b.u && !(o.co.key === b.co.key && o.c.id === b.c.id) && T.slotsClash(b.s, o.s));

    let top = 390, bot = 1290;
    for (const b of blocks) { top = Math.min(top, Math.floor(b.s.start / 60) * 60); bot = Math.max(bot, Math.ceil(b.s.end / 60) * 60); }
    const ppm = 52 / 60, H = (bot - top) * ppm;
    const y = m => (m - top) * ppm;

    let html = '<div class="gh"></div>' + DAYS.map(d => `<div class="gh">${d === 8 ? 'CN' : 'T' + d}</div>`).join('');
    let ticks = '';
    for (let m = Math.ceil((top + 10) / 60) * 60; m <= bot; m += 60) ticks += `<span style="top:${y(m)}px">${m / 60}h</span>`;
    html += `<div class="gt" style="height:${H}px">${ticks}</div>`;
    for (const d of DAYS) {
      const day = blocks.filter(b => b.s.day === d).sort((a, b) => a.s.start - b.s.start || a.s.end - b.s.end);
      // chia làn cho các buổi chồng giờ nhau
      let group = [], gEnd = -1;
      const flush = () => {
        const lanes = [];
        for (const b of group) { let i = lanes.findIndex(e => e <= b.s.start); if (i < 0) { i = lanes.length; lanes.push(0); } lanes[i] = b.s.end; b.lane = i; }
        for (const b of group) b.lanes = lanes.length;
        group = [];
      };
      for (const b of day) { if (b.s.start >= gEnd) { flush(); gEnd = -1; } group.push(b); gEnd = Math.max(gEnd, b.s.end); }
      flush();
      html += `<div class="gd noon" style="height:${H}px;background-position:0 ${y(Math.ceil(top / 60) * 60) % 52}px;--noon:${y(720)}px">` + day.map(b => {
        const w = 100 / b.lanes;
        return `<div class="blk ${b.ghost ? 'ghost' : ''} ${b.clash ? 'clash' : ''}" data-k="${esc(b.co.key)}" title="${esc(b.co.hp + ' ' + b.co.name + '\n' + b.s.classId + ' ' + (b.s.type || '') + '\n' + slotText(b.s))}"
          style="top:${y(b.s.start)}px;height:${(b.s.end - b.s.start) * ppm}px;left:calc(${b.lane * w}% + 2px);width:calc(${w}% - 4px);background:${colorOf(b.co.key)}">
          <b>${esc(b.co.hp)}</b>${esc(b.s.classId)}${b.s.type ? ' · ' + esc(b.s.type) : ''}<br>${T.fmt(b.s.start)}–${T.fmt(b.s.end)}<br>${esc(b.s.room)}${b.s.weeksText ? '<br>T.' + esc(b.s.weeksText) : ''}</div>`;
      }).join('') + '</div>';
    }
    $('grid').innerHTML = html;
  }
  $('grid').addEventListener('click', e => {
    const b = e.target.closest('.blk'); if (!b) return;
    state.open[b.dataset.k] = true; renderAll();
    document.getElementById('c-' + b.dataset.k)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ---------- bảng lớp đã chọn ----------
  function renderPicked() {
    const list = picks();
    if (!list.length) { $('picked').innerHTML = ''; return; }
    $('picked').innerHTML = `<table class="stack"><thead><tr><th>Mã HP</th><th>Tên học phần</th><th>Mã lớp</th><th>Lịch học</th></tr></thead><tbody>${
      list.map(p => p.u.classes.map(x => `<tr><td>${esc(p.co.hp)}</td><td>${esc(p.co.name)}</td><td><b>${esc(x.id)}</b>${x.type ? ' · ' + esc(x.type) : ''}</td><td>${x.slots.map(s => esc(slotText(s))).join('<br>') || 'Chưa có lịch'}</td></tr>`).join('')).join('')
    }</tbody></table>`;
  }

  // ---------- buổi nghỉ ----------
  function renderOff() {
    const o = off();
    $('offDays').innerHTML = DAYS.map(d => `<div class="col"><b>${d === 8 ? 'CN' : 'T' + d}</b>${[['s', 'Sáng'], ['c', 'Chiều']].map(([h, n]) => `<button type="button" class="${o.has(d + h) ? 'on' : ''}" data-off="${d + h}" aria-pressed="${o.has(d + h)}">Nghỉ ${n.toLowerCase()}</button>`).join('')}</div>`).join('');
    $('skipFull').checked = !!state.skipFull;
  }
  $('offDays').addEventListener('click', e => {
    const b = e.target.closest('[data-off]'); if (!b) return;
    const o = off(); o.has(b.dataset.off) ? o.delete(b.dataset.off) : o.add(b.dataset.off);
    state.off = [...o]; renderAll();
  });
  $('skipFull').addEventListener('change', e => { state.skipFull = e.target.checked; save(); });

  // ---------- công cụ ----------
  $('autoBtn').addEventListener('click', () => {
    if (!data || !state.courses.length) return say('Thêm môn trước khi tự xếp.');
    const fixed = picks();
    const groups = [];
    for (const key of state.courses) {
      const co = course(key); if (!co) continue;
      for (const c of co.components) if (!fixed.some(p => p.co.key === key && p.c.id === c.id)) groups.push({ ref: key + '#' + c.id, units: c.units });
    }
    if (!groups.length) return say('Tất cả môn đã có lớp. Bỏ chọn môn nào muốn xếp lại rồi bấm lại.');
    const r = T.autoSchedule(groups, fixed.map(p => p.u), { off: off(), skipFull: state.skipFull });
    if (!r.ok) {
      const names = r.blocked.map(ref => ref.split('|')[0]);
      return say(names.length
        ? `Không còn lớp hợp lệ cho ${names.join(', ')} (trùng với lớp đã chọn hoặc rơi vào buổi muốn nghỉ). Thử bỏ bớt lựa chọn hoặc buổi nghỉ.`
        : r.tooHard ? 'Quá nhiều tổ hợp, thử chọn tay bớt vài môn rồi tự xếp tiếp.' : 'Không tìm được cách xếp không trùng. Thử bỏ bớt lựa chọn hoặc buổi nghỉ.');
    }
    for (const [ref, u] of r.pick) { const [key, cid] = ref.split('#'); (state.sel[key] ||= {})[cid] = u.key; }
    say(`Đã xếp ${r.pick.size} lớp còn trống. Bấm “Tự xếp” lần nữa sau khi bỏ chọn để ra phương án khác.`);
    renderAll();
  });
  $('clearBtn').addEventListener('click', () => { state.sel = {}; say(''); renderAll(); });
  $('copyBtn').addEventListener('click', async () => {
    const ids = [...new Set(picks().flatMap(p => p.u.classes.map(x => x.id)))];
    if (!ids.length) return say('Chưa chọn lớp nào.');
    const text = ids.join('\n');
    try { await navigator.clipboard.writeText(text); say(`Đã sao chép ${ids.length} mã lớp.`); }
    catch { say(`<div>Mã lớp đã chọn:</div><textarea rows="${Math.min(ids.length, 10)}" style="width:100%" readonly>${esc(text)}</textarea>`, true); }
  });
  $('printBtn').addEventListener('click', () => { try { window.print(); } catch {} });

  // ---------- vẽ lại ----------
  function renderAll() {
    renderSum(); renderCourses(); renderGrid(); renderPicked(); renderOff(); save();
  }

  // khởi động: nạp lại file đã mở lần trước
  renderOff(); renderSum(); renderGrid();
  idb('readonly', st => st.get('file')).then(f => { if (f && f.buf) loadBuffer(f.buf, f.name, false); }).catch(() => {});
}

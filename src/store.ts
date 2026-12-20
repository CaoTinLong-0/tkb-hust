// Trạng thái ứng dụng + lưu trữ (localStorage cho lựa chọn, IndexedDB cho file TKB).
import type { ComponentId } from './data/model';
import { cleanBusy, cleanHalves, type BusyRange } from './engine/busy';
import { DEFAULT_PREFS, type Prefs } from './engine/search';
import type { PlanData } from './export/plans';

export interface State {
  prog: string;
  courses: string[]; // khóa học phần "hp|prog" theo thứ tự thêm
  sel: Record<string, Partial<Record<ComponentId, string>>>; // khóa học phần -> thành phần -> khóa phương án
  off: string[]; // buổi muốn nghỉ: "2s", "3c"...
  busy: BusyRange[]; // khung giờ không muốn học
  open: Record<string, boolean>;
  week: number; // 0 = mọi tuần
  hideClash: boolean;
  hideFull: boolean; // ẩn lớp đầy và lớp hủy
  cohort: string; // khóa của người dùng ("K70"); rỗng = không lọc
  hideRetake: boolean; // ẩn lớp học lại
  hideOff: boolean; // chỉ hiện lớp không lấn vào giờ bận
  sortBy: 'id' | 'time' | 'vacancy';
  days: number[]; // chỉ hiện lớp học trong các thứ này (rỗng = mọi thứ)
  locks: Record<string, Partial<Record<ComponentId, boolean>>>; // lớp đã khóa: tự xếp / bỏ chọn tất cả không đụng vào
  recent: string[]; // mã HP thêm gần đây (mới nhất trước)
  skipFull: boolean;
  prefs: Prefs; // tiêu chí ưu tiên khi tự xếp
  plans: PlanData[]; // các phương án A, B, C…; phương án đang mở = courses / sel / locks ở trên
  plan: number;
  termStart: string; // thứ Hai của tuần 1 (yyyy-mm-dd), để xuất .ics
  fileName: string;
}

// Giữ khóa của bản mẫu để không mất lựa chọn cũ của người dùng
const STORE = 'tkb-tu-chon:v1';

export const defaultState = (): State => ({
  prog: '', courses: [], sel: {}, off: [], busy: [], open: {}, week: 0, hideClash: false, hideFull: false, cohort: '', hideRetake: false, hideOff: false, sortBy: 'id', days: [], locks: {}, recent: [], skipFull: false, prefs: { ...DEFAULT_PREFS }, plans: [], plan: 0, termStart: '', fileName: '',
});

export function loadState(): State {
  const s = defaultState();
  try { Object.assign(s, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* bỏ qua dữ liệu hỏng */ }
  s.prefs = { ...DEFAULT_PREFS, ...s.prefs };
  s.off = cleanHalves(s.off);
  s.busy = cleanBusy(s.busy);
  return s;
}

export function saveState(s: State): void {
  try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* hết chỗ hoặc bị chặn */ }
}

export interface StoredFile { name: string; buf: Uint8Array }

function idb<T>(mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest | void): Promise<T | undefined> {
  return new Promise((ok, no) => {
    try {
      const req = indexedDB.open('tkb-tu-chon', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('f');
      req.onerror = () => no(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('f', mode), st = tx.objectStore('f');
        const r = fn(st);
        tx.oncomplete = () => ok(r ? (r.result as T) : undefined);
        tx.onerror = () => no(tx.error);
      };
    } catch (e) { no(e); }
  });
}

export const saveFile = (f: StoredFile) => idb('readwrite', st => st.put(f, 'file')).catch(() => undefined);
export const loadFile = () => idb<StoredFile>('readonly', st => st.get('file')).catch(() => undefined);

// Kiểu dữ liệu và gom lớp thành học phần / phương án.

/** Một buổi học. Giờ tính bằng phút từ 0h. */
export interface Slot {
  day: number; // 2..7, 8 = Chủ nhật
  start: number;
  end: number;
  weeksText: string;
  weeks: Set<number>; // rỗng = mọi tuần
  room: string;
}

export interface UnitSlot extends Slot {
  classId: string;
  type: string;
}

/** Một lớp (một mã lớp), có thể có nhiều buổi. */
export interface ClassInfo {
  id: string;
  hp: string;
  kem: string;
  name: string;
  nameEn: string;
  kl: string;
  note: string;
  type: string;
  prog: string;
  school: string;
  status: string;
  needTN: boolean;
  dk: number;
  max: number;
  slots: Slot[];
}

/** Một phương án chọn: thường là 1 lớp (lớp TN kèm TN thì gồm lớp cha + lớp kèm). */
export interface Unit {
  key: string;
  classes: ClassInfo[];
  slots: UnitSlot[];
  full: boolean;
  cancelled: boolean;
  /** khóa được ghi trong ghi chú (vd ["K69", "K70"]); rỗng = không giới hạn */
  cohorts: string[];
  /** lớp mở toàn trường */
  forAll: boolean;
  /** lớp học lại / cải thiện */
  retake: boolean;
  /** lớp bài tập: mã lớp lý thuyết mà nó đi kèm (phải chọn cùng); rỗng nếu không */
  parent: string;
}

export type ComponentId = 'main' | 'bt' | 'tn';

/** Một thành phần cần chọn của học phần (lớp học / lý thuyết, lớp bài tập, lớp thí nghiệm). */
export interface Component {
  id: ComponentId;
  label: string;
  units: Unit[];
}

export interface Course {
  key: string; // hp|prog
  hp: string;
  prog: string;
  name: string;
  nameEn: string;
  kl: string;
  credits: number | null;
  needTN: boolean;
  classes: ClassInfo[];
  components: Component[];
}

/** Bỏ dấu, viết thường, bỏ ký tự không phải chữ/số: "Mã_lớp_kèm" -> "malopkem" */
export const norm = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export function credits(kl: string): number | null {
  const m = String(kl ?? '').match(/^\s*(\d+(?:[.,]\d+)?)/);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

export const isTN = (c: ClassInfo): boolean => {
  const t = norm(c.type);
  return t === 'tn' || t === 'thinghiem';
};

export interface ClassTags { cohorts: string[]; all: boolean; retake: boolean }

/** Đọc nhãn trong ghi chú lớp: khóa (K69, K70…), "toàn trường", "học lại". */
export function classTags(note: string): ClassTags {
  const text = String(note ?? '');
  const cohorts = [...new Set([...text.matchAll(/(?<![A-Za-z])[Kk]\s?(\d{2})(?!\d)/g)].map(m => 'K' + m[1]))].sort();
  const n = norm(text);
  return { cohorts, all: n.includes('toantruong'), retake: n.includes('hoclai') };
}

export function makeUnit(cls: ClassInfo[], parent = ''): Unit {
  const tags = cls.map(c => classTags(c.note));
  return {
    key: cls.map(c => c.id).join('+'),
    classes: cls,
    slots: cls.flatMap(c => c.slots.map(s => ({ ...s, classId: c.id, type: c.type }))),
    full: cls.some(c => c.max > 0 && c.dk >= c.max),
    cancelled: cls.some(c => norm(c.status).includes('huy')),
    cohorts: [...new Set(tags.flatMap(t => t.cohorts))].sort(),
    forAll: tags.some(t => t.all),
    retake: tags.some(t => t.retake),
    parent,
  };
}

export interface UnitFilter {
  /** khóa của người dùng, vd "K70"; rỗng = không lọc theo khóa */
  cohort: string;
  hideRetake: boolean;
}

/** Phương án có hợp với khóa của người dùng? Lớp ghi khóa khác (và không mở toàn trường) bị loại. */
export const unitAllowed = (u: Unit, f: UnitFilter): boolean =>
  !(f.hideRetake && u.retake) && (!f.cohort || u.forAll || !u.cohorts.length || u.cohorts.includes(f.cohort));

/**
 * Gom lớp thành học phần (theo Mã_HP + Mã_QL). Mỗi học phần có các thành phần cần chọn:
 * lớp học (lý thuyết, hoặc lớp gộp LT+BT), lớp bài tập (có Mã_lớp_kèm trỏ tới lớp lý thuyết,
 * phải chọn lớp kèm đúng lớp lý thuyết đã chọn) và lớp thí nghiệm.
 */
export function buildCourses(classes: Map<string, ClassInfo>): Map<string, Course> {
  const byKey = new Map<string, Course>();
  for (const c of classes.values()) {
    const key = c.hp + '|' + c.prog;
    let co = byKey.get(key);
    if (!co) {
      co = { key, hp: c.hp, prog: c.prog, name: c.name, nameEn: c.nameEn, kl: c.kl, credits: credits(c.kl), needTN: false, classes: [], components: [] };
      byKey.set(key, co);
    }
    if (!co.name && c.name) co.name = c.name;
    if (c.needTN) co.needTN = true;
    co.classes.push(c);
  }
  for (const co of byKey.values()) {
    co.classes.sort((a, b) => a.id.localeCompare(b.id));
    const ids = new Set(co.classes.map(c => c.id));
    const byId = new Map(co.classes.map(c => [c.id, c]));
    const hasParent = (c: ClassInfo) => !!c.kem && c.kem !== c.id && ids.has(c.kem);
    const comps: Record<ComponentId, Unit[]> = { main: [], bt: [], tn: [] };
    for (const c of co.classes) {
      if (isTN(c)) {
        // lớp TN kèm lớp TN khác: ghép thành một phương án; TN kèm lớp LT vẫn là thành phần riêng
        if (hasParent(c) && isTN(byId.get(c.kem)!)) continue;
        const kids = co.classes.filter(k => k !== c && isTN(k) && k.kem === c.id);
        if (kids.length) for (const k of kids) comps.tn.push(makeUnit([c, k]));
        else comps.tn.push(makeUnit([c]));
      } else if (hasParent(c) && !isTN(byId.get(c.kem)!)) {
        comps.bt.push(makeUnit([c], c.kem)); // lớp bài tập kèm lớp lý thuyết
      } else {
        comps.main.push(makeUnit([c]));
      }
    }
    // Nếu môn chỉ có lớp TN thì coi đó là lớp chính
    if (!comps.main.length && !comps.bt.length && comps.tn.length) {
      comps.main = comps.tn;
      comps.tn = [];
    }
    co.components = [];
    if (comps.main.length) co.components.push({ id: 'main', label: comps.bt.length ? 'Lớp lý thuyết' : 'Lớp học', units: comps.main });
    if (comps.bt.length) co.components.push({ id: 'bt', label: 'Lớp bài tập', units: comps.bt });
    if (comps.tn.length) co.components.push({ id: 'tn', label: 'Lớp thí nghiệm', units: comps.tn });
  }
  return byKey;
}

export type Selection = Partial<Record<ComponentId, string>>;

/** Lớp bài tập đi kèm được lớp lý thuyết `mainKey` (mainKey rỗng = chưa chọn lý thuyết: mọi lớp) */
export const btFor = (bt: Component, mainKey?: string): Unit[] => (mainKey ? bt.units.filter(u => u.parent === mainKey) : bt.units);

/**
 * Thành phần cần chọn của môn với lựa chọn hiện tại: bỏ "Lớp bài tập" khi lớp lý thuyết
 * đã chọn không có lớp bài tập kèm.
 */
export function requiredComponents(co: Course, sel: Selection = {}): Component[] {
  return co.components.filter(c => c.id !== 'bt' || !sel.main || btFor(c, sel.main).length > 0);
}

/** Môn đã chọn đủ lớp? */
export const courseDone = (co: Course, sel: Selection = {}): boolean => requiredComponents(co, sel).every(c => !!sel[c.id]);

/**
 * Sửa lựa chọn cho khớp file: chuyển dạng cũ "LT+BT" (khi bài tập còn ghép vào lớp lý thuyết)
 * sang main = LT, bt = BT; bỏ lớp bài tập không kèm lớp lý thuyết đã chọn.
 */
export function fixSelection(co: Course, sel: Selection): void {
  const main = co.components.find(c => c.id === 'main');
  const bt = co.components.find(c => c.id === 'bt');
  if (sel.main && main && !main.units.some(u => u.key === sel.main) && sel.main.includes('+')) {
    const [a, b] = sel.main.split('+');
    if (main.units.some(u => u.key === a)) {
      sel.main = a;
      if (bt?.units.some(u => u.key === b && u.parent === a)) sel.bt = b;
    }
  }
  if (sel.bt && bt) {
    const u = bt.units.find(x => x.key === sel.bt);
    if (u && sel.main && u.parent !== sel.main) delete sel.bt;
  }
}

export const fmt = (m: number): string =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

export const dayName = (d: number): string => (d === 8 ? 'CN' : 'Thứ ' + d);

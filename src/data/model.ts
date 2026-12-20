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

/** Một phương án chọn: 1 lớp, hoặc lớp cha + 1 lớp kèm. */
export interface Unit {
  key: string;
  classes: ClassInfo[];
  slots: UnitSlot[];
  full: boolean;
  cancelled: boolean;
}

export type ComponentId = 'main' | 'tn';

/** Một thành phần cần chọn của học phần (lớp học, lớp thí nghiệm). */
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

export function makeUnit(cls: ClassInfo[]): Unit {
  return {
    key: cls.map(c => c.id).join('+'),
    classes: cls,
    slots: cls.flatMap(c => c.slots.map(s => ({ ...s, classId: c.id, type: c.type }))),
    full: cls.some(c => c.max > 0 && c.dk >= c.max),
    cancelled: cls.some(c => norm(c.status).includes('huy')),
  };
}

/**
 * Gom lớp thành học phần (theo Mã_HP + Mã_QL). Mỗi học phần có các thành phần cần chọn
 * (lớp chính, lớp thí nghiệm); mỗi phương án là 1 lớp, hoặc lớp LT + 1 lớp BT kèm theo.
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
    const isChild = (c: ClassInfo) => !!c.kem && c.kem !== c.id && ids.has(c.kem);
    const comps: Record<ComponentId, Unit[]> = { main: [], tn: [] };
    for (const p of co.classes) {
      if (isChild(p)) continue;
      const kids = co.classes.filter(c => c !== p && isChild(c) && c.kem === p.id);
      const comp: ComponentId = isTN(p) ? 'tn' : 'main';
      if (kids.length) for (const k of kids) comps[comp].push(makeUnit([p, k]));
      else comps[comp].push(makeUnit([p]));
    }
    // Nếu môn chỉ có lớp TN thì coi đó là lớp chính
    if (!comps.main.length && comps.tn.length) {
      comps.main = comps.tn;
      comps.tn = [];
    }
    co.components = [];
    if (comps.main.length) co.components.push({ id: 'main', label: 'Lớp học', units: comps.main });
    if (comps.tn.length) co.components.push({ id: 'tn', label: 'Lớp thí nghiệm', units: comps.tn });
  }
  return byKey;
}

export const fmt = (m: number): string =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

export const dayName = (d: number): string => (d === 8 ? 'CN' : 'Thứ ' + d);

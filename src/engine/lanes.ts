// Chia làn cho các buổi chồng giờ nhau trong cùng một ngày (dùng cho lưới và ảnh PNG).

export interface Laned { lane: number; lanes: number }

/** items phải cùng một ngày; trả về làn và tổng số làn của nhóm chồng nhau chứa nó */
export function assignLanes<T>(items: T[], span: (t: T) => [number, number]): (T & Laned)[] {
  const sorted = items.map(t => Object.assign(t as T & Laned, { lane: 0, lanes: 1 }))
    .sort((a, b) => span(a)[0] - span(b)[0] || span(a)[1] - span(b)[1]);
  let group: (T & Laned)[] = [], gEnd = -1;
  const flush = () => {
    const ends: number[] = [];
    for (const b of group) {
      const [s, e] = span(b);
      let i = ends.findIndex(x => x <= s);
      if (i < 0) { i = ends.length; ends.push(0); }
      ends[i] = e;
      b.lane = i;
    }
    for (const b of group) b.lanes = ends.length;
    group = [];
  };
  for (const b of sorted) {
    const [s, e] = span(b);
    if (s >= gEnd) { flush(); gEnd = -1; }
    group.push(b);
    gEnd = Math.max(gEnd, e);
  }
  flush();
  return sorted;
}

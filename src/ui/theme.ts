// Nút chuyển chế độ Sáng / Tối. Mặc định theo hệ điều hành; lựa chọn được lưu lại.
const KEY = 'tkb-theme';
type Theme = 'light' | 'dark';

const current = (): Theme => {
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

function show(): void {
  const t = current();
  document.querySelectorAll<HTMLButtonElement>('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === t)));
}

export function initTheme(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-theme-set]').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.themeSet as Theme;
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(KEY, t); } catch { /* không lưu được thì thôi */ }
    show();
  }));
  // khi chưa chọn, đổi theo hệ điều hành
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', show);
  show();
}

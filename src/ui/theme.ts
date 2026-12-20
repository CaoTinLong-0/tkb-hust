// Nút chuyển chế độ Sáng / Tối. Mặc định sáng; lựa chọn được lưu lại.
const KEY = 'tkb-theme';
type Theme = 'light' | 'dark';

export const current = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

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
  show();
}

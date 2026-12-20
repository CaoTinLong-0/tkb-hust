import { $ } from './dom';

/** Hiện thông báo. Mặc định là chữ thuần; isHtml chỉ dùng với HTML đã escape. */
export function say(text: string, isHtml = false): void {
  const m = $('msg');
  if (!text) { m.hidden = true; m.innerHTML = ''; return; }
  m.hidden = false;
  if (isHtml) m.innerHTML = text; else m.textContent = text;
}

/* ============================================================
   军师AI · 图标系统
   统一的自定义 SVG 线性图标，替代界面中的 emoji 图标
   ============================================================ */

const UI_ICON_PATHS = {
  fan: '<path d="M12 20.4 4.7 8.2A9.6 9.6 0 0 1 19.3 8.2Z"/><path d="M12 20.4 8.2 6.4M12 20.4l3.8-14M12 20.4V5.6"/><circle cx="12" cy="20.4" r="1" fill="currentColor" stroke="none"/><path d="M18.5 2.4l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20.4C9 17.9 4 14.2 4 9.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6c0 4.6-5 8.3-8 10.8Z"/><path d="M7.4 8.5c.4-1 1.2-1.6 2.3-1.7"/><path d="M18.4 3.2l.4 1.2 1.2.4-1.2.4-.4 1.2-.4-1.2-1.2-.4 1.2-.4z" fill="currentColor" stroke="none"/>',
  bolt: '<path d="M13.4 2.8 5 13.5h5.4L9.5 21.2 19 10h-5.7z" fill="currentColor" stroke="none"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.6-3.6 3.4-5.7 7.5-5.7s6.9 2.1 7.5 5.7"/>',
  book: '<path d="M12 6.5C9.8 5 7 4.7 4.2 5.2v12.6c2.8-.5 5.6-.2 7.8 1.3 2.2-1.5 5-1.8 7.8-1.3V5.2C17 4.7 14.2 5 12 6.5Z"/><path d="M12 6.5v12.6"/>',
  history: '<path d="M4.2 12a7.8 7.8 0 1 0 2.3-5.5L4 8.9M4 4.5v4.4h4.4"/><path d="M12 8.2V12l2.6 1.6"/>',
  spark: '<path d="M12 2.8l1.7 5.3 5.3 1.7-5.3 1.7L12 16.8l-1.7-5.3L5 9.8l5.3-1.7z"/><path d="M18.6 15.6l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" fill="currentColor" stroke="none"/>',
  help: '<circle cx="12" cy="12" r="8.8"/><path d="M9.4 9.4a2.8 2.8 0 1 1 4.3 2.4c-1 .6-1.7 1.2-1.7 2.6"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/>',
  masks: '<path d="M4 5.2h7.2v6.2c0 2.3-1.6 4-3.6 4s-3.6-1.7-3.6-4z"/><path d="M9.5 9.5H20v5.8c0 2.6-2.3 4.7-5.3 4.7s-5.2-2.1-5.2-4.7z"/><path d="M12.7 12.2h1.2M16 12.2h1.2M13 16.4c1.2 1 2.7 1 3.9 0"/>',
  report: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 11.5h6M9 14.5h6M9 17.5h4"/>',
  leaf: '<path d="M12 20v-8"/><path d="M12 12C12 8 9 5.5 5 5.5c0 4 2.6 6.9 7 6.5M12 12c0-4 3-6.5 7-6.5 0 4-2.6 6.9-7 6.5"/>',
  orbit: '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  flame: '<path d="M12 21c3.7 0 6.2-2.5 6.2-6.1 0-2.5-1.5-4.3-3.2-5.9-.3 1.1-.9 1.9-1.7 2.4C13.4 8 11.7 5 9.1 3c.2 2.9-.9 5-2.6 7.1-1 1.3-1.5 2.7-1.5 4.3C5 18.4 8 21 12 21Z"/><path d="M12 20.6c1.6 0 2.8-1.2 2.8-2.8 0-1.5-.9-2.3-2-3.3-.5.9-1.2 1.4-2 1.8-.5.5-.8 1-.8 1.7 0 1.5 1 2.6 2 2.6Z"/>',
  cup: '<path d="M4.5 9h12v5.2a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 10.5h1.3a2.6 2.6 0 0 1 0 5.2h-1.3M8 4.5c-.7 1 .7 1.5 0 2.8M11.5 4.5c-.7 1 .7 1.5 0 2.8"/>',
  heartbreak: '<path d="M12 20.4C9 17.9 4 14.2 4 9.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6c0 4.6-5 8.3-8 10.8Z"/><path d="M12 7.4l-1.7 2.9 3.2 1.8-2.1 2.9"/>',
  coin: '<ellipse cx="12" cy="6.3" rx="7" ry="3.2"/><path d="M5 6.3v5.2c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2V6.3M5 11.5v5.2c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2v-5.2"/>',
  diamond: '<path d="M8 4h8l4 5-8 11L4 9z"/><path d="M4 9h16M9.2 4 8 9l4 11 4-11-1.2-5"/>',
  flower: '<circle cx="12" cy="12" r="2.2"/><path d="M12 9.8c-1.4-2.4-.7-4.6 0-5.6.7 1 1.4 3.2 0 5.6ZM14.2 12c2.4-1.4 4.6-.7 5.6 0-1 .7-3.2 1.4-5.6 0ZM12 14.2c1.4 2.4.7 4.6 0 5.6-.7-1-1.4-3.2 0-5.6ZM9.8 12c-2.4 1.4-4.6.7-5.6 0 1-.7 3.2-1.4 5.6 0Z"/>',
  crown: '<path d="M4 8l4 4 4-7 4 7 4-4-1.6 10.5H5.6z"/><path d="M5.8 18.5h12.4"/>',
  award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.7 13.8 7 21l5-2.7 5 2.7-1.7-7.2"/><path d="M12 6.5l.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z"/>',
  pin: '<path d="M12 21s6.2-5.4 6.2-10.4A6.2 6.2 0 0 0 5.8 10.6C5.8 15.6 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.1"/>',
  chat: '<path d="M4 5.5h16v11H9.5L4 20z"/><path d="M8 9.5h8M8 12.5h5"/>'
};

function uiIcon(name, cls) {
  const body = UI_ICON_PATHS[name];
  if (!body) return '';
  return `<svg class="ui-icon${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

const PERSONA_ICONS = { general: 'fan', sweetie: 'heart', blunt: 'bolt' };
const STAGE_ICONS = { pursue: 'leaf', ambiguous: 'orbit', hot: 'flame', plain: 'cup', crisis: 'heartbreak' };
const TACTIC_ICONS = { thrifty: 'coin', big: 'diamond', sweet: 'flower', perfect: 'crown' };

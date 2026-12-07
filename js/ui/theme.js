import { state } from '../db/store.js';

export function applyTheme() {
  const choice = state.settings.theme;
  const dark = choice === 'dark' || (choice === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#15101f' : '#f6f3fc';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => state.settings && applyTheme());

const LARGE_FONT_KEY = 'carenest_elder_large_font';

export function getLargeFontEnabled(): boolean {
  try {
    return localStorage.getItem(LARGE_FONT_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setLargeFontEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(LARGE_FONT_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('elder-large-font', enabled);
  }
}

export function applySavedPreferences(): void {
  setLargeFontEnabled(getLargeFontEnabled());
}

import { SiteSettings } from '../types/mahfil';
import { loadCachedSiteSettings, saveCachedSiteSettings } from './cache';

const ADMIN_SESSION_KEY = 'mahfil_khuji_admin_session_v1';
const ADMIN_CREDS_KEY = 'mahfil_khuji_admin_creds_v1';

export function loadSiteSettings(): SiteSettings {
  return loadCachedSiteSettings();
}

export function saveSiteSettings(settings: SiteSettings): void {
  saveCachedSiteSettings(settings);
}

export function loadAdminSession(): boolean {
  try {
    return localStorage.getItem(ADMIN_SESSION_KEY) === 'authenticated';
  } catch {
    return false;
  }
}

export function saveAdminSession(isAuthenticated: boolean): void {
  try {
    if (isAuthenticated) {
      localStorage.setItem(ADMIN_SESSION_KEY, 'authenticated');
    } else {
      localStorage.removeItem(ADMIN_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getAdminCredentials(): { username: string; password: string } {
  try {
    const raw = localStorage.getItem(ADMIN_CREDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.username && parsed.password) {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }
  return { username: 'admin', password: 'mahfil2026' };
}

export function saveAdminCredentials(username: string, password: string): void {
  try {
    localStorage.setItem(ADMIN_CREDS_KEY, JSON.stringify({ username, password }));
  } catch {
    // Ignore storage errors
  }
}

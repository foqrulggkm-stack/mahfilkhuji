import { MahfilEvent, SiteSettings } from '../types/mahfil';
import { purgeExpiredEvents } from './expiry';
import { mergeSiteSettings } from './siteSettings';

const CACHED_MAHFILS_KEY = 'mahfil_khuji_cached_events_v2';
const CACHED_SETTINGS_KEY = 'mahfil_khuji_cached_universal_settings_v2';

export function saveCachedMahfils(events: MahfilEvent[]): void {
  try {
    // Strip oversized inline base64 data URLs if needed to keep localStorage within quota
    const compact = events.slice(0, 80).map((ev) => {
      if (ev.posterUrl && ev.posterUrl.startsWith('data:') && ev.posterUrl.length > 150000) {
        return { ...ev, posterUrl: undefined };
      }
      return ev;
    });
    localStorage.setItem(CACHED_MAHFILS_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedMahfils(): MahfilEvent[] {
  try {
    const raw = localStorage.getItem(CACHED_MAHFILS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return purgeExpiredEvents(parsed);
  } catch {
    return [];
  }
}

export function saveCachedSiteSettings(settings: SiteSettings): void {
  try {
    localStorage.setItem(CACHED_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function loadCachedSiteSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(CACHED_SETTINGS_KEY);
    if (!raw) return mergeSiteSettings(null);
    return mergeSiteSettings(JSON.parse(raw));
  } catch {
    return mergeSiteSettings(null);
  }
}

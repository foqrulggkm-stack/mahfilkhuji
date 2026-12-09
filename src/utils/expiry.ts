import { MahfilEvent } from '../types/mahfil';
import { getLocalDateISO } from '../utils/bengali';

/**
 * Check if a Mahfil event is expired (i.e. final day has already passed strictly before today).
 */
export function isEventExpired(event: MahfilEvent): boolean {
  if (!event?.startDate) return false;
  const datePart = String(event.startDate).split('T')[0];
  const [sy, sm, sd] = datePart.split('-').map(Number);
  if (!sy || !sm || !sd || Number.isNaN(sy) || Number.isNaN(sm) || Number.isNaN(sd)) {
    return false;
  }

  const todayStr = getLocalDateISO(0);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const todayDate = new Date(ty, tm - 1, td, 0, 0, 0, 0);

  const startDate = new Date(sy, sm - 1, sd, 0, 0, 0, 0);

  const duration = Math.max(1, event.durationDays || 1);
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + (duration - 1));

  // If endDate is strictly before today, it is expired
  return endDate < todayDate;
}

/**
 * Filter out expired events from a list of Mahfils.
 */
export function purgeExpiredEvents(events: MahfilEvent[]): MahfilEvent[] {
  return events.filter((ev) => !isEventExpired(ev));
}

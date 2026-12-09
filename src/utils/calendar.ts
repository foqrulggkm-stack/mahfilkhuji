import { MahfilEvent } from '../types/mahfil';

function getExclusiveEndDateCompact(startDateIso: string, durationDays = 1): string {
  const datePart = String(startDateIso || '').split('T')[0];
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return datePart.replace(/-/g, '');
  const end = new Date(y, m - 1, d);
  end.setDate(end.getDate() + Math.max(1, durationDays || 1));
  const ey = end.getFullYear();
  const em = String(end.getMonth() + 1).padStart(2, '0');
  const ed = String(end.getDate()).padStart(2, '0');
  return `${ey}${em}${ed}`;
}

/**
 * Generate and download an .ics calendar file for the Mahfil event in Bengali.
 */
export function downloadIcsCalendar(event: MahfilEvent) {
  if (!event || !event.startDate) return;

  const title = `${event.title} - ${event.venue}`;
  const startDateStr = event.startDate.split('T')[0].replace(/-/g, ''); // YYYYMMDD
  const endDateStr = getExclusiveEndDateCompact(event.startDate, event.durationDays);
  const location = `${event.venue}, ${event.union ? event.union + ', ' : ''}${event.upazila}, ${event.district}, বাংলাদেশ`;
  const description = `ওয়াজ ও দোয়ার মাহফিল। সময়: ${event.startTime}। বক্তাগণ: ${(event.speakers || []).map(s => `${s.name} (${s.role})`).join(', ')}। ${event.travelNote ? 'দিকনির্দেশনা: ' + event.travelNote : ''}`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mahfil Khuji//Bangladesh Waz Directory//BN',
    'BEGIN:VEVENT',
    `UID:mahfil-${event.id}-${Date.now()}@mahfilkhuji.com`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART;VALUE=DATE:${startDateStr}`,
    `DTEND;VALUE=DATE:${endDateStr}`,
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    `LOCATION:${escapeIcs(location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `mahfil-${event.startDate}-${event.id.slice(0, 6)}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generate Google Calendar URL for 1-click creation.
 */
export function getGoogleCalendarUrl(event: MahfilEvent): string {
  if (!event || !event.startDate) return '#';
  const title = encodeURIComponent(`${event.title} - ${event.venue}`);
  const startCompact = event.startDate.split('T')[0].replace(/-/g, '');
  const endCompact = getExclusiveEndDateCompact(event.startDate, event.durationDays);
  const dates = `${startCompact}/${endCompact}`;
  const details = encodeURIComponent(`সময়: ${event.startTime}\nবক্তাগণ: ${(event.speakers || []).map(s => `${s.name} (${s.role})`).join(', ')}\n${event.travelNote ? 'দিকনির্দেশনা: ' + event.travelNote : ''}`);
  const location = encodeURIComponent(`${event.venue}, ${event.union ? event.union + ', ' : ''}${event.upazila}, ${event.district}, বাংলাদেশ`);

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&details=${details}&location=${location}`;
}

function escapeIcs(str: string): string {
  return str
    .replace(/[\\;,]/g, (match) => '\\' + match)
    .replace(/\n/g, '\\n');
}

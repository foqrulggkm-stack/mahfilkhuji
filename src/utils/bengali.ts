import { MahfilEvent, MahfilStatus, TimeSlotFilter } from '../types/mahfil';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BENGALI_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

export function toBengaliDigits(input: number | string): string {
  return String(input).replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function toEnglishDigits(input: string): string {
  return String(input).replace(/[০-৯]/g, (ch) => {
    const idx = BENGALI_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

/**
 * Returns current Date components in Asia/Dhaka timezone safely.
 */
export function getDhakaNowParts(): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  isoDate: string;
} {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const year = get('year') || now.getFullYear();
    const month = get('month') || now.getMonth() + 1;
    const day = get('day') || now.getDate();
    let hour = get('hour');
    if (hour === 24) hour = 0;
    const minute = get('minute');
    const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { year, month, day, hour, minute, isoDate };
  } catch {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    return {
      year,
      month,
      day,
      hour: now.getHours(),
      minute: now.getMinutes(),
      isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  }
}

export function getLocalDateISO(offsetDays = 0): string {
  const { year, month, day } = getDhakaNowParts();
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const { year, month } = getDhakaNowParts();
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatBengaliMonthYear(monthKey: string): string {
  const [y, m] = String(monthKey || '').split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return '';
  const monthName = BENGALI_MONTHS[m - 1] ?? '';
  return `${monthName} ${toBengaliDigits(y)}`;
}

export function parseISODate(isoDate: string): Date {
  const datePart = String(isoDate || '').split('T')[0];
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d || Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) {
    return new Date(NaN);
  }
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function formatBengaliDate(isoDate: string): string {
  if (!isoDate) return '';
  const date = parseISODate(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const day = toBengaliDigits(date.getDate());
  const month = BENGALI_MONTHS[date.getMonth()] ?? '';
  const year = toBengaliDigits(date.getFullYear());
  const weekday = BENGALI_WEEKDAYS[date.getDay()] ?? '';
  return `${day} ${month} ${year} (${weekday})`;
}

export function formatShortBengaliDate(isoDate: string): string {
  if (!isoDate) return '';
  const date = parseISODate(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const day = toBengaliDigits(date.getDate());
  const month = BENGALI_MONTHS[date.getMonth()] ?? '';
  const weekday = BENGALI_WEEKDAYS[date.getDay()] ?? '';
  return `${day} ${month}, ${weekday}`;
}

export function getRelativeDayLabel(isoDate: string, durationDays = 1): string | null {
  const todayStr = getLocalDateISO(0);
  const tomorrowStr = getLocalDateISO(1);

  if (isoDate === todayStr) return 'আজকের মাহফিল';
  if (isoDate === tomorrowStr) return 'আগামীকাল';

  const start = parseISODate(isoDate);
  if (Number.isNaN(start.getTime())) return null;
  const today = parseISODate(todayStr);
  const end = new Date(start);
  end.setDate(start.getDate() + Math.max(0, durationDays - 1));
  if (today >= start && today <= end) {
    return 'চলমান মাহফিল';
  }
  return null;
}

export function isDateInTimeframe(
  isoDate: string,
  durationDays: number,
  timeframe: 'all' | 'today' | 'tomorrow' | 'week'
): boolean {
  if (timeframe === 'all') return true;

  const today = parseISODate(getLocalDateISO(0));
  const tomorrow = parseISODate(getLocalDateISO(1));
  const weekEnd = parseISODate(getLocalDateISO(7));

  const start = parseISODate(isoDate);
  if (Number.isNaN(start.getTime())) return false;
  const end = new Date(start);
  end.setDate(start.getDate() + Math.max(0, durationDays - 1));

  if (timeframe === 'today') {
    return today >= start && today <= end;
  }
  if (timeframe === 'tomorrow') {
    return tomorrow >= start && tomorrow <= end;
  }
  if (timeframe === 'week') {
    return end >= today && start <= weekEnd;
  }
  return true;
}

export function getTimeSlotFromStartTime(startTime: string): Exclude<TimeSlotFilter, 'all'> {
  const txt = String(startTime || '').toLowerCase();
  if (
    txt.includes('সকাল') ||
    txt.includes('ফজর') ||
    txt.includes('দুপুর') ||
    txt.includes('যোহর') ||
    txt.includes('জোহর') ||
    txt.includes('জুমা')
  ) {
    return 'morning_noon';
  }
  if (
    txt.includes('এশা') ||
    txt.includes('ইশা') ||
    txt.includes('রাত') ||
    txt.includes('তাহাজ্জুদ')
  ) {
    return 'isha_night';
  }
  if (txt.includes('আসর') || txt.includes('বিকাল') || txt.includes('মাগরিব') || txt.includes('সন্ধ্যা')) {
    return 'afternoon_maghrib';
  }
  // Numeric fallback
  const match = toEnglishDigits(txt).match(/(\d{1,2})\s*:/);
  if (match) {
    const h = Number(match[1]);
    if (h >= 7 && h <= 11) return 'isha_night'; // 7:00 PM - 11:59 PM in BD Mahfil context
    if (h >= 12 || h <= 2) return 'morning_noon';
    if (h >= 3 && h <= 6) return 'afternoon_maghrib';
  }
  return 'afternoon_maghrib';
}

function estimateStartMinutesOfDay(startTime: string): number {
  const txt = String(startTime || '');
  const eng = toEnglishDigits(txt);
  const timeMatch = eng.match(/(\d{1,2})\s*[:.]\s*(\d{2})/);

  const isMorning = txt.includes('সকাল') || txt.includes('ফজর');
  const isNoon = txt.includes('দুপুর') || txt.includes('যোহর') || txt.includes('জোহর');
  const isAfternoon = txt.includes('বিকাল') || txt.includes('আসর');
  const isEvening = txt.includes('সন্ধ্যা') || txt.includes('মাগরিব');
  const isNight = txt.includes('রাত') || txt.includes('এশা') || txt.includes('ইশা');

  if (timeMatch) {
    let h = Number(timeMatch[1]);
    const m = Math.min(59, Math.max(0, Number(timeMatch[2])));
    if ((isAfternoon || isEvening || isNight) && h >= 1 && h < 12) {
      h += 12;
    } else if (isNoon && h >= 1 && h <= 3) {
      h += 12;
    } else if (!isMorning && h >= 3 && h <= 11) {
      // Most Waz Mahfils between 3 and 11 are PM
      h += 12;
    }
    return h * 60 + m;
  }

  if (txt.includes('ফজর')) return 5 * 60 + 30;
  if (txt.includes('সকাল')) return 9 * 60;
  if (isNoon) return 14 * 60;
  if (txt.includes('আসর') || txt.includes('বিকাল')) return 16 * 60 + 30;
  if (isEvening) return 17 * 60 + 45;
  if (isNight) return 19 * 60 + 30;
  return 16 * 60 + 30;
}

export interface LiveCountdownInfo {
  badgeType: 'ongoing' | 'today' | null;
  countdownText: string | null;
}

export function getLiveCountdownInfo(event: MahfilEvent): LiveCountdownInfo {
  if (!event?.startDate) return { badgeType: null, countdownText: null };
  if (event.status === 'postponed') return { badgeType: null, countdownText: null };

  const dhaka = getDhakaNowParts();
  const today = parseISODate(dhaka.isoDate);
  const start = parseISODate(event.startDate);
  if (Number.isNaN(start.getTime())) return { badgeType: null, countdownText: null };

  const duration = Math.max(1, event.durationDays || 1);
  const end = new Date(start);
  end.setDate(start.getDate() + (duration - 1));

  if (event.status === 'ongoing') {
    return {
      badgeType: 'ongoing',
      countdownText: 'মাহফিল এখন চলমান রয়েছে',
    };
  }

  const isStartingToday = event.startDate.split('T')[0] === dhaka.isoDate;
  const isOngoingMultiDay = today > start && today <= end;

  if (isOngoingMultiDay) {
    return {
      badgeType: 'ongoing',
      countdownText: `চলমান মাহফিল (${event.startTime || 'আজ সারাদিন'})`,
    };
  }

  if (isStartingToday) {
    const nowMinutes = dhaka.hour * 60 + dhaka.minute;
    const startMinutes = estimateStartMinutesOfDay(event.startTime);
    const diff = startMinutes - nowMinutes;

    if (diff <= 0 && diff >= -360) {
      return {
        badgeType: 'ongoing',
        countdownText: 'মাহফিল এখন চলছে',
      };
    }

    if (diff > 0) {
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      const parts: string[] = [];
      if (hrs > 0) parts.push(`${toBengaliDigits(hrs)} ঘণ্টা`);
      if (mins > 0 || hrs === 0) parts.push(`${toBengaliDigits(mins)} মিনিট`);
      return {
        badgeType: 'today',
        countdownText: `শুরু হতে বাকি: ${parts.join(' ')}`,
      };
    }

    return {
      badgeType: 'today',
      countdownText: event.startTime ? `আজ ${event.startTime}` : 'আজকে অনুষ্ঠিত হচ্ছে',
    };
  }

  return { badgeType: null, countdownText: null };
}

export function isRecentlyAdded(createdAt?: string): boolean {
  if (!createdAt) return false;
  const createdTime = new Date(createdAt).getTime();
  if (Number.isNaN(createdTime)) return false;
  const diffHours = (Date.now() - createdTime) / (1000 * 60 * 60);
  return diffHours >= 0 && diffHours <= 48;
}

export function getMahfilStatusInfo(status?: MahfilStatus): {
  label: string;
  toneClass: string;
} | null {
  switch (status) {
    case 'ongoing':
      return {
        label: 'চলমান',
        toneClass: 'bg-[#114B36] text-white',
      };
    case 'time_changed':
      return {
        label: 'সময় পরিবর্তন হয়েছে',
        toneClass: 'bg-[#B45309] text-white',
      };
    case 'postponed':
      return {
        label: 'স্থগিত',
        toneClass: 'bg-[#991B1B] text-white',
      };
    case 'normal':
    default:
      return null;
  }
}

export function formatDurationLabel(days: number): string {
  if (days <= 1) return '১ দিনব্যাপী';
  return `${toBengaliDigits(days)} দিনব্যাপী`;
}

export function formatLocationPath(
  event: Pick<MahfilEvent, 'union' | 'upazila' | 'district'>
): string {
  if (event.union && event.union.trim().length > 0) {
    return `${event.union}, ${event.upazila}, ${event.district}`;
  }
  return `${event.upazila}, ${event.district}`;
}

export function getSafeGoogleMapsUrl(
  event: Pick<MahfilEvent, 'mapUrl' | 'venue' | 'union' | 'upazila' | 'district'>
): string {
  const custom = event?.mapUrl?.trim();
  if (custom && /^https?:\/\//i.test(custom)) {
    return custom;
  }
  const queryText = `${event?.venue || ''}, ${event?.union ? event.union + ', ' : ''}${
    event?.upazila || ''
  }, ${event?.district || ''}, বাংলাদেশ`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`;
}

export function sanitizeTelHref(phone?: string): string | null {
  if (!phone) return null;
  const eng = toEnglishDigits(phone).replace(/[^\d+]/g, '');
  if (eng.length < 6) return null;
  return `tel:${eng}`;
}

export function isPotentialDuplicateEvent(
  candidate: Pick<MahfilEvent, 'id' | 'title' | 'startDate' | 'district' | 'upazila' | 'venue'>,
  existingEvents: MahfilEvent[]
): MahfilEvent | null {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const cTitle = norm(candidate.title || '');
  const cVenue = norm(candidate.venue || '');
  if (!candidate.startDate || !candidate.district || !candidate.upazila) return null;

  for (const ev of existingEvents) {
    if (ev.id === candidate.id) continue;
    if (
      ev.startDate === candidate.startDate &&
      ev.district === candidate.district &&
      ev.upazila === candidate.upazila
    ) {
      const eTitle = norm(ev.title || '');
      const eVenue = norm(ev.venue || '');
      if (
        (cVenue && eVenue && (eVenue.includes(cVenue) || cVenue.includes(eVenue))) ||
        (cTitle && eTitle && (eTitle.includes(cTitle) || cTitle.includes(eTitle)))
      ) {
        return ev;
      }
    }
  }
  return null;
}

export function buildShareableSummary(event: MahfilEvent): string {
  const lines = [
    `মাহফিলের দাওয়াত: ${event.title}`,
    `তারিখ: ${formatBengaliDate(event.startDate)} (${formatDurationLabel(event.durationDays)})`,
    `সময়: ${event.startTime}`,
    `স্থান: ${event.venue}`,
    `এলাকা: ${formatLocationPath(event)}`,
  ];

  if (event.category) {
    lines.push(`ধরন: ${event.category}`);
  }

  if (event.travelNote?.trim()) {
    lines.push(`যাতায়াত নির্দেশনা: ${event.travelNote.trim()}`);
  }

  if (event.tabarrukStatus === 'yes') {
    lines.push(
      `তবারক: ব্যবস্থা রয়েছে${event.tabarrukNote?.trim() ? ` (${event.tabarrukNote.trim()})` : ''}`
    );
  }

  lines.push(
    '',
    'আমন্ত্রিত ওলামায়ে কেরাম:',
    ...(event.speakers || []).map(
      (sp, idx) => `${toBengaliDigits(idx + 1)}. ${sp.name}${sp.role ? ` (${sp.role})` : ''}`
    )
  );

  if (event.organizerPhone?.trim()) {
    lines.push('', `যোগাযোগ: ${event.organizerPhone.trim()}`);
  }

  if (event.organizerInfo?.trim()) {
    lines.push(`আয়োজক / তথ্য: ${event.organizerInfo.trim()}`);
  }

  lines.push('', '— মাহফিল খুঁজি (বাংলাদেশের ওয়াজ মাহফিল নির্দেশিকা)');
  return lines.join('\n');
}

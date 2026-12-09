import {
  ALL_BANGLADESH_DISTRICTS,
  getUnionsByUpazila,
  getUpazilasByDistrict,
} from '../data/locations';
import { MahfilCategory, MahfilStatus, Speaker, TabarrukStatus } from '../types/mahfil';

export interface ExtractedPosterSpeaker {
  name: string;
  role: string;
}

export interface ExtractedPosterRaw {
  district?: string | null;
  upazila?: string | null;
  union?: string | null;
  category?: string | null;
  status?: string | null;
  title?: string | null;
  venue?: string | null;
  startDate?: string | null;
  durationDays?: number | null;
  startTime?: string | null;
  tabarrukStatus?: 'yes' | 'no' | 'unspecified' | null;
  tabarrukNote?: string | null;
  speakers?: ExtractedPosterSpeaker[] | null;
  organizerPhone?: string | null;
  mapUrl?: string | null;
  travelNote?: string | null;
  organizerInfo?: string | null;
  confidenceNotes?: string[] | null;
}

export interface NormalizedPosterResult {
  district?: string;
  upazila?: string;
  union?: string;
  category?: MahfilCategory;
  status?: MahfilStatus;
  title?: string;
  venue?: string;
  startDate?: string;
  durationDays?: number;
  startTime?: string;
  tabarrukStatus?: TabarrukStatus;
  tabarrukNote?: string;
  speakers?: Speaker[];
  organizerPhone?: string;
  mapUrl?: string;
  travelNote?: string;
  organizerInfo?: string;
  filledLabels: string[];
  reviewWarnings: string[];
}

export interface LocationMatcherOptions {
  districts?: string[];
  getUpazilas?: (district: string) => string[];
  getUnions?: (district: string, upazila: string) => string[];
}

export const POSTER_EXTRACTION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    district: {
      type: ['string', 'null'],
      description:
        'Bangladesh district name in Bangla (e.g., ঢাকা, কুমিল্লা, চট্টগ্রাম). Empty string or null if not clearly printed on the poster.',
    },
    upazila: {
      type: ['string', 'null'],
      description:
        'Upazila or Thana name in Bangla. Empty string or null if not clearly visible on the poster.',
    },
    union: {
      type: ['string', 'null'],
      description:
        'Union or Pourashava name in Bangla if explicitly printed. Otherwise empty string or null.',
    },
    category: {
      type: ['string', 'null'],
      description:
        'Closest matching category from: "বার্ষিক তাফসিরুল কুরআন মাহফিল", "ওয়াজ ও দোয়ার মাহফিল", "ইসলামি সম্মেলন", "ইসালে সাওয়াব মাহফিল", "মাসিক/সাপ্তাহিক মাহফিল", "অন্যান্য". Empty string or null if unclear.',
    },
    status: {
      type: ['string', 'null'],
      description:
        'One of "normal", "time_changed", "postponed", or "" if no postponement or schedule-change notice is printed.',
    },
    title: {
      type: ['string', 'null'],
      description: 'Main event title / decorative calligraphy heading in Bangla.',
    },
    venue: {
      type: ['string', 'null'],
      description:
        'Full venue description including mosque, madrasa, eidgah, village/para/area if clearly printed.',
    },
    startDate: {
      type: ['string', 'null'],
      description:
        'Start date strictly in ISO format YYYY-MM-DD (convert Bengali numerals/dates accurately ONLY when day, month, and year are explicitly printed). Empty string or null if missing or ambiguous.',
    },
    durationDays: {
      type: ['integer', 'null'],
      description:
        'Total number of days (e.g. 1, 2, 3, 4, 5, 7) if explicitly mentioned or clearly a multi-day date range. Null if not mentioned.',
    },
    startTime: {
      type: ['string', 'null'],
      description:
        'Start time in Bangla (e.g., বাদ যোহর, বাদ আসর, বাদ মাগরিব, বাদ এশা, বা নির্দিষ্ট সময়). Empty string or null if not visible.',
    },
    tabarrukStatus: {
      type: ['string', 'null'],
      enum: ['yes', 'no', 'unspecified', null],
      description:
        '"yes" if তবারক/খাবার/মিষ্টি/নেওয়াজ বিতরণ is explicitly mentioned, "no" if explicitly stated unavailable, otherwise "unspecified".',
    },
    tabarrukNote: {
      type: ['string', 'null'],
      description: 'Optional short note about tabarruk/food distribution if printed on poster.',
    },
    speakers: {
      type: 'array',
      description: 'List of invited speakers/guests/presidents clearly visible on the poster.',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Speaker or guest full name with honorific if printed.',
          },
          role: {
            type: 'string',
            description:
              'Role mapped to one of: "প্রধান বক্তা", "প্রধান মুফাসসির", "প্রধান অতিথি", "বিশেষ অতিথি", "বিশেষ বক্তা", "সভাপতিত্বে", "কুরআন তিলাওয়াত".',
          },
        },
        required: ['name', 'role'],
      },
    },
    organizerPhone: {
      type: ['string', 'null'],
      description:
        'Organizer or contact mobile number converted to ASCII digits (e.g., 017XXXXXXXX). Empty string or null if not printed.',
    },
    mapUrl: {
      type: ['string', 'null'],
      description: 'Google Maps URL ONLY if explicitly printed as text on the poster; otherwise "".',
    },
    travelNote: {
      type: ['string', 'null'],
      description: 'Directions, landmarks, or travel notes if printed. Empty string or null if absent.',
    },
    organizerInfo: {
      type: ['string', 'null'],
      description:
        'Organizing committee name, women parda/projector arrangement notes, or extra details printed on the poster.',
    },
    confidenceNotes: {
      type: 'array',
      description:
        'Short Bangla notes about any stylized calligraphy, blurry, cropped, or missing fields the user should verify.',
      items: { type: 'string' },
    },
  },
} as const;

const BENGALI_TO_ASCII_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const ENGLISH_TO_BANGLA_DISTRICT: Record<string, string> = {
  dhaka: 'ঢাকা',
  gazipur: 'গাজীপুর',
  narayanganj: 'নারায়ণগঞ্জ',
  narsingdi: 'নরসিংদী',
  kishoreganj: 'কিশোরগঞ্জ',
  tangail: 'টাঙ্গাইল',
  manikganj: 'মানিকগঞ্জ',
  munshiganj: 'মুন্সীগঞ্জ',
  faridpur: 'ফরিদপুর',
  madaripur: 'মাদারীপুর',
  gopalganj: 'গোপালগঞ্জ',
  rajbari: 'রাজবাড়ী',
  shariatpur: 'শরীয়তপুর',
  chattogram: 'চট্টগ্রাম',
  chittagong: 'চট্টগ্রাম',
  comilla: 'কুমিল্লা',
  cumilla: 'কুমিল্লা',
  feni: 'ফেনী',
  noakhali: 'নোয়াখালী',
  lakshmipur: 'লক্ষ্মীপুর',
  laxmipur: 'লক্ষ্মীপুর',
  chandpur: 'চাঁদপুর',
  brahmanbaria: 'ব্রাহ্মণবাড়িয়া',
  coxsbazar: 'কক্সবাজার',
  rangamati: 'রাঙ্গামাটি',
  bandarban: 'বান্দরবান',
  khagrachhari: 'খাগড়াছড়ি',
  khagrachari: 'খাগড়াছড়ি',
  rajshahi: 'রাজশাহী',
  bogra: 'বগুড়া',
  bogura: 'বগুড়া',
  pabna: 'পাবনা',
  sirajganj: 'সিরাজগঞ্জ',
  naogaon: 'নওগাঁ',
  natore: 'নাটোর',
  joypurhat: 'জয়পুরহাট',
  chapainawabganj: 'চাঁপাইনবাবগঞ্জ',
  nawabganj: 'চাঁপাইনবাবগঞ্জ',
  rangpur: 'রংপুর',
  dinajpur: 'দিনাজপুর',
  kurigram: 'কুড়িগ্রাম',
  gaibandha: 'গাইবান্ধা',
  lalmonirhat: 'লালমনিরহাট',
  nilphamari: 'নীলফামারী',
  thakurgaon: 'ঠাকুরগাঁও',
  panchagarh: 'পঞ্চগড়',
  khulna: 'খুলনা',
  jessore: 'যশোর',
  jashore: 'যশোর',
  satkhira: 'সাতক্ষীরা',
  bagerhat: 'বাগেরহাট',
  kushtia: 'কুষ্টিয়া',
  chuadanga: 'চুয়াডাঙ্গা',
  meherpur: 'মেহেরপুর',
  jhenaidah: 'ঝিনাইদহ',
  magura: 'মাগুরা',
  narail: 'নড়াইল',
  sylhet: 'সিলেট',
  sunamganj: 'সুনামগঞ্জ',
  habiganj: 'হবিগঞ্জ',
  moulvibazar: 'মৌলভীবাজার',
  mymensingh: 'ময়মনসিংহ',
  jamalpur: 'জামালপুর',
  sherpur: 'শেরপুর',
  netrokona: 'নেত্রকোণা',
  netrakona: 'নেত্রকোণা',
  barisal: 'বরিশাল',
  barishal: 'বরিশাল',
  patuakhali: 'পটুয়াখালী',
  bhola: 'ভোলা',
  barguna: 'বরগুনা',
  pirojpur: 'পিরোজপুর',
  jhalokathi: 'ঝালকাঠি',
  jhalakati: 'ঝালকাঠি',
};

function toAsciiDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BENGALI_TO_ASCII_DIGITS[ch] ?? ch);
}

function normalizeBanglaLocationToken(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['’`.:,;-]/g, '')
    .replace(/\b(district|upazila|thana|union|pourashava|municipality|sadar)\b/gi, (m) =>
      m.toLowerCase() === 'sadar' ? 'সদর' : ''
    )
    .replace(/(জেলা|উপজেলা|থানা|ইউনিয়ন|ইউনিয়ন|পৌরসভা|নগর|সিটি|সার্কেল)/g, '')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/য়/g, 'য়')
    .replace(/য/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/ং/g, 'ঙ')
    .replace(/\s+/g, '');
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function findBestCandidate(query: string, candidates: string[]): string {
  const trimmed = query.trim();
  if (!trimmed || candidates.length === 0) return '';

  const exact = candidates.find((c) => c.toLowerCase().trim() === trimmed.toLowerCase());
  if (exact) return exact;

  const normQuery = normalizeBanglaLocationToken(trimmed);
  if (!normQuery) return '';

  const normExact = candidates.find((c) => normalizeBanglaLocationToken(c) === normQuery);
  if (normExact) return normExact;

  const startsWith = candidates.find((c) => {
    const nc = normalizeBanglaLocationToken(c);
    return nc.startsWith(normQuery) || normQuery.startsWith(nc);
  });
  if (startsWith) return startsWith;

  const includes = candidates.find((c) => {
    const nc = normalizeBanglaLocationToken(c);
    return (
      nc.length >= 3 &&
      normQuery.length >= 3 &&
      (nc.includes(normQuery) || normQuery.includes(nc))
    );
  });
  if (includes) return includes;

  // Bounded Levenshtein fuzzy match for minor Bangla OCR spelling deviations
  if (normQuery.length >= 4) {
    let bestCandidate = '';
    let bestDist = Infinity;
    const maxAllowed = normQuery.length >= 7 ? 2 : 1;
    for (const candidate of candidates) {
      const nc = normalizeBanglaLocationToken(candidate);
      if (Math.abs(nc.length - normQuery.length) > maxAllowed) continue;
      const dist = editDistance(normQuery, nc);
      if (dist <= maxAllowed && dist < bestDist) {
        bestDist = dist;
        bestCandidate = candidate;
      }
    }
    if (bestCandidate) return bestCandidate;
  }

  return '';
}

export function matchLocationHierarchy(
  rawDistrict?: string | null,
  rawUpazila?: string | null,
  rawUnion?: string | null,
  options?: LocationMatcherOptions
): { district: string; upazila: string; union: string } {
  const districtNames =
    options?.districts || ALL_BANGLADESH_DISTRICTS.map((d) => d.name);
  const resolveUpazilas = options?.getUpazilas || getUpazilasByDistrict;
  const resolveUnions = options?.getUnions || getUnionsByUpazila;

  let matchedDistrict = '';
  if (rawDistrict && rawDistrict.trim()) {
    const englishKey = rawDistrict.toLowerCase().replace(/[^a-z]/g, '');
    const mappedFromEnglish = ENGLISH_TO_BANGLA_DISTRICT[englishKey];
    matchedDistrict = mappedFromEnglish || findBestCandidate(rawDistrict, districtNames);
  }

  // If district wasn't identified directly but upazila unambiguously matches 1 district, infer it
  if (!matchedDistrict && rawUpazila && rawUpazila.trim()) {
    const upazilaMatches: { district: string; upazila: string }[] = [];
    for (const districtName of districtNames) {
      const candidate = findBestCandidate(rawUpazila, resolveUpazilas(districtName));
      if (candidate) {
        upazilaMatches.push({ district: districtName, upazila: candidate });
      }
    }
    if (upazilaMatches.length === 1) {
      matchedDistrict = upazilaMatches[0].district;
    }
  }

  let matchedUpazila = '';
  if (matchedDistrict && rawUpazila && rawUpazila.trim()) {
    const upazilas = resolveUpazilas(matchedDistrict);
    matchedUpazila = findBestCandidate(rawUpazila, upazilas);
  }

  let matchedUnion = '';
  if (matchedDistrict && matchedUpazila && rawUnion && rawUnion.trim()) {
    const unions = resolveUnions(matchedDistrict, matchedUpazila);
    matchedUnion = findBestCandidate(rawUnion, unions);
  }

  return {
    district: matchedDistrict,
    upazila: matchedUpazila,
    union: matchedUnion,
  };
}

export function normalizeCategory(raw?: string | null): MahfilCategory | undefined {
  if (!raw || !raw.trim()) return undefined;
  const text = raw.trim();

  if (text.includes('তাফসির') || text.includes('তাফসীর')) {
    return 'বার্ষিক তাফসিরুল কুরআন মাহফিল';
  }
  if (text.includes('ওয়াজ') || text.includes('দোয়া') || text.includes('দোয়ার')) {
    return 'ওয়াজ ও দোয়ার মাহফিল';
  }
  if (
    text.includes('ইছালে') ||
    text.includes('ইসালে') ||
    text.includes('সাওয়াব') ||
    text.includes('ছওয়াব')
  ) {
    return 'ইসালে সাওয়াব মাহফিল';
  }
  if (text.includes('মাসিক') || text.includes('সাপ্তাহিক')) {
    return 'মাসিক/সাপ্তাহিক মাহফিল';
  }
  if (text.includes('সম্মেলন') || text.includes('মহাসম্মেলন')) {
    return 'ইসলামি সম্মেলন';
  }
  if (text === 'অন্যান্য') {
    return 'অন্যান্য';
  }
  return undefined;
}

export function normalizeStatus(raw?: string | null): MahfilStatus | undefined {
  if (!raw || !raw.trim()) return undefined;
  const text = raw.trim().toLowerCase();
  if (text === 'postponed' || text.includes('স্থগিত')) return 'postponed';
  if (text === 'time_changed' || text.includes('পরিবর্তন')) return 'time_changed';
  if (text === 'ongoing' || text.includes('চলমান')) return 'ongoing';
  if (text === 'normal' || text.includes('স্বাভাবিক')) return 'normal';
  return undefined;
}

const VALID_DURATIONS = [1, 2, 3, 4, 5, 7];

export function normalizeDurationDays(raw?: number | string | null): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const parsed = Number(toAsciiDigits(String(raw)).replace(/[^0-9]/g, ''));
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  if (VALID_DURATIONS.includes(parsed)) return parsed;
  let nearest = 1;
  let minDiff = Infinity;
  for (const d of VALID_DURATIONS) {
    const diff = Math.abs(d - parsed);
    if (diff < minDiff) {
      minDiff = diff;
      nearest = d;
    }
  }
  return nearest;
}

export function normalizeStartTime(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const t = raw.trim();
  if (t.includes('যোহর') || t.includes('জোহর')) {
    return 'বাদ যোহর (দুপুর ২:০০)';
  }
  if (t.includes('আসর') || t.includes('আছর')) {
    return 'বাদ আসর (বিকাল ৪:৩০)';
  }
  if (t.includes('মাগরিব')) {
    return 'বাদ মাগরিব (সন্ধ্যা ৫:৪৫)';
  }
  if (t.includes('এশা') || t.includes('ইশা')) {
    return 'বাদ এশা (রাত ৭:৩০)';
  }
  return t;
}

const SUPPORTED_ROLES = [
  'প্রধান বক্তা',
  'প্রধান মুফাসসির',
  'প্রধান অতিথি',
  'বিশেষ অতিথি',
  'বিশেষ বক্তা',
  'সভাপতিত্বে',
  'কুরআন তিলাওয়াত',
];

export function normalizeSpeakerRole(raw?: string | null): string {
  const t = (raw || '').trim();
  if (!t) return 'বিশেষ বক্তা';
  if (SUPPORTED_ROLES.includes(t)) return t;
  if (t.includes('মুফাসসির')) return 'প্রধান মুফাসসির';
  if (t.includes('প্রধান বক্তা') || t.includes('প্রধান আলোচক') || t.includes('প্রধান ওয়ায়েজ')) {
    return 'প্রধান বক্তা';
  }
  if (t.includes('প্রধান অতিথি')) return 'প্রধান অতিথি';
  if (t.includes('বিশেষ অতিথি')) return 'বিশেষ অতিথি';
  if (t.includes('সভাপতি')) return 'সভাপতিত্বে';
  if (t.includes('তিলাওয়াত') || t.includes('তেলাওয়াত') || t.includes('ক্বারী')) {
    return 'কুরআন তিলাওয়াত';
  }
  return 'বিশেষ বক্তা';
}

export function normalizeBanglaPhone(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const ascii = toAsciiDigits(raw).replace(/[^0-9+]/g, '');
  const digits = ascii.startsWith('+880')
    ? `0${ascii.slice(4)}`
    : ascii.startsWith('880')
      ? `0${ascii.slice(3)}`
      : ascii;
  if (/^01[3-9]\d{8}$/.test(digits)) {
    return digits;
  }
  return undefined;
}

export function normalizeIsoDate(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const ascii = toAsciiDigits(raw).trim();
  const match = ascii.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2024 || year > 2035 || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function normalizeSafeMapUrl(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const trimmed = raw.trim();
  if (/^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|www\.google\.com\/maps|maps\.google\.com)\//i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

export function normalizeExtractedPosterData(
  raw: ExtractedPosterRaw,
  locationOptions?: LocationMatcherOptions
): NormalizedPosterResult {
  const filledLabels: string[] = [];
  const reviewWarnings: string[] = Array.isArray(raw.confidenceNotes)
    ? raw.confidenceNotes.map((n) => String(n).trim()).filter(Boolean)
    : [];

  const loc = matchLocationHierarchy(raw.district, raw.upazila, raw.union, locationOptions);
  if (loc.district) {
    filledLabels.push('জেলা');
    if (loc.upazila) filledLabels.push('উপজেলা');
    if (loc.union) filledLabels.push('ইউনিয়ন');
  } else if (raw.district || raw.upazila) {
    reviewWarnings.push(
      `পোস্টারে উল্লিখিত এলাকা (${[raw.upazila, raw.district].filter(Boolean).join(', ')}) ড্রপডাউন থেকে যাচাই করে নির্বাচন করুন।`
    );
  }

  const category = normalizeCategory(raw.category || raw.title);
  if (category) filledLabels.push('ক্যাটাগরি');

  const status = normalizeStatus(raw.status);
  if (status && status !== 'normal') filledLabels.push('অবস্থা');

  const title = raw.title?.trim() || undefined;
  if (title) filledLabels.push('শিরোনাম');

  const venue = raw.venue?.trim() || undefined;
  if (venue) filledLabels.push('স্থান');

  const startDate = normalizeIsoDate(raw.startDate);
  if (startDate) {
    filledLabels.push('তারিখ');
  } else {
    reviewWarnings.push('শুরুর তারিখটি স্পষ্টভাবে যাচাই করে নির্বাচন করুন।');
  }

  const durationDays = normalizeDurationDays(raw.durationDays);
  if (durationDays) filledLabels.push('ব্যাপ্তি');

  const startTime = normalizeStartTime(raw.startTime);
  if (startTime) filledLabels.push('সময়');

  const tabarrukStatus: TabarrukStatus | undefined =
    raw.tabarrukStatus === 'yes' ||
    raw.tabarrukStatus === 'no' ||
    raw.tabarrukStatus === 'unspecified'
      ? raw.tabarrukStatus
      : undefined;
  const tabarrukNote = tabarrukStatus === 'yes' ? raw.tabarrukNote?.trim() || undefined : undefined;
  if (tabarrukStatus === 'yes') filledLabels.push('তবারক তথ্য');

  const speakers: Speaker[] = Array.isArray(raw.speakers)
    ? raw.speakers
        .map((sp, idx) => ({
          id: `sp-ai-${Date.now()}-${idx}`,
          name: (sp?.name || '').trim(),
          role: normalizeSpeakerRole(sp?.role),
        }))
        .filter((sp) => sp.name.length > 0)
    : [];
  if (speakers.length > 0) {
    filledLabels.push(`${speakers.length} জন বক্তা`);
  } else {
    reviewWarnings.push('বক্তা বা ওলামায়ে কেরামের নাম না পাওয়া গেলে হাতে লিখে যুক্ত করুন।');
  }

  const organizerPhone = normalizeBanglaPhone(raw.organizerPhone);
  if (organizerPhone) filledLabels.push('মোবাইল নম্বর');

  const mapUrl = normalizeSafeMapUrl(raw.mapUrl);
  if (mapUrl) filledLabels.push('গুগল ম্যাপস লিংক');

  const travelNote = raw.travelNote?.trim() || undefined;
  if (travelNote) filledLabels.push('যাতায়াত নোট');

  const organizerInfo = raw.organizerInfo?.trim() || undefined;
  if (organizerInfo) filledLabels.push('আয়োজক তথ্য');

  if (!loc.district || !loc.upazila) {
    reviewWarnings.unshift('প্রকাশের আগে জেলা ও উপজেলা সঠিকভাবে নির্বাচিত হয়েছে কিনা নিশ্চিত করুন।');
  }

  return {
    district: loc.district || undefined,
    upazila: loc.upazila || undefined,
    union: loc.union || undefined,
    category,
    status,
    title,
    venue,
    startDate,
    durationDays,
    startTime,
    tabarrukStatus,
    tabarrukNote,
    speakers: speakers.length > 0 ? speakers : undefined,
    organizerPhone,
    mapUrl,
    travelNote,
    organizerInfo,
    filledLabels,
    reviewWarnings: Array.from(new Set(reviewWarnings)),
  };
}

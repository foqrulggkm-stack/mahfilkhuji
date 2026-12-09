export interface UpazilaData {
  name: string;
  unions: string[];
}

export interface DistrictData {
  name: string;
  division: string;
  upazilas: UpazilaData[];
}

export interface Speaker {
  id: string;
  name: string;
  role: string;
}

export type TabarrukStatus = 'yes' | 'no' | 'unspecified';

export type MahfilCategory =
  | 'বার্ষিক তাফসিরুল কুরআন মাহফিল'
  | 'ওয়াজ ও দোয়ার মাহফিল'
  | 'ইসলামি সম্মেলন'
  | 'ইসালে সাওয়াব মাহফিল'
  | 'মাসিক/সাপ্তাহিক মাহফিল'
  | 'অন্যান্য';

export type MahfilStatus = 'normal' | 'ongoing' | 'time_changed' | 'postponed';

export type ApprovalStatus = 'approved' | 'pending' | 'hidden';

export type TimeSlotFilter = 'all' | 'morning_noon' | 'afternoon_maghrib' | 'isha_night';

export interface DaySchedule {
  dayNumber: number;
  date: string; // YYYY-MM-DD
  time: string;
  speakers: Speaker[];
}

export interface MahfilEvent {
  id: string;
  title: string;
  district: string;
  upazila: string;
  union?: string;
  venue: string;
  startDate: string; // YYYY-MM-DD
  startTime: string; // e.g. "বাদ আসর (বিকাল ৪:৩০)"
  durationDays: number;
  category?: MahfilCategory;
  status?: MahfilStatus;
  speakers: Speaker[];
  daySchedules?: DaySchedule[];
  tabarrukStatus?: TabarrukStatus;
  tabarrukNote?: string;
  isFeatured?: boolean; // Pin / Featured at top
  posterUrl?: string;
  posterStoragePath?: string;
  organizerInfo?: string;
  organizerPhone?: string;
  mapUrl?: string;
  travelNote?: string;
  approvalStatus?: ApprovalStatus;
  reportCount?: number;
  createdAt: string;
}

export interface MahfilReport {
  id: string;
  mahfilId: string;
  mahfilTitle: string;
  reason: string;
  note?: string;
  reportedAt: string;
  status: 'pending' | 'resolved';
}

export interface CorrectionRequest {
  id: string;
  mahfilId: string;
  mahfilTitle: string;
  field: string;
  suggestedValue: string;
  note?: string;
  requesterName?: string;
  createdAt: string;
  status: 'pending' | 'resolved';
}

export type TimeframeFilter = 'all' | 'today' | 'tomorrow' | 'week';

export type BengaliFontFamily =
  | 'Hind Siliguri'
  | 'Noto Sans Bengali'
  | 'Tiro Bangla'
  | 'Galada';

export type FontScale = 'sm' | 'md' | 'lg';

export interface UniversalTextSettings {
  // Header & Nav
  siteName: string;
  navFindLabel: string;
  navShareLabel: string;
  navGuideLabel: string;
  navAddButton: string;

  // Top Active Mahfil Stats Bar
  statsContributionLabel: string;
  statsActiveLabel: string;
  statsDistrictSuffix: string;
  statsAddButton: string;

  // Hero Section
  heroTagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;

  // Search & Filter Section
  searchSectionTitle: string;
  searchSectionSubtitle: string;
  clearFiltersLabel: string;
  keywordSearchLabel: string;
  keywordPlaceholder: string;
  timeframeLabel: string;
  categoryLabel: string;
  timeSlotLabel: string;
  speakerLabel: string;
  speakerPlaceholder: string;

  // Cards & Badges
  badgeToday: string;
  badgeOngoing: string;
  badgeRecentlyAdded: string;
  badgeFeatured: string;
  cardDetailBtn: string;
  cardTabarrukYes: string;
  cardMapBtn: string;
  cardCalendarBtn: string;
  cardCallBtn: string;
  cardCorrectionBtn: string;
  cardReportBtn: string;

  // Mid/Bottom Community CTA Card
  midCtaTitle: string;
  midCtaSubtitle: string;
  midCtaButton: string;

  // Empty State
  emptyTitle: string;
  emptySubtitle: string;
  emptyResetBtn: string;

  // Guide Section
  guideTitle: string;
  guideSubtitle: string;
  guideStep1Kicker: string;
  guideStep1Title: string;
  guideStep1Desc: string;
  guideStep2Kicker: string;
  guideStep2Title: string;
  guideStep2Desc: string;
  guideStep3Kicker: string;
  guideStep3Title: string;
  guideStep3Desc: string;

  // Modals & Disclaimer
  shareModalTitle: string;
  shareModalSubtitle: string;
  detailModalTitle: string;
  disclaimerText: string;

  // Footer
  footerBrand: string;
  footerAbout: string;
  footerContact: string;
  footerFindLink: string;
  footerShareLink: string;
  footerGuideLink: string;
  copyrightText: string;
}

export interface UniversalImageSettings {
  headerLogoUrl: string;
  heroBannerUrl: string;
  defaultPosterUrl: string;
  promoBannerUrl: string;
  showPromoBanner: boolean;
}

export interface UniversalThemeSettings {
  primaryColor: string;
  secondaryColor: string;
  pageBgColor: string;
  cardBgColor: string;
  headerBgColor: string;
  footerBgColor: string;
  buttonColor: string;
  buttonTextColor: string;
  headingTextColor: string;
  bodyTextColor: string;
  mutedTextColor: string;
  badgeBgColor: string;
  linkColor: string;
  fontFamily: BengaliFontFamily;
  fontScale: FontScale;
}

export interface ModerationSettings {
  postApprovalMode: boolean;
  autoHideReportThreshold: number;
  showStatsBar: boolean;
  showMidCtaCard: boolean;
}

export interface SiteSettings {
  texts: UniversalTextSettings;
  images: UniversalImageSettings;
  theme: UniversalThemeSettings;
  moderation: ModerationSettings;
  updatedAt?: string;
}

export interface SiteContributionStats {
  totalSubmissions: number;
}

export interface MonthlyVisitStats {
  monthKey: string;
  uniqueVisitors: number;
  totalVisits: number;
}

export interface SearchAnalyticsStats {
  districtCounts: Record<string, number>;
  searchQueries: Record<string, number>;
}

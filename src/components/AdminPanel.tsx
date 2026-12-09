import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle,
  CopyCheck,
  Download,
  Edit,
  Eye,
  EyeOff,
  FileEdit,
  Flag,
  Image as ImageIcon,
  Key,
  Loader2,
  Lock,
  LogOut,
  Palette,
  Pin,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { getDistrictNames } from '../data/locations';
import {
  subscribeToAllMonthlyVisits,
  subscribeToMonthlyVisits,
  uploadImageWithFallback,
} from '../services/firebaseMahfilService';
import {
  BengaliFontFamily,
  CorrectionRequest,
  FontScale,
  MahfilEvent,
  MahfilReport,
  MonthlyVisitStats,
  SearchAnalyticsStats,
  SiteSettings,
  UniversalTextSettings,
  UniversalThemeSettings,
} from '../types/mahfil';
import {
  formatBengaliMonthYear,
  formatLocationPath,
  formatShortBengaliDate,
  getCurrentMonthKey,
  getMahfilStatusInfo,
  isPotentialDuplicateEvent,
  toBengaliDigits,
} from '../utils/bengali';
import { compressImageSafely, isSupportedImageFile } from '../utils/imageCompressor';
import {
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_MODERATION_SETTINGS,
  DEFAULT_TEXT_SETTINGS,
  DEFAULT_THEME_SETTINGS,
  DEFAULT_UNIVERSAL_SETTINGS,
  getFontFamilyStack,
  mergeSiteSettings,
} from '../utils/siteSettings';
import { getAdminCredentials, saveAdminCredentials } from '../utils/storage';

interface AdminPanelProps {
  events: MahfilEvent[];
  reports?: MahfilReport[];
  correctionRequests?: CorrectionRequest[];
  settings: SiteSettings;
  searchAnalytics?: SearchAnalyticsStats;
  isAuthenticated: boolean;
  onLoginSuccess: () => void;
  onLogout: () => void;
  onDeleteEvent: (id: string) => void;
  onTogglePin: (event: MahfilEvent) => void;
  onEditEvent: (event: MahfilEvent) => void;
  onResetSampleData: () => void;
  onSelectEvent: (event: MahfilEvent) => void;
  onExitAdmin: () => void;
  onDeleteReport?: (id: string) => void;
  onApproveMahfil?: (id: string) => void;
  onHideMahfil?: (id: string) => void;
  onDeleteCorrection?: (id: string) => void;
  onSaveSettings: (settings: SiteSettings) => Promise<{ ok: boolean; error?: string }>;
  onClearSeasonData?: () => Promise<{ ok: boolean; deleted: number; error?: string }>;
}

type AdminTab = 'mahfils' | 'moderation' | 'analytics' | 'customization';
type MahfilQueueFilter = 'all' | 'pending' | 'hidden' | 'duplicates';
type CustomSubTab = 'texts' | 'images' | 'theme' | 'moderation';

interface TextGroup {
  id: string;
  title: string;
  fields: { key: keyof UniversalTextSettings; label: string; multiline?: boolean }[];
}

const TEXT_GROUPS: TextGroup[] = [
  {
    id: 'header',
    title: '১. হেডার ও নেভিগেশন',
    fields: [
      { key: 'siteName', label: 'ওয়েবসাইটের নাম' },
      { key: 'navFindLabel', label: 'মেনু: মাহফিল খুঁজুন' },
      { key: 'navShareLabel', label: 'মেনু: মাহফিল শেয়ার করুন' },
      { key: 'navGuideLabel', label: 'মেনু: ব্যবহার নির্দেশিকা' },
      { key: 'navAddButton', label: 'হেডার প্রাইমারি বাটন' },
    ],
  },
  {
    id: 'stats',
    title: '২. উপরের সক্রিয় মাহফিল পরিসংখ্যান বার',
    fields: [
      { key: 'statsActiveLabel', label: 'বর্তমানে সক্রিয় মাহফিল লেবেল' },
      { key: 'statsDistrictSuffix', label: 'জেলা সংখ্যা পরের শব্দ' },
      { key: 'statsAddButton', label: 'তথ্য যোগ বাটন টেক্সট' },
    ],
  },
  {
    id: 'hero',
    title: '৪. হিরো সেকশন',
    fields: [
      { key: 'heroTagline', label: 'হিরো ট্যাগলাইন' },
      { key: 'heroTitle', label: 'মূল হিরো শিরোনাম' },
      { key: 'heroSubtitle', label: 'হিরো বিবরণ', multiline: true },
      { key: 'heroPrimaryCta', label: 'প্রথম হিরো বাটন' },
      { key: 'heroSecondaryCta', label: 'দ্বিতীয় হিরো বাটন' },
    ],
  },
  {
    id: 'search',
    title: '৫. অনুসন্ধান ও ফিল্টার সেকশন',
    fields: [
      { key: 'searchSectionTitle', label: 'সার্চ সেকশনের শিরোনাম' },
      { key: 'searchSectionSubtitle', label: 'সার্চ সেকশনের উপ-শিরোনাম' },
      { key: 'clearFiltersLabel', label: 'ফিল্টার মুছুন বাটন' },
      { key: 'keywordSearchLabel', label: 'কীওয়ার্ড সার্চ লেবেল' },
      { key: 'keywordPlaceholder', label: 'কীওয়ার্ড প্লেসহোল্ডার' },
      { key: 'timeframeLabel', label: 'সময়কাল লেবেল' },
    ],
  },
  {
    id: 'cards',
    title: '৬. মাহফিল কার্ড ও ব্যাজ',
    fields: [
      { key: 'badgeToday', label: 'আজকের ব্যাজ' },
      { key: 'badgeOngoing', label: 'চলমান ব্যাজ' },
      { key: 'badgeRecentlyAdded', label: 'মাত্র যুক্ত হয়েছে ব্যাজ' },
      { key: 'badgeFeatured', label: 'পিনকৃত ব্যাজ' },
      { key: 'cardDetailBtn', label: 'বিস্তারিত বাটন' },
      { key: 'cardTabarrukYes', label: 'তবারক আছে টেক্সট' },
      { key: 'cardMapBtn', label: 'ম্যাপে দেখুন বাটন' },
      { key: 'cardCalendarBtn', label: 'ক্যালেন্ডারে সেভ বাটন' },
      { key: 'cardCallBtn', label: 'কল করুন বাটন' },
      { key: 'cardCorrectionBtn', label: 'তথ্য সংশোধনের অনুরোধ টেক্সট' },
      { key: 'cardReportBtn', label: 'রিপোর্ট করুন টেক্সট' },
    ],
  },
  {
    id: 'ctaEmpty',
    title: '৭. কমিউনিটি আহবান ও খালি ফলাফল',
    fields: [
      { key: 'midCtaTitle', label: 'মাঝের CTA কার্ড শিরোনাম' },
      { key: 'midCtaSubtitle', label: 'মাঝের CTA কার্ড বিবরণ', multiline: true },
      { key: 'midCtaButton', label: 'মাঝের CTA বাটন' },
      { key: 'emptyTitle', label: 'মাহফিল না পাওয়া গেলে শিরোনাম' },
      { key: 'emptySubtitle', label: 'মাহফিল না পাওয়া গেলে বিবরণ', multiline: true },
      { key: 'emptyResetBtn', label: 'সব ফিল্টার মুছুন বাটন' },
    ],
  },
  {
    id: 'guide',
    title: '৮. ব্যবহার নির্দেশিকা সেকশন',
    fields: [
      { key: 'guideTitle', label: 'নির্দেশিকা শিরোনাম' },
      { key: 'guideSubtitle', label: 'নির্দেশিকা উপ-শিরোনাম', multiline: true },
      { key: 'guideStep1Kicker', label: 'ধাপ ১ কিকার' },
      { key: 'guideStep1Title', label: 'ধাপ ১ শিরোনাম' },
      { key: 'guideStep1Desc', label: 'ধাপ ১ বিবরণ', multiline: true },
      { key: 'guideStep2Kicker', label: 'ধাপ ২ কিকার' },
      { key: 'guideStep2Title', label: 'ধাপ ২ শিরোনাম' },
      { key: 'guideStep2Desc', label: 'ধাপ ২ বিবরণ', multiline: true },
      { key: 'guideStep3Kicker', label: 'ধাপ ৩ কিকার' },
      { key: 'guideStep3Title', label: 'ধাপ ৩ শিরোনাম' },
      { key: 'guideStep3Desc', label: 'ধাপ ৩ বিবরণ', multiline: true },
    ],
  },
  {
    id: 'modals',
    title: '৯. মডাল ও সতর্কবার্তা',
    fields: [
      { key: 'shareModalTitle', label: 'মাহফিল শেয়ার মডাল শিরোনাম' },
      { key: 'shareModalSubtitle', label: 'মাহফিল শেয়ার মডাল উপ-শিরোনাম' },
      { key: 'detailModalTitle', label: 'বিস্তারিত মডাল শিরোনাম' },
      { key: 'disclaimerText', label: 'সতর্কবার্তা (Disclaimer)', multiline: true },
    ],
  },
  {
    id: 'footer',
    title: '১০. ফুটার ও কপিরাইট',
    fields: [
      { key: 'footerBrand', label: 'ফুটার ব্র্যান্ড নাম' },
      { key: 'footerAbout', label: 'ফুটার বিবরণ' },
      { key: 'footerContact', label: 'ফুটার অতিরিক্ত তথ্য / যোগাযোগ' },
      { key: 'footerFindLink', label: 'ফুটার লিংক: খুঁজুন' },
      { key: 'footerShareLink', label: 'ফুটার লিংক: শেয়ার করুন' },
      { key: 'footerGuideLink', label: 'ফুটার লিংক: নির্দেশিকা' },
      { key: 'copyrightText', label: 'কপিরাইট টেক্সট' },
    ],
  },
];

const COLOR_FIELDS: { key: keyof Omit<UniversalThemeSettings, 'fontFamily' | 'fontScale'>; label: string }[] = [
  { key: 'primaryColor', label: 'মূল (Primary) রং' },
  { key: 'secondaryColor', label: 'গৌণ / স্বর্ণালি (Secondary) রং' },
  { key: 'pageBgColor', label: 'পেজের মূল পটভূমি (Page Background)' },
  { key: 'cardBgColor', label: 'কার্ড পটভূমি (Card Background)' },
  { key: 'headerBgColor', label: 'হেডার পটভূমি (Header)' },
  { key: 'footerBgColor', label: 'ফুটার পটভূমি (Footer)' },
  { key: 'buttonColor', label: 'প্রাইমারি বাটন রং' },
  { key: 'buttonTextColor', label: 'বাটনের টেক্সট রং' },
  { key: 'headingTextColor', label: 'শিরোনামের রং (Heading)' },
  { key: 'bodyTextColor', label: 'মূল লেখার রং (Body Text)' },
  { key: 'mutedTextColor', label: 'হালকা টেক্সট রং (Muted)' },
  { key: 'badgeBgColor', label: 'পিন/ব্যাজ রং (Badge)' },
  { key: 'linkColor', label: 'লিংকের রং' },
];

const BENGALI_FONTS: { value: BengaliFontFamily; label: string }[] = [
  { value: 'Hind Siliguri', label: 'হিন্দ শিলিগুড়ি (Hind Siliguri — আধুনিক ও পরিচ্ছন্ন)' },
  { value: 'Noto Sans Bengali', label: 'নোটো স্যান্স বাংলা (Noto Sans Bengali — স্পষ্ট)' },
  { value: 'Tiro Bangla', label: 'তিরো বাংলা (Tiro Bangla — ঐতিহ্যবাহী শৈলী)' },
  { value: 'Galada', label: 'গলাদা (Galada — শৈল্পিক ক্যালিগ্রাফি)' },
];

function csvEscape(val: unknown): string {
  const str = String(val ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function AdminPanel({
  events,
  reports = [],
  correctionRequests = [],
  settings,
  searchAnalytics = { districtCounts: {}, searchQueries: {} },
  isAuthenticated,
  onLoginSuccess,
  onLogout,
  onDeleteEvent,
  onTogglePin,
  onEditEvent,
  onResetSampleData,
  onSelectEvent,
  onExitAdmin,
  onDeleteReport,
  onApproveMahfil,
  onHideMahfil,
  onDeleteCorrection,
  onSaveSettings,
  onClearSeasonData,
}: AdminPanelProps) {
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('mahfils');
  const [queueFilter, setQueueFilter] = useState<MahfilQueueFilter>('all');
  const [adminSearch, setAdminSearch] = useState('');
  const [adminDistrict, setAdminDistrict] = useState('');

  const [pendingDelete, setPendingDelete] = useState<MahfilEvent | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmSeasonClearOpen, setConfirmSeasonClearOpen] = useState(false);
  const [isClearingSeason, setIsClearingSeason] = useState(false);

  // Customization Draft
  const [customSubTab, setCustomSubTab] = useState<CustomSubTab>('texts');
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(() => mergeSiteSettings(settings));
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [uploadingImageKey, setUploadingImageKey] = useState<string | null>(null);

  // Credentials change states
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [credentialsMsg, setCredentialsMsg] = useState('');

  // Admin-only Monthly Visitor Analytics
  const currentMonthKey = getCurrentMonthKey();
  const [monthlyVisits, setMonthlyVisits] = useState<MonthlyVisitStats>({
    monthKey: currentMonthKey,
    uniqueVisitors: 0,
    totalVisits: 0,
  });
  const [monthlyHistory, setMonthlyHistory] = useState<MonthlyVisitStats[]>([]);

  useEffect(() => {
    setDraftSettings(mergeSiteSettings(settings));
  }, [settings]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const unsubCurrent = subscribeToMonthlyVisits(currentMonthKey, (stats) => {
      setMonthlyVisits(stats);
    });
    const unsubAll = subscribeToAllMonthlyVisits((history) => {
      setMonthlyHistory(history);
    });
    return () => {
      unsubCurrent();
      unsubAll();
    };
  }, [isAuthenticated, currentMonthKey]);

  const districts = getDistrictNames();

  const duplicateEventIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ev of events) {
      if (isPotentialDuplicateEvent(ev, events)) {
        ids.add(ev.id);
      }
    }
    return ids;
  }, [events]);

  const pendingApprovalCount = useMemo(
    () => events.filter((e) => e.approvalStatus === 'pending').length,
    [events]
  );

  const hiddenCount = useMemo(
    () => events.filter((e) => e.approvalStatus === 'hidden').length,
    [events]
  );

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (queueFilter === 'pending' && ev.approvalStatus !== 'pending') return false;
      if (queueFilter === 'hidden' && ev.approvalStatus !== 'hidden') return false;
      if (queueFilter === 'duplicates' && !duplicateEventIds.has(ev.id)) return false;

      if (adminDistrict && ev.district !== adminDistrict) return false;
      const q = adminSearch.trim().toLowerCase();
      if (!q) return true;
      const inTitle = ev.title.toLowerCase().includes(q);
      const inVenue = ev.venue.toLowerCase().includes(q);
      const inLocation = `${ev.district} ${ev.upazila} ${ev.union ?? ''}`
        .toLowerCase()
        .includes(q);
      const inSpeakers = ev.speakers.some((sp) => sp.name.toLowerCase().includes(q));
      return inTitle || inVenue || inLocation || inSpeakers;
    });
  }, [events, queueFilter, duplicateEventIds, adminDistrict, adminSearch]);

  const topDistricts = useMemo(() => {
    return Object.entries(searchAnalytics.districtCounts || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [searchAnalytics.districtCounts]);

  const topQueries = useMemo(() => {
    return Object.entries(searchAnalytics.searchQueries || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [searchAnalytics.searchQueries]);

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    const creds = getAdminCredentials();
    if (usernameInput.trim() === creds.username && passwordInput === creds.password) {
      setLoginError('');
      setUsernameInput('');
      setPasswordInput('');
      onLoginSuccess();
    } else {
      setLoginError('ভুল ইউজারনেম অথবা পাসওয়ার্ড। সঠিক তথ্য দিয়ে চেষ্টা করুন।');
    }
  };

  const handleUpdateCredentials = (e: FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword) {
      setCredentialsMsg('নতুন ইউজারনেম এবং পাসওয়ার্ড উভয়ই পূরণ করুন।');
      return;
    }
    saveAdminCredentials(newUsername.trim(), newPassword);
    setCredentialsMsg('অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সফলভাবে আপডেট করা হয়েছে!');
    setNewUsername('');
    setNewPassword('');
    setTimeout(() => setCredentialsMsg(''), 3500);
  };

  const handleSaveUniversalSettings = async () => {
    setIsSavingSettings(true);
    setSettingsMsg(null);
    const res = await onSaveSettings(draftSettings);
    setIsSavingSettings(false);
    if (res.ok) {
      setSettingsMsg({
        type: 'ok',
        text: 'সকল টেক্সট, ছবি, রং এবং ফন্ট পরিবর্তন লাইভ ফায়ারস্টোরে সংরক্ষিত হয়েছে!',
      });
      setTimeout(() => setSettingsMsg(null), 4000);
    } else {
      setSettingsMsg({
        type: 'err',
        text: res.error || 'সেটিংস সংরক্ষণ করতে সমস্যা হয়েছে।',
      });
    }
  };

  const handleResetAllDefaults = async () => {
    const resetCopy = mergeSiteSettings(DEFAULT_UNIVERSAL_SETTINGS);
    setDraftSettings(resetCopy);
    setIsSavingSettings(true);
    const res = await onSaveSettings(resetCopy);
    setIsSavingSettings(false);
    if (res.ok) {
      setSettingsMsg({
        type: 'ok',
        text: 'সম্পূর্ণ সাইটের টেক্সট, ছবি, রং ও ফন্ট ডিফল্টে ফিরিয়ে আনা হয়েছে।',
      });
      setTimeout(() => setSettingsMsg(null), 4000);
    }
  };

  const handleResetTextGroup = (group: TextGroup) => {
    setDraftSettings((prev) => {
      const nextTexts = { ...prev.texts };
      for (const f of group.fields) {
        nextTexts[f.key] = DEFAULT_TEXT_SETTINGS[f.key];
      }
      return { ...prev, texts: nextTexts };
    });
  };

  const handleSiteImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    imageKey: 'headerLogoUrl' | 'heroBannerUrl' | 'defaultPosterUrl' | 'promoBannerUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isSupportedImageFile(file)) {
      setSettingsMsg({ type: 'err', text: 'শুধুমাত্র JPG, PNG বা WEBP ছবি নির্বাচন করুন।' });
      return;
    }

    setUploadingImageKey(imageKey);
    setSettingsMsg(null);
    try {
      const compressed = await compressImageSafely(file, 1200, 0.8);
      const uploaded = await uploadImageWithFallback(
        compressed.blob || file,
        file.name,
        'siteAssets'
      );
      setDraftSettings((prev) => ({
        ...prev,
        images: {
          ...prev.images,
          [imageKey]: uploaded.url,
        },
      }));
      setSettingsMsg({
        type: 'ok',
        text: 'ছবি সফলভাবে আপলোড হয়েছে। লাইভ করতে নিচে “লাইভ পরিবর্তন সংরক্ষণ করুন” চাপুন।',
      });
    } catch (err) {
      setSettingsMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'ছবি আপলোডে সমস্যা হয়েছে।',
      });
    } finally {
      setUploadingImageKey(null);
    }
  };

  const handleDownloadJsonBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      mahfilsCount: events.length,
      mahfils: events,
      reports,
      correctionRequests,
      siteSettings: settings,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mahfil-khuji-backup-${currentMonthKey}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsvBackup = () => {
    const headers = [
      'ID',
      'শিরোনাম',
      'ক্যাটাগরি',
      'অবস্থা',
      'জেলা',
      'উপজেলা',
      'ইউনিয়ন',
      'স্থান',
      'তারিখ',
      'সময়',
      'দিন',
      'বক্তাগণ',
      'তবারক',
      'আয়োজক নম্বর',
      'অনুমোদন অবস্থা',
      'রিপোর্ট সংখ্যা',
    ];

    const rows = events.map((ev) => [
      ev.id,
      ev.title,
      ev.category || '',
      ev.status || 'normal',
      ev.district,
      ev.upazila,
      ev.union || '',
      ev.venue,
      ev.startDate,
      ev.startTime,
      ev.durationDays,
      (ev.speakers || []).map((s) => `${s.name}${s.role ? ` (${s.role})` : ''}`).join('; '),
      ev.tabarrukStatus || 'unspecified',
      ev.organizerPhone || '',
      ev.approvalStatus || 'approved',
      ev.reportCount || 0,
    ]);

    const csvString =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');

    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mahfil-khuji-season-${currentMonthKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!isAuthenticated) {
    return (
      <section className="mx-auto max-w-md px-4 py-14 sm:py-20">
        <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#114B36]/10 text-[#114B36]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold text-[#1C1917]">অ্যাডমিন প্যানেল লগইন</h1>
            <p className="mt-1.5 text-sm text-[#57534E]">
              সাইটের সকল মাহফিল, মডারেশন ও কাস্টমাইজেশন নিয়ন্ত্রণের জন্য অ্যাডমিন প্রবেশ করুন।
            </p>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="admin-username"
                className="mb-1.5 block text-sm font-medium text-[#292524]"
              >
                অ্যাডমিন ইউজারনেম / আইডি
              </label>
              <input
                id="admin-username"
                type="text"
                autoComplete="username"
                value={usernameInput}
                onChange={(e) => {
                  setUsernameInput(e.target.value);
                  if (loginError) setLoginError('');
                }}
                placeholder="ইউজারনেম লিখুন"
                className="min-h-[44px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-sm font-medium text-[#292524]"
              >
                পাসওয়ার্ড
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (loginError) setLoginError('');
                }}
                placeholder="পাসওয়ার্ড লিখুন"
                className="min-h-[44px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              />
            </div>

            {loginError && (
              <p
                className="rounded-lg border border-[#991B1B]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                role="alert"
              >
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#114B36] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0C3828] hover:shadow-[0_10px_24px_-6px_rgba(17,75,54,0.55)] active:scale-[0.98]"
            >
              প্রবেশ করুন
            </button>
          </form>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium text-[#114B36] transition-all duration-200 hover:bg-[#114B36]/10 active:scale-[0.98]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>মূল পাতায় ফিরে যান</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const activeApprovedCount = events.filter(
    (e) => e.approvalStatus !== 'pending' && e.approvalStatus !== 'hidden'
  ).length;
  const tabarrukCount = events.filter((e) => e.tabarrukStatus === 'yes').length;
  const totalModerationAlerts = reports.length + correctionRequests.length;

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Admin Top Header */}
      <div className="mb-6 flex flex-col gap-4 border-b border-[#E5DFD3] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-[#114B36]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>পূর্ণাঙ্গ অ্যাডমিন কন্ট্রোল ও কাস্টমাইজেশন প্যানেল</span>
          </div>
          <h1 className="text-2xl font-bold text-[#1C1917] sm:text-3xl">
            মাহফিল ও ওয়েবসাইট ব্যবস্থাপনা
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#8A6D3B]/35 bg-[#FEF3C7]/30 px-4 py-2 text-xs font-medium text-[#78350F] shadow-sm transition-all duration-200 hover:bg-[#FEF3C7]/60 active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>নমুনা ডেটা যুক্ত করুন</span>
          </button>

          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#D6D0C4]/80 bg-white px-4 py-2 text-xs font-medium text-[#292524] shadow-sm transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>হোম পেজ</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#292524] px-4.5 py-2 text-xs font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#1C1917] hover:shadow active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>লগআউট</span>
          </button>
        </div>
      </div>

      {/* Dashboard Stats (Monthly Visitor Count strictly visible only here) */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-[#114B36]/30 bg-[#F3EFE6]/70 p-4">
          <p className="text-xs font-semibold text-[#114B36]">
            এই মাসের ভিজিটর ({formatBengaliMonthYear(currentMonthKey)})
          </p>
          <p className="mt-1 text-2xl font-bold text-[#114B36] tabular-nums">
            {toBengaliDigits(monthlyVisits.uniqueVisitors)} জন
          </p>
          <p className="mt-0.5 text-[11px] text-[#57534E] tabular-nums">
            মোট ভিজিট: {toBengaliDigits(monthlyVisits.totalVisits)} বার
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] bg-white p-4">
          <p className="text-xs font-medium text-[#78716C]">প্রকাশিত সক্রিয় মাহফিল</p>
          <p className="mt-1 text-2xl font-bold text-[#1C1917] tabular-nums">
            {toBengaliDigits(activeApprovedCount)}টি
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] bg-white p-4">
          <p className="text-xs font-medium text-[#78716C]">অপেক্ষমাণ / লুকানো</p>
          <p className="mt-1 text-2xl font-bold text-[#B45309] tabular-nums">
            {toBengaliDigits(pendingApprovalCount + hiddenCount)}টি
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] bg-white p-4">
          <p className="text-xs font-medium text-[#78716C]">তবারকসহ মাহফিল</p>
          <p className="mt-1 text-2xl font-bold text-[#114B36] tabular-nums">
            {toBengaliDigits(tabarrukCount)}টি
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] bg-white p-4">
          <p className="text-xs font-medium text-[#78716C]">কভারকৃত জেলা</p>
          <p className="mt-1 text-2xl font-bold text-[#1C1917] tabular-nums">
            {toBengaliDigits(new Set(events.map((e) => e.district)).size)}টি
          </p>
        </div>
      </div>

      {/* Admin Tab Navigation */}
      <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-[#E5DFD3] pb-3.5">
        <button
          type="button"
          onClick={() => setActiveTab('mahfils')}
          className={`min-h-[40px] rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 active:scale-[0.98] ${
            activeTab === 'mahfils'
              ? 'bg-[#114B36] text-white shadow-sm'
              : 'bg-white/80 text-[#57534E] hover:bg-[#F3EFE6] hover:text-[#1C1917]'
          }`}
        >
          মাহফিল ব্যবস্থাপনা ({toBengaliDigits(events.length)})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('moderation')}
          className={`flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 active:scale-[0.98] ${
            activeTab === 'moderation'
              ? 'bg-[#991B1B] text-white shadow-sm'
              : 'bg-white/80 text-[#57534E] hover:bg-[#FEF2F2] hover:text-[#991B1B]'
          }`}
        >
          <Flag className="h-4 w-4" aria-hidden="true" />
          <span>রিপোর্ট ও সংশোধন</span>
          {totalModerationAlerts > 0 && (
            <span
              className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                activeTab === 'moderation'
                  ? 'bg-white text-[#991B1B]'
                  : 'bg-[#991B1B] text-white'
              }`}
            >
              {toBengaliDigits(totalModerationAlerts)}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 active:scale-[0.98] ${
            activeTab === 'analytics'
              ? 'bg-[#114B36] text-white shadow-sm'
              : 'bg-white/80 text-[#57534E] hover:bg-[#F3EFE6] hover:text-[#1C1917]'
          }`}
        >
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
          <span>পরিসংখ্যান ও ব্যাকআপ</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('customization')}
          className={`flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 active:scale-[0.98] ${
            activeTab === 'customization'
              ? 'bg-[#114B36] text-white shadow-sm'
              : 'bg-white/80 text-[#57534E] hover:bg-[#F3EFE6] hover:text-[#1C1917]'
          }`}
        >
          <Palette className="h-4 w-4" aria-hidden="true" />
          <span>সম্পূর্ণ সাইট কাস্টমাইজেশন</span>
        </button>
      </div>

      {/* TAB 1: MAHFIL MANAGEMENT */}
      {activeTab === 'mahfils' && (
        <div className="space-y-4">
          {/* Queue Filter Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all' as const, label: `সবগুলো (${toBengaliDigits(events.length)})` },
              {
                id: 'pending' as const,
                label: `অনুমোদনের অপেক্ষায় (${toBengaliDigits(pendingApprovalCount)})`,
              },
              {
                id: 'hidden' as const,
                label: `রিপোর্টে লুকানো (${toBengaliDigits(hiddenCount)})`,
              },
              {
                id: 'duplicates' as const,
                label: `সম্ভাব্য ডুপ্লিকেট (${toBengaliDigits(duplicateEventIds.size)})`,
              },
            ].map((qOpt) => (
              <button
                key={qOpt.id}
                type="button"
                onClick={() => setQueueFilter(qOpt.id)}
                className={`min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
                  queueFilter === qOpt.id
                    ? 'border-[#114B36] bg-[#114B36] text-white shadow-sm'
                    : 'border-[#D6D0C4]/80 bg-white text-[#44403C] shadow-xs hover:bg-[#F3EFE6]'
                }`}
              >
                {qOpt.label}
              </button>
            ))}
          </div>

          {/* Search & District Filter Bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-[#E5DFD3] bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="শিরোনাম, বক্তা, স্থান বা এলাকা দিয়ে খুঁজুন..."
                className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white pl-10 pr-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              />
            </div>
            <select
              value={adminDistrict}
              onChange={(e) => setAdminDistrict(e.target.value)}
              aria-label="জেলা অনুযায়ী ফিল্টার"
              className="min-h-[42px] rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] sm:w-52"
            >
              <option value="">সকল জেলা ({toBengaliDigits(districts.length)}টি জেলা)</option>
              {districts.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>
          </div>

          {/* Data Table */}
          {filteredEvents.length === 0 ? (
            <div className="rounded-xl border border-[#E5DFD3] bg-white px-6 py-12 text-center">
              <p className="text-base font-semibold text-[#1C1917]">এই তালিকায় কোনো মাহফিল নেই</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#E5DFD3] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] bg-[#F8F5EE] text-xs font-semibold text-[#57534E]">
                      <th className="px-4 py-3.5">মাহফিল ও অবস্থা</th>
                      <th className="px-4 py-3.5">এলাকা</th>
                      <th className="px-4 py-3.5">তারিখ</th>
                      <th className="px-4 py-3.5">তবারক</th>
                      <th className="px-4 py-3.5 text-right">ব্যবস্থাপনা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {filteredEvents.map((ev) => {
                      const isDup = duplicateEventIds.has(ev.id);
                      const statusBadge = getMahfilStatusInfo(ev.status);
                      const needsApprove =
                        ev.approvalStatus === 'pending' || ev.approvalStatus === 'hidden';
                      return (
                        <tr key={ev.id} className="transition-colors hover:bg-[#FBF9F5]">
                          <td className="max-w-xs px-4 py-3.5 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {ev.isFeatured && (
                                <Star
                                  className="h-4 w-4 fill-[#FDE68A] text-[#B45309]"
                                  aria-hidden="true"
                                />
                              )}
                              <p className="font-semibold text-[#1C1917]">{ev.title}</p>
                            </div>
                            <p className="mt-0.5 text-xs text-[#78716C]">{ev.venue}</p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {ev.approvalStatus === 'pending' && (
                                <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                                  অনুমোদনের অপেক্ষায়
                                </span>
                              )}
                              {ev.approvalStatus === 'hidden' && (
                                <span className="rounded bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                                  রিপোর্টে লুকানো
                                </span>
                              )}
                              {statusBadge && (
                                <span
                                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${statusBadge.toneClass}`}
                                >
                                  {statusBadge.label}
                                </span>
                              )}
                              {(ev.reportCount || 0) > 0 && (
                                <span className="rounded bg-[#991B1B]/10 px-2 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                                  রিপোর্ট: {toBengaliDigits(ev.reportCount || 0)}
                                </span>
                              )}
                              {isDup && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#B45309]/15 px-2 py-0.5 text-[11px] font-semibold text-[#78350F]">
                                  <CopyCheck className="h-3 w-3" />
                                  সম্ভাব্য ডুপ্লিকেট
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs text-[#44403C]">
                            {formatLocationPath(ev)}
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs text-[#44403C] tabular-nums">
                            {formatShortBengaliDate(ev.startDate)}
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs">
                            {ev.tabarrukStatus === 'yes' ? (
                              <span className="font-semibold text-[#114B36]">হ্যাঁ</span>
                            ) : ev.tabarrukStatus === 'no' ? (
                              <span className="text-[#78716C]">না</span>
                            ) : (
                              <span className="text-[#A8A29E]">নির্দিষ্ট নয়</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right align-top">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {needsApprove && onApproveMahfil ? (
                                <button
                                  type="button"
                                  onClick={() => onApproveMahfil(ev.id)}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[#114B36] px-3 py-1 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#0C3828] active:scale-[0.96] whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>অনুমোদন / প্রকাশ</span>
                                </button>
                              ) : (
                                onHideMahfil && (
                                  <button
                                    type="button"
                                    onClick={() => onHideMahfil(ev.id)}
                                    title="পাবলিক তালিকা থেকে লুকান"
                                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#D6D0C4]/80 bg-white px-3 py-1 text-xs font-medium text-[#57534E] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.96] whitespace-nowrap shrink-0"
                                  >
                                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>লুকান</span>
                                  </button>
                                )
                              )}

                              <button
                                type="button"
                                onClick={() => onTogglePin(ev)}
                                title={ev.isFeatured ? 'পিন সরান' : 'উপরে পিন করুন'}
                                className={`inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 active:scale-[0.96] whitespace-nowrap shrink-0 ${
                                  ev.isFeatured
                                    ? 'border-[#114B36] bg-[#114B36] text-white shadow-sm'
                                    : 'border-[#D6D0C4]/80 bg-white text-[#292524] shadow-xs hover:bg-[#F3EFE6]'
                                }`}
                              >
                                <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{ev.isFeatured ? 'আনপিন' : 'পিন'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onEditEvent(ev)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#D6D0C4]/80 bg-white px-3 py-1 text-xs font-medium text-[#292524] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.96] whitespace-nowrap shrink-0"
                              >
                                <Edit className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>সম্পাদনা</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onSelectEvent(ev)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#D6D0C4]/80 bg-white px-3 py-1 text-xs font-medium text-[#292524] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.96] whitespace-nowrap shrink-0"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>দেখুন</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setPendingDelete(ev)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#991B1B]/25 bg-[#FEF2F2]/60 px-3 py-1 text-xs font-medium text-[#991B1B] shadow-xs transition-all duration-200 hover:bg-[#FEE2E2] active:scale-[0.96] whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>মুছুন</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REPORTS & CORRECTION REQUESTS */}
      {activeTab === 'moderation' && (
        <div className="space-y-8">
          {/* Correction Requests Queue */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD8C8] bg-white p-4">
              <div className="flex items-center gap-2.5">
                <FileEdit className="h-5 w-5 text-[#114B36]" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-[#1C1917]">
                    তথ্য সংশোধনের অনুরোধ ({toBengaliDigits(correctionRequests.length)}টি)
                  </h2>
                  <p className="text-xs text-[#78716C]">
                    ব্যবহারকারীদের পাঠানো সময়, তারিখ বা বক্তার তথ্য সংশোধন যাচাই করে সম্পাদনা করুন।
                  </p>
                </div>
              </div>
            </div>

            {correctionRequests.length === 0 ? (
              <div className="rounded-xl border border-[#E5DFD3] bg-white px-6 py-10 text-center text-sm text-[#78716C]">
                বর্তমানে কোনো অনিষ্পন্ন তথ্য সংশোধনের অনুরোধ নেই।
              </div>
            ) : (
              <div className="space-y-3">
                {correctionRequests.map((req) => {
                  const targetEvent = events.find((e) => e.id === req.mahfilId);
                  return (
                    <div
                      key={req.id}
                      className="flex flex-col gap-4 rounded-xl border border-[#DFD8C8] bg-white p-5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[#114B36]/10 px-2.5 py-1 text-xs font-semibold text-[#114B36]">
                            {req.field}
                          </span>
                          <span className="text-xs text-[#78716C] tabular-nums">
                            {formatShortBengaliDate(req.createdAt)}
                          </span>
                          {req.requesterName && (
                            <span className="text-xs text-[#57534E]">
                              প্রেরক: {req.requesterName}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-[#1C1917]">{req.mahfilTitle}</h3>
                        <div className="rounded-lg border border-[#EFEAE0] bg-[#FAF8F4] p-3 text-xs text-[#292524]">
                          <p>
                            <strong>প্রস্তাবিত সঠিক তথ্য: </strong>
                            {req.suggestedValue}
                          </p>
                          {req.note && (
                            <p className="mt-1 text-[#57534E]">
                              <strong>মন্তব্য: </strong>
                              {req.note}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                        {targetEvent && (
                          <button
                            type="button"
                            onClick={() => onEditEvent(targetEvent)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#114B36] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#0C3828] active:scale-[0.98] whitespace-nowrap shrink-0"
                          >
                            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>মাহফিল সম্পাদনা করুন</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteCorrection && onDeleteCorrection(req.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#D6D0C4]/80 bg-white px-4 py-1.5 text-xs font-medium text-[#57534E] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98] whitespace-nowrap shrink-0"
                        >
                          <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>সমাধান হয়েছে / মুছুন</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Reports Queue */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD8C8] bg-white p-4">
              <div>
                <h2 className="text-base font-bold text-[#1C1917]">
                  ব্যবহারকারীদের পাঠানো রিপোর্ট ও অভিযোগ ({toBengaliDigits(reports.length)}টি)
                </h2>
                <p className="mt-0.5 text-xs text-[#78716C]">
                  অটো-হাইড সীমা অতিক্রম করলে পোস্ট স্বয়ংক্রিয়ভাবে লুকানো তালিকায় চলে যায়।
                </p>
              </div>
            </div>

            {reports.length === 0 ? (
              <div className="rounded-xl border border-[#E5DFD3] bg-white px-6 py-12 text-center">
                <CheckCircle className="mx-auto mb-3 h-8 w-8 text-[#114B36]" aria-hidden="true" />
                <p className="text-base font-bold text-[#1C1917]">বর্তমানে কোনো অনিষ্পন্ন রিপোর্ট নেই</p>
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((report) => {
                  const targetEvent = events.find((e) => e.id === report.mahfilId);
                  return (
                    <div
                      key={report.id}
                      className="flex flex-col gap-4 rounded-xl border border-[#DFD8C8] bg-white p-5 shadow-sm sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#991B1B]/10 px-2.5 py-1 text-xs font-semibold text-[#991B1B]">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{report.reason}</span>
                          </span>
                          <span className="text-xs text-[#78716C] tabular-nums">
                            রিপোর্টের সময়: {formatShortBengaliDate(report.reportedAt)}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#1C1917]">
                          {report.mahfilTitle || 'অজ্ঞাত মাহফিল'}
                        </h3>
                        {report.note && (
                          <div className="rounded-lg border border-[#F0ECE2] bg-[#FAF8F4] p-3 text-xs leading-relaxed text-[#44403C]">
                            <span className="font-semibold text-[#1C1917]">অভিযোগের বিবরণ: </span>
                            <span>{report.note}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                        {targetEvent && (
                          <button
                            type="button"
                            onClick={() => onSelectEvent(targetEvent)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#D6D0C4]/80 bg-white px-4 py-1.5 text-xs font-semibold text-[#292524] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98] whitespace-nowrap shrink-0"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>মাহফিল দেখুন</span>
                          </button>
                        )}
                        {targetEvent && onHideMahfil && targetEvent.approvalStatus !== 'hidden' && (
                          <button
                            type="button"
                            onClick={() => onHideMahfil(targetEvent.id)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#B45309]/35 bg-[#FEF3C7]/45 px-4 py-1.5 text-xs font-semibold text-[#78350F] shadow-xs transition-all duration-200 hover:bg-[#FEF3C7] active:scale-[0.98] whitespace-nowrap shrink-0"
                          >
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>পোস্ট লুকান</span>
                          </button>
                        )}
                        {targetEvent && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEvent(report.mahfilId);
                              if (onDeleteReport) onDeleteReport(report.id);
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#991B1B] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#7F1D1D] active:scale-[0.98] whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>পোস্ট মুছুন</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteReport && onDeleteReport(report.id)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#D6D0C4]/80 bg-white px-4 py-1.5 text-xs font-medium text-[#57534E] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98] whitespace-nowrap shrink-0"
                        >
                          <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>রিপোর্ট খারিজ করুন</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ANALYTICS & SEASON BACKUP */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Monthly Visitor Tracking & Breakdown Table */}
          <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#1C1917]">
                  মাসভিত্তিক ওয়েবসাইট ভিজিটর পরিসংখ্যান (Monthly Visitor Tracking)
                </h2>
                <p className="mt-0.5 text-xs text-[#78716C]">
                  প্রতি মাসের মোট ভিজিট ও ইউনিক ভিজিটর সংখ্যা স্বয়ংক্রিয়ভাবে হিসাব করা হয় (শুধুমাত্র অ্যাডমিনের জন্য)।
                </p>
              </div>
              <div className="rounded-xl border border-[#114B36]/25 bg-[#F3EFE6]/70 px-4 py-2 text-right">
                <p className="text-[11px] font-semibold text-[#57534E]">
                  সব মিলিয়ে সর্বমোট ভিজিট ({toBengaliDigits(monthlyHistory.length || 1)} মাস)
                </p>
                <p className="text-base font-bold text-[#114B36] tabular-nums">
                  {toBengaliDigits(
                    monthlyHistory.reduce((acc, m) => acc + m.totalVisits, 0) ||
                      monthlyVisits.totalVisits
                  )}{' '}
                  বার ·{' '}
                  {toBengaliDigits(
                    monthlyHistory.reduce((acc, m) => acc + m.uniqueVisitors, 0) ||
                      monthlyVisits.uniqueVisitors
                  )}{' '}
                  জন ইউনিক
                </p>
              </div>
            </div>

            {monthlyHistory.length === 0 ? (
              <div className="rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] p-4 text-xs text-[#57534E]">
                চলতি মাস ({formatBengaliMonthYear(currentMonthKey)}):{' '}
                <strong>{toBengaliDigits(monthlyVisits.uniqueVisitors)} জন ইউনিক ভিজিটর</strong> (মোট{' '}
                {toBengaliDigits(monthlyVisits.totalVisits)} বার ভিজিট)
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#EFEAE0]">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] bg-[#F8F5EE] text-xs font-semibold text-[#57534E]">
                      <th className="px-4 py-3">মাস ও বছর</th>
                      <th className="px-4 py-3">ইউনিক ভিজিটর</th>
                      <th className="px-4 py-3">মোট ভিজিট সংখ্যা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {monthlyHistory.map((m) => (
                      <tr
                        key={m.monthKey}
                        className={m.monthKey === currentMonthKey ? 'bg-[#114B36]/5 font-semibold' : ''}
                      >
                        <td className="px-4 py-3 text-xs text-[#1C1917]">
                          {formatBengaliMonthYear(m.monthKey) || m.monthKey}
                          {m.monthKey === currentMonthKey && (
                            <span className="ml-2 rounded bg-[#114B36] px-2 py-0.5 text-[10px] font-bold text-white">
                              চলতি মাস
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#114B36] tabular-nums">
                          {toBengaliDigits(m.uniqueVisitors)} জন
                        </td>
                        <td className="px-4 py-3 text-xs text-[#44403C] tabular-nums">
                          {toBengaliDigits(m.totalVisits)} বার
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Popular Districts */}
            <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6">
              <h2 className="mb-1 text-lg font-bold text-[#1C1917]">জনপ্রিয় জেলা অনুসন্ধান</h2>
              <p className="mb-4 text-xs text-[#78716C]">
                ভিজিটররা যেসব জেলায় সবচেয়ে বেশি মাহফিল খুঁজেছেন তার লাইভ পরিসংখ্যান।
              </p>

              {topDistricts.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#78716C]">
                  এখনো পর্যাপ্ত অনুসন্ধান ডেটা জমা হয়নি।
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topDistricts.map(([dist, count]) => {
                    const max = topDistricts[0][1] || 1;
                    const pct = Math.max(8, Math.round((count / max) * 100));
                    return (
                      <div key={dist} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-medium">
                          <span className="text-[#1C1917]">{dist}</span>
                          <span className="text-[#114B36] tabular-nums">
                            {toBengaliDigits(count)} বার
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
                          <div
                            className="h-full rounded-full bg-[#114B36]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Search Queries */}
            <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6">
              <h2 className="mb-1 text-lg font-bold text-[#1C1917]">জনপ্রিয় সার্চ কীওয়ার্ড</h2>
              <p className="mb-4 text-xs text-[#78716C]">
                ভিজিটররা বক্তা, মসজিদ বা এলাকার নাম লিখে যে শব্দগুলো বেশি খুঁজেছেন।
              </p>

              {topQueries.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#78716C]">
                  এখনো কোনো সার্চ কীওয়ার্ড রেকর্ড হয়নি।
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {topQueries.map(([q, count]) => (
                    <span
                      key={q}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD8C8] bg-[#FAF8F4] px-3 py-1.5 text-xs font-medium text-[#292524]"
                    >
                      <span>{q}</span>
                      <span className="rounded bg-[#114B36]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#114B36] tabular-nums">
                        {toBengaliDigits(count)}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Season Backup & Export */}
          <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6">
            <h2 className="text-lg font-bold text-[#1C1917]">
              সিজন ডেটা ব্যাকআপ ও এক্সপোর্ট (JSON / CSV)
            </h2>
            <p className="mt-1 text-sm text-[#57534E]">
              শীতকালীন ওয়াজ মৌসুম শেষে সকল মাহফিলের তথ্য সংরক্ষণ করতে এক ক্লিকেই ব্যাকআপ ডাউনলোড করুন।
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#114B36] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0C3828] hover:shadow-[0_10px_22px_-6px_rgba(17,75,54,0.55)] active:scale-[0.98]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsvBackup}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#114B36]/40 bg-[#114B36]/5 px-5 py-2 text-sm font-semibold text-[#114B36] shadow-xs transition-all duration-200 hover:bg-[#114B36]/10 active:scale-[0.98]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Excel / CSV ফাইল ডাউনলোড</span>
              </button>

              {onClearSeasonData && (
                <button
                  type="button"
                  onClick={() => setConfirmSeasonClearOpen(true)}
                  className="ml-auto inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#991B1B]/30 bg-[#FEF2F2] px-5 py-2 text-sm font-semibold text-[#991B1B] shadow-xs transition-all duration-200 hover:bg-[#FEE2E2] active:scale-[0.98]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>নতুন সিজনের জন্য তালিকা পরিষ্কার করুন</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: UNIVERSAL SITE CUSTOMIZATION */}
      {activeTab === 'customization' && (
        <div className="space-y-6">
          {/* Sub-navigation + Save Toolbar */}
          <div className="flex flex-col gap-4 rounded-2xl border border-[#DFD8C8] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'texts' as const, label: 'সকল টেক্সট', icon: Type },
                { id: 'images' as const, label: 'ছবি ও ব্যানার', icon: ImageIcon },
                { id: 'theme' as const, label: 'রং ও বাংলা ফন্ট', icon: Palette },
                { id: 'moderation' as const, label: 'মডারেশন ও পাসওয়ার্ড', icon: ShieldAlert },
              ].map((sub) => {
                const Icon = sub.icon;
                const active = customSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCustomSubTab(sub.id)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
                      active
                        ? 'border-[#114B36] bg-[#114B36] text-white shadow-sm'
                        : 'border-[#D6D0C4]/80 bg-[#FBF9F5] text-[#44403C] hover:bg-[#EFEAE0]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{sub.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetAllDefaults}
                disabled={isSavingSettings}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#B45309]/35 bg-[#FEF3C7]/30 px-4 py-2 text-xs font-semibold text-[#78350F] shadow-xs transition-all duration-200 hover:bg-[#FEF3C7]/60 active:scale-[0.98] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>সবকিছু ডিফল্টে ফিরিয়ে আনুন</span>
              </button>

              <button
                type="button"
                onClick={handleSaveUniversalSettings}
                disabled={isSavingSettings}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#114B36] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0C3828] hover:shadow-[0_10px_22px_-6px_rgba(17,75,54,0.55)] active:scale-[0.98] disabled:opacity-50"
              >
                {isSavingSettings ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>লাইভ পরিবর্তন সংরক্ষণ করুন</span>
              </button>
            </div>
          </div>

          {settingsMsg && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                settingsMsg.type === 'ok'
                  ? 'border-[#114B36]/30 bg-[#114B36]/10 text-[#114B36]'
                  : 'border-[#991B1B]/30 bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {settingsMsg.text}
            </div>
          )}

          {/* SUB-TAB A: ALL TEXTS */}
          {customSubTab === 'texts' && (
            <div className="space-y-5">
              {TEXT_GROUPS.map((group) => (
                <div
                  key={group.id}
                  className="rounded-2xl border border-[#DFD8C8] bg-white p-5 sm:p-6"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
                    <h3 className="text-base font-bold text-[#1C1917]">{group.title}</h3>
                    <button
                      type="button"
                      onClick={() => handleResetTextGroup(group)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#D6D0C4]/80 bg-[#FBF9F5] px-3.5 py-1 text-xs font-medium text-[#57534E] transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98]"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>এই অংশ ডিফল্ট করুন</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {group.fields.map((field) => (
                      <div key={field.key} className={field.multiline ? 'sm:col-span-2' : ''}>
                        <label
                          htmlFor={`txt-${field.key}`}
                          className="mb-1 block text-xs font-semibold text-[#44403C]"
                        >
                          {field.label}
                        </label>
                        {field.multiline ? (
                          <textarea
                            id={`txt-${field.key}`}
                            rows={2}
                            value={draftSettings.texts[field.key]}
                            onChange={(e) =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                texts: { ...prev.texts, [field.key]: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                          />
                        ) : (
                          <input
                            id={`txt-${field.key}`}
                            type="text"
                            value={draftSettings.texts[field.key]}
                            onChange={(e) =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                texts: { ...prev.texts, [field.key]: e.target.value },
                              }))
                            }
                            className="min-h-[40px] w-full rounded-lg border border-[#D6D0C4] px-3 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SUB-TAB B: IMAGES & BANNERS */}
          {customSubTab === 'images' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {(
                  [
                    {
                      key: 'headerLogoUrl' as const,
                      title: 'হেডার লোগো (ঐচ্ছিক)',
                      desc: 'ব্র্যান্ড নামের পাশে ছোট লোগো আইকন প্রদর্শন করতে ছবি দিন।',
                    },
                    {
                      key: 'heroBannerUrl' as const,
                      title: 'হিরো ব্যানার ছবি',
                      desc: 'মূল পেজের ডান পাশে প্রদর্শিত মসজিদ/মাহফিলের ছবি।',
                    },
                    {
                      key: 'defaultPosterUrl' as const,
                      title: 'ডিফল্ট ফলব্যাক পোস্টার',
                      desc: 'কোনো মাহফিলে পোস্টার আপলোড না থাকলে এই ছবিটি দেখাবে (খালি রাখলে জ্যামিতিক নকশা দেখাবে)।',
                    },
                    {
                      key: 'promoBannerUrl' as const,
                      title: 'বিশেষ ঘোষণা / প্রচারমূলক ব্যানার',
                      desc: 'সাইটের ভেতরে বিশেষ ঘোষণা বা দাওয়াতি ব্যানার দেখাতে ব্যবহার করুন।',
                    },
                  ] as const
                ).map((item) => {
                  const currentUrl = draftSettings.images[item.key];
                  const isUploading = uploadingImageKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className="rounded-2xl border border-[#DFD8C8] bg-white p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#1C1917]">{item.title}</h3>
                          <p className="mt-0.5 text-xs text-[#78716C]">{item.desc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              images: {
                                ...prev.images,
                                [item.key]: DEFAULT_IMAGE_SETTINGS[item.key],
                              },
                            }))
                          }
                          className="rounded-full border border-[#D6D0C4]/80 bg-[#FBF9F5] px-3 py-1 text-[11px] font-medium text-[#57534E] transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98] whitespace-nowrap shrink-0"
                        >
                          ডিফল্ট
                        </button>
                      </div>

                      {currentUrl ? (
                        <div className="overflow-hidden rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] p-2">
                          <img
                            src={currentUrl}
                            alt={item.title}
                            className="h-36 w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-[#D6D0C4] bg-[#FAF8F4] text-xs text-[#78716C]">
                          কোনো ছবি সেট করা নেই
                        </div>
                      )}

                      <input
                        type="url"
                        value={currentUrl}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            images: { ...prev.images, [item.key]: e.target.value },
                          }))
                        }
                        placeholder="ছবির URL পেস্ট করুন অথবা নিচ থেকে আপলোড করুন..."
                        className="min-h-[38px] w-full rounded-lg border border-[#D6D0C4] px-3 text-xs text-[#1C1917]"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#114B36]/10 px-4 py-1.5 text-xs font-semibold text-[#114B36] transition-all duration-200 hover:bg-[#114B36]/15 active:scale-[0.98]">
                          {isUploading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          <span>{isUploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/jpg,image/png,image/webp"
                            onChange={(e) => handleSiteImageUpload(e, item.key)}
                            className="hidden"
                          />
                        </label>

                        {currentUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                images: { ...prev.images, [item.key]: '' },
                              }))
                            }
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#991B1B]/25 bg-[#FEF2F2]/60 px-4 py-1.5 text-xs font-medium text-[#991B1B] transition-all duration-200 hover:bg-[#FEE2E2] active:scale-[0.98]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>সরান</span>
                          </button>
                        )}
                      </div>

                      {item.key === 'promoBannerUrl' && (
                        <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-semibold text-[#1C1917]">
                          <input
                            type="checkbox"
                            checked={draftSettings.images.showPromoBanner}
                            onChange={(e) =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                images: {
                                  ...prev.images,
                                  showPromoBanner: e.target.checked,
                                },
                              }))
                            }
                            className="h-4 w-4 rounded text-[#114B36]"
                          />
                          <span>প্রচারমূলক ব্যানার সাইটে প্রদর্শন করুন</span>
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SUB-TAB C: COLORS & BENGALI TYPOGRAPHY */}
          {customSubTab === 'theme' && (
            <div className="space-y-6">
              {/* Bengali Font & Scale */}
              <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6">
                <div className="mb-4 flex items-center justify-between border-b border-[#EFEAE0] pb-3">
                  <h3 className="text-base font-bold text-[#1C1917]">বাংলা ফন্ট ও লেখার আকার</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        theme: { ...DEFAULT_THEME_SETTINGS },
                      }))
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#D6D0C4]/80 bg-[#FBF9F5] px-3.5 py-1 text-xs font-medium text-[#57534E] transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>রং ও ফন্ট ডিফল্ট করুন</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="theme-font-family"
                      className="mb-1.5 block text-xs font-semibold text-[#44403C]"
                    >
                      বাংলা ফন্ট নির্বাচন করুন
                    </label>
                    <select
                      id="theme-font-family"
                      value={draftSettings.theme.fontFamily}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          theme: {
                            ...prev.theme,
                            fontFamily: e.target.value as BengaliFontFamily,
                          },
                        }))
                      }
                      className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3 text-sm text-[#1C1917]"
                    >
                      {BENGALI_FONTS.map((font) => (
                        <option key={font.value} value={font.value}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="theme-font-scale"
                      className="mb-1.5 block text-xs font-semibold text-[#44403C]"
                    >
                      লেখার আকার (Font Size Scale)
                    </label>
                    <select
                      id="theme-font-scale"
                      value={draftSettings.theme.fontScale}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          theme: {
                            ...prev.theme,
                            fontScale: e.target.value as FontScale,
                          },
                        }))
                      }
                      className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3 text-sm text-[#1C1917]"
                    >
                      <option value="sm">ছোট ও কম্প্যাক্ট (Small)</option>
                      <option value="md">স্বাভাবিক ও আরামদায়ক (Medium — প্রস্তাবিত)</option>
                      <option value="lg">বড় ও স্পষ্ট (Large)</option>
                    </select>
                  </div>
                </div>

                <div
                  style={{ fontFamily: getFontFamilyStack(draftSettings.theme.fontFamily) }}
                  className="mt-4 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] p-4"
                >
                  <p className="text-xs font-semibold text-[#78716C]">লাইভ ফন্ট প্রিভিউ:</p>
                  <p className="mt-1 text-lg font-bold text-[#1C1917]">
                    আসসালামু আলাইকুম! আপনার এলাকার আসন্ন ওয়াজ ও দোয়ার মাহফিল খুঁজুন।
                  </p>
                </div>
              </div>

              {/* Color Palette Picker */}
              <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6">
                <h3 className="mb-4 text-base font-bold text-[#1C1917]">
                  ওয়েবসাইটের পূর্ণাঙ্গ রং নিয়ন্ত্রণ (Color Palette)
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {COLOR_FIELDS.map((cf) => (
                    <div
                      key={cf.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] p-3"
                    >
                      <label htmlFor={`clr-${cf.key}`} className="text-xs font-semibold text-[#292524]">
                        {cf.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id={`clr-${cf.key}`}
                          type="color"
                          value={draftSettings.theme[cf.key]}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              theme: { ...prev.theme, [cf.key]: e.target.value },
                            }))
                          }
                          className="h-8 w-9 cursor-pointer rounded border border-[#D6D0C4] bg-white p-0.5"
                        />
                        <input
                          type="text"
                          value={draftSettings.theme[cf.key]}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              theme: { ...prev.theme, [cf.key]: e.target.value },
                            }))
                          }
                          className="w-20 rounded border border-[#D6D0C4] bg-white px-2 py-1 text-xs font-mono uppercase text-[#1C1917]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB D: MODERATION & ADMIN CREDENTIALS */}
          {customSubTab === 'moderation' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-3">
                  <h3 className="text-base font-bold text-[#1C1917]">
                    পোস্ট অনুমোদন, অটো-হাইড ও সেকশন নিয়ন্ত্রণ
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        moderation: { ...DEFAULT_MODERATION_SETTINGS },
                      }))
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#D6D0C4]/80 bg-[#FBF9F5] px-3.5 py-1 text-xs font-medium text-[#57534E] transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>ডিফল্ট করুন</span>
                  </button>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] p-4">
                  <input
                    type="checkbox"
                    checked={draftSettings.moderation.postApprovalMode}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        moderation: {
                          ...prev.moderation,
                          postApprovalMode: e.target.checked,
                        },
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded text-[#114B36]"
                  />
                  <div>
                    <p className="text-sm font-bold text-[#1C1917]">
                      পোস্ট অনুমোদন মোড (Post Approval Mode) চালু করুন
                    </p>
                    <p className="mt-0.5 text-xs text-[#57534E]">
                      চালু থাকলে ব্যবহারকারীরা নতুন মাহফিল যোগ করলে তা সরাসরি প্রকাশ না হয়ে অ্যাডমিনের অনুমোদনের অপেক্ষায় থাকবে।
                    </p>
                  </div>
                </label>

                <div className="rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] p-4">
                  <label
                    htmlFor="mod-threshold"
                    className="block text-sm font-bold text-[#1C1917]"
                  >
                    অটো-হাইড রিপোর্ট সীমা (Auto-Hide Threshold)
                  </label>
                  <p className="mt-0.5 mb-2 text-xs text-[#57534E]">
                    কোনো মাহফিলে নির্দিষ্ট সংখ্যক রিপোর্ট জমা হলে সেটি স্বয়ংক্রিয়ভাবে পাবলিক তালিকা থেকে লুকানো হবে।
                  </p>
                  <input
                    id="mod-threshold"
                    type="number"
                    min={1}
                    max={20}
                    value={draftSettings.moderation.autoHideReportThreshold}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        moderation: {
                          ...prev.moderation,
                          autoHideReportThreshold: Math.max(1, Number(e.target.value) || 3),
                        },
                      }))
                    }
                    className="min-h-[40px] w-28 rounded-lg border border-[#D6D0C4] bg-white px-3 text-sm font-bold text-[#1C1917]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { key: 'showStatsBar' as const, label: 'উপরের সক্রিয় মাহফিল পরিসংখ্যান বার দেখান' },
                    { key: 'showMidCtaCard' as const, label: '“এলাকায় মাহফিল জানা আছে?” কার্ড দেখান' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5DFD3] bg-white p-3.5 text-xs font-semibold text-[#1C1917]"
                    >
                      <input
                        type="checkbox"
                        checked={draftSettings.moderation[item.key]}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            moderation: {
                              ...prev.moderation,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 rounded text-[#114B36]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Admin Credentials Update */}
              <div className="rounded-2xl border border-[#DFD8C8] bg-white p-6">
                <h3 className="mb-4 text-base font-bold text-[#1C1917]">
                  অ্যাডমিন পাসওয়ার্ড ও ইউজারনেম পরিবর্তন
                </h3>
                <form onSubmit={handleUpdateCredentials} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="new-admin-user"
                        className="mb-1.5 block text-xs font-semibold text-[#292524]"
                      >
                        নতুন ইউজারনেম
                      </label>
                      <input
                        id="new-admin-user"
                        type="text"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="নতুন ইউজারনেম লিখুন"
                        className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] px-3.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="new-admin-pass"
                        className="mb-1.5 block text-xs font-semibold text-[#292524]"
                      >
                        নতুন পাসওয়ার্ড
                      </label>
                      <input
                        id="new-admin-pass"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="নতুন পাসওয়ার্ড লিখুন"
                        className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] px-3.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#114B36] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0C3828] hover:shadow-[0_10px_22px_-6px_rgba(17,75,54,0.55)] active:scale-[0.98]"
                    >
                      <Key className="h-4 w-4" aria-hidden="true" />
                      <span>পাসওয়ার্ড আপডেট করুন</span>
                    </button>
                  </div>
                  {credentialsMsg && (
                    <p className="text-xs font-medium text-[#114B36]" role="status">
                      {credentialsMsg}
                    </p>
                  )}
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#DFD8C8] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-[#1C1917]">
              আপনি কি নিশ্চিতভাবে এই মাহফিলের তথ্যটি মুছে ফেলতে চান?
            </h2>
            <p className="mt-2 text-sm text-[#57534E]">
              <strong className="text-[#1C1917]">{pendingDelete.title}</strong> স্থায়ীভাবে মুছে ফেলা হবে।
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[42px] rounded-full border border-[#D6D0C4]/80 bg-white px-5 py-2 text-sm font-medium text-[#44403C] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98]"
              >
                বাতিল করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteEvent(pendingDelete.id);
                  setPendingDelete(null);
                }}
                className="min-h-[42px] rounded-full bg-[#991B1B] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(153,27,27,0.45)] transition-all duration-200 hover:bg-[#7F1D1D] active:scale-[0.98]"
              >
                হ্যাঁ, মুছে ফেলুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Sample Data Modal */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#DFD8C8] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-[#1C1917]">নমুনা মাহফিল ডেটা যুক্ত করবেন?</h2>
            <p className="mt-2 text-sm text-[#57534E]">
              ফায়ারস্টোরে কিছু নতুন নমুনা মাহফিল যুক্ত করা হবে।
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[42px] rounded-full border border-[#D6D0C4]/80 bg-white px-5 py-2 text-sm font-medium text-[#44403C] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98]"
              >
                বাতিল করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetSampleData();
                  setConfirmResetOpen(false);
                }}
                className="min-h-[42px] rounded-full bg-[#114B36] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0C3828] active:scale-[0.98]"
              >
                হ্যাঁ, যুক্ত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Season Data Confirmation Modal */}
      {confirmSeasonClearOpen && onClearSeasonData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !isClearingSeason && setConfirmSeasonClearOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#DFD8C8] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-[#991B1B]">
              নতুন সিজনের জন্য সকল মাহফিল মুছে ফেলবেন?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
              মুছে ফেলার আগে অনুগ্রহ করে উপরে থাকা JSON অথবা CSV ব্যাকআপ ডাউনলোড করে নিন। এটি বর্তমান সিজনের সকল মাহফিলের তালিকা ডাটাবেজ থেকে সরিয়ে দেবে।
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isClearingSeason}
                onClick={() => setConfirmSeasonClearOpen(false)}
                className="min-h-[42px] rounded-full border border-[#D6D0C4]/80 bg-white px-5 py-2 text-sm font-medium text-[#44403C] shadow-xs transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98]"
              >
                বাতিল করুন
              </button>
              <button
                type="button"
                disabled={isClearingSeason}
                onClick={async () => {
                  setIsClearingSeason(true);
                  await onClearSeasonData();
                  setIsClearingSeason(false);
                  setConfirmSeasonClearOpen(false);
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#991B1B] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(153,27,27,0.45)] transition-all duration-200 hover:bg-[#7F1D1D] active:scale-[0.98] disabled:opacity-50"
              >
                {isClearingSeason && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>হ্যাঁ, তালিকা পরিষ্কার করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

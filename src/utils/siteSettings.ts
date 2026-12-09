import {
  ModerationSettings,
  SiteSettings,
  UniversalImageSettings,
  UniversalTextSettings,
  UniversalThemeSettings,
} from '../types/mahfil';

export const DEFAULT_TEXT_SETTINGS: UniversalTextSettings = {
  siteName: 'মাহফিল খুঁজি',
  navFindLabel: 'মাহফিল খুঁজুন',
  navShareLabel: 'মাহফিল শেয়ার করুন',
  navGuideLabel: 'ব্যবহার নির্দেশিকা',
  navAddButton: 'মাহফিল যোগ করুন',

  statsContributionLabel: 'মোট তথ্য সংযুক্ত হয়েছে',
  statsActiveLabel: 'বর্তমানে সক্রিয় মাহফিল',
  statsDistrictSuffix: 'টি জেলায়',
  statsAddButton: 'মাহফিল যোগ করুন',

  heroTagline: 'ওয়াজ ও দোয়ার মাহফিল নির্দেশিকা · বাংলাদেশ',
  heroTitle: 'আপনার এলাকার আসন্ন ওয়াজ মাহফিল খুঁজুন ও শেয়ার করুন',
  heroSubtitle:
    'জেলা, উপজেলা ও ইউনিয়ন অনুযায়ী বাংলাদেশের বিভিন্ন প্রান্তের তাফসিরুল কুরআন, সীরাতুন্নবী (সা.) ও বার্ষিক ওয়াজ মাহফিলের নির্ভুল সময়সূচি জানুন এবং নিজ এলাকার মাহফিলের তথ্য সবার সাথে ভাগ করে নিন।',
  heroPrimaryCta: 'এলাকা অনুযায়ী খুঁজুন',
  heroSecondaryCta: 'নিজের এলাকার মাহফিল শেয়ার করুন',

  searchSectionTitle: 'মাহফিল অনুসন্ধান ও এলাকা ফিল্টার',
  searchSectionSubtitle:
    'বাংলাদেশের সকল ৬৪ জেলা ও উপজেলার মধ্য থেকে আপনার এলাকা বেছে নিন; ইউনিয়ন নির্বাচন ঐচ্ছিক।',
  clearFiltersLabel: 'ফিল্টার মুছুন',
  keywordSearchLabel: 'মসজিদ, মাদরাসা বা মাহফিলের নাম দিয়ে খুঁজুন',
  keywordPlaceholder: 'যেমন: কেন্দ্রীয় জামে মসজিদ, ঈদগাহ ময়দান...',
  timeframeLabel: 'সময়কাল নির্বাচন করুন',
  categoryLabel: 'মাহফিলের ধরন / ক্যাটাগরি',
  timeSlotLabel: 'সময়ের স্লট',
  speakerLabel: 'বক্তা / আলেম খুঁজুন',
  speakerPlaceholder: 'বক্তা বা আলেমের নাম লিখে খুঁজুন...',

  badgeToday: 'আজকে',
  badgeOngoing: 'আজকে চলছে',
  badgeRecentlyAdded: 'মাত্র যুক্ত হয়েছে',
  badgeFeatured: 'বিশেষভাবে পিনকৃত',
  cardDetailBtn: 'বিস্তারিত দেখুন',
  cardTabarrukYes: 'তবারকের ব্যবস্থা আছে',
  cardMapBtn: 'ম্যাপে দেখুন',
  cardCalendarBtn: 'ক্যালেন্ডারে সেভ',
  cardCallBtn: 'কল করুন',
  cardCorrectionBtn: 'তথ্য সংশোধনের অনুরোধ',
  cardReportBtn: 'রিপোর্ট করুন',

  midCtaTitle: 'আপনার এলাকায় মাহফিল জানা আছে?',
  midCtaSubtitle:
    'আপনার মহল্লা বা উপজেলার মাহফিলের পোস্টার আছে? ২ মিনিটে শেয়ার করে অন্যদের জানিয়ে দিন।',
  midCtaButton: 'মাহফিল শেয়ার করুন',

  emptyTitle: 'এই মুহূর্তে এই ফিল্টারে কোনো মাহফিল পাওয়া যায়নি',
  emptySubtitle:
    'নিচের আশেপাশের জেলা বা আজকের মাহফিলের শর্টকাট ব্যবহার করুন, অথবা আপনার এলাকার জানা কোনো মাহফিল এখনই শেয়ার করুন।',
  emptyResetBtn: 'সব ফিল্টার মুছুন',

  guideTitle: 'কীভাবে মাহফিল খুঁজি ব্যবহার করবেন',
  guideSubtitle:
    'সারা দেশের ধর্মপ্রাণ মানুষের কাছে নিকটবর্তী ওয়াজ ও দোয়ার মাহফিলের তথ্য সহজে পৌঁছে দিতে তিনটি সহজ ধাপ অনুসরণ করুন।',
  guideStep1Kicker: '০১. এলাকা নির্বাচন',
  guideStep1Title: 'জেলা, উপজেলা ও ইউনিয়ন বাছাই',
  guideStep1Desc:
    'অনুসন্ধান অংশে জেলা ও উপজেলা বেছে নিলে মুহূর্তেই সেই এলাকার সকল মাহফিল দেখা যাবে। নির্দিষ্ট ইউনিয়ন বা ক্যাটাগরি বেছে নিয়ে আরও সহজে খুঁজতে পারবেন।',
  guideStep2Kicker: '০২. তথ্য ও পোস্টার যুক্ত করুন',
  guideStep2Title: 'নিজের এলাকার মাহফিল শেয়ার',
  guideStep2Desc:
    '“মাহফিল যোগ করুন” বাটনে ক্লিক করে মসজিদ বা মাদরাসার নাম, তারিখ, বক্তাদের তালিকা এবং চাইলে মাহফিলের পোস্টার আপলোড করে প্রকাশ করুন।',
  guideStep3Kicker: '০৩. দাওয়াত ছড়িয়ে দিন',
  guideStep3Title: 'দাওয়াত কার্ড ও তথ্য শেয়ার',
  guideStep3Desc:
    'যেকোনো মাহফিলের “বিস্তারিত দেখুন” পাতায় গিয়ে সাজানো বাংলা বার্তা কপি করতে পারবেন, দাওয়াত কার্ড ডাউনলোড ও ফোনের ক্যালেন্ডারে সেভ করতে পারবেন।',

  shareModalTitle: 'নিজের এলাকার মাহফিল শেয়ার করুন',
  shareModalSubtitle:
    'মসজিদ, মাদরাসা বা এলাকার মাহফিলের সঠিক তথ্য দিয়ে দেশজুড়ে সবাইকে জানার সুযোগ করে দিন।',
  detailModalTitle: 'মাহফিলের বিস্তারিত তথ্য',
  disclaimerText:
    'সতর্কতা: ব্যবহারকারীদের দেওয়া তথ্যের ভিত্তিতে তালিকা প্রদর্শিত হয়। কোনো তথ্যে অসঙ্গতি দেখলে অনুগ্রহ করে সংশোধনের অনুরোধ বা রিপোর্ট করুন।',

  footerBrand: 'মাহফিল খুঁজি',
  footerAbout: 'বাংলাদেশের সর্ববৃহৎ ওয়াজ ও দোয়ার মাহফিল নির্দেশিকা',
  footerContact: 'সবার কল্যাণে উন্মুক্ত দ্বীনি তথ্যসেবা',
  footerFindLink: 'মাহফিল খুঁজুন',
  footerShareLink: 'মাহফিল শেয়ার করুন',
  footerGuideLink: 'ব্যবহার নির্দেশিকা',
  copyrightText: '© ২০২৬ মাহফিল খুঁজি · সর্বস্বত্ব সংরক্ষিত',
};

export const DEFAULT_IMAGE_SETTINGS: UniversalImageSettings = {
  headerLogoUrl: '',
  heroBannerUrl: '/src/assets/images/hero_winter_mahfil_1796380722180.jpg',
  defaultPosterUrl: '',
  promoBannerUrl: '',
  showPromoBanner: false,
};

export const DEFAULT_THEME_SETTINGS: UniversalThemeSettings = {
  primaryColor: '#114B36',
  secondaryColor: '#8A6D3B',
  pageBgColor: '#FBF9F5',
  cardBgColor: '#FFFFFF',
  headerBgColor: '#FBF9F5',
  footerBgColor: '#FBF9F5',
  buttonColor: '#114B36',
  buttonTextColor: '#FFFFFF',
  headingTextColor: '#1C1917',
  bodyTextColor: '#44403C',
  mutedTextColor: '#78716C',
  badgeBgColor: '#114B36',
  linkColor: '#114B36',
  fontFamily: 'Hind Siliguri',
  fontScale: 'md',
};

export const DEFAULT_MODERATION_SETTINGS: ModerationSettings = {
  postApprovalMode: false,
  autoHideReportThreshold: 3,
  showStatsBar: true,
  showMidCtaCard: true,
};

export const DEFAULT_UNIVERSAL_SETTINGS: SiteSettings = {
  texts: DEFAULT_TEXT_SETTINGS,
  images: DEFAULT_IMAGE_SETTINGS,
  theme: DEFAULT_THEME_SETTINGS,
  moderation: DEFAULT_MODERATION_SETTINGS,
};

export function mergeSiteSettings(partial?: Partial<SiteSettings> | null): SiteSettings {
  if (!partial) return DEFAULT_UNIVERSAL_SETTINGS;
  return {
    texts: { ...DEFAULT_TEXT_SETTINGS, ...(partial.texts || {}) },
    images: { ...DEFAULT_IMAGE_SETTINGS, ...(partial.images || {}) },
    theme: { ...DEFAULT_THEME_SETTINGS, ...(partial.theme || {}) },
    moderation: { ...DEFAULT_MODERATION_SETTINGS, ...(partial.moderation || {}) },
    updatedAt: partial.updatedAt,
  };
}

export function getFontFamilyStack(font: UniversalThemeSettings['fontFamily']): string {
  switch (font) {
    case 'Noto Sans Bengali':
      return '"Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';
    case 'Tiro Bangla':
      return '"Tiro Bangla", "Noto Serif Bengali", Georgia, serif';
    case 'Galada':
      return '"Galada", "Hind Siliguri", cursive, sans-serif';
    case 'Hind Siliguri':
    default:
      return '"Hind Siliguri", "Noto Sans Bengali", system-ui, sans-serif';
  }
}

export function getFontScaleRootSize(scale: UniversalThemeSettings['fontScale']): string {
  switch (scale) {
    case 'sm':
      return '15px';
    case 'lg':
      return '17.5px';
    case 'md':
    default:
      return '16px';
  }
}

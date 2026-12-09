import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Menu,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { BangladeshMapAnimation } from './components/BangladeshMapAnimation';
import { CorrectionModal } from './components/CorrectionModal';
import { LocationSelector } from './components/LocationSelector';
import { MahfilCard } from './components/MahfilCard';
import { MahfilDetailModal } from './components/MahfilDetailModal';
import { ReportModal } from './components/ReportModal';
import { ShareMahfilModal } from './components/ShareMahfilModal';
import { createInitialSampleMahfils } from './data/sampleMahfils';
import {
  clearSeasonMahfilsFromFirestore,
  createMahfilInFirestore,
  deleteCorrectionRequestFromFirestore,
  deleteMahfilFromFirestore,
  deleteReportFromFirestore,
  saveSiteSettingsToFirestore,
  seedSampleMahfilsToFirestore,
  subscribeToCorrectionRequests,
  subscribeToMahfils,
  subscribeToReports,
  subscribeToSearchAnalytics,
  subscribeToSiteSettings,
  trackMonthlyVisit,
  trackSearchAnalytics,
  updateMahfilApprovalInFirestore,
} from './services/firebaseMahfilService';
import {
  CorrectionRequest,
  MahfilEvent,
  MahfilReport,
  SearchAnalyticsStats,
  SiteSettings,
  TimeframeFilter,
} from './types/mahfil';
import {
  isDateInTimeframe,
  toBengaliDigits,
} from './utils/bengali';
import {
  loadCachedMahfils,
  loadCachedSiteSettings,
  saveCachedMahfils,
} from './utils/cache';
import { getFontFamilyStack, getFontScaleRootSize } from './utils/siteSettings';
import { loadAdminSession, saveAdminSession } from './utils/storage';

type AppView = 'public' | 'admin';

const TIMEFRAME_OPTIONS: { value: TimeframeFilter; label: string }[] = [
  { value: 'all', label: 'সবগুলো' },
  { value: 'today', label: 'আজকের মাহফিল' },
  { value: 'tomorrow', label: 'আগামীকাল' },
  { value: 'week', label: 'এই সপ্তাহে' },
];

export default function App() {
  const [view, setView] = useState<AppView>('public');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [events, setEvents] = useState<MahfilEvent[]>(() => loadCachedMahfils());
  const [reports, setReports] = useState<MahfilReport[]>([]);
  const [correctionRequests, setCorrectionRequests] = useState<CorrectionRequest[]>([]);
  const [searchAnalytics, setSearchAnalytics] = useState<SearchAnalyticsStats>({
    districtCounts: {},
    searchQueries: {},
  });
  const [isLoading, setIsLoading] = useState(() => loadCachedMahfils().length === 0);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() =>
    loadAdminSession()
  );
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => loadCachedSiteSettings());

  // 7-tap logo Easter egg state for Admin access
  const [logoTapCount, setLogoTapCount] = useState(0);
  const logoTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Discovery filter states (manual 64-district cascading + keyword + timeframe)
  const [filterDistrict, setFilterDistrict] = useState('');
  const [filterUpazila, setFilterUpazila] = useState('');
  const [filterUnion, setFilterUnion] = useState('');
  const [timeframe, setTimeframe] = useState<TimeframeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & notifications
  const [selectedEvent, setSelectedEvent] = useState<MahfilEvent | null>(null);
  const [reportingEvent, setReportingEvent] = useState<MahfilEvent | null>(null);
  const [correctingEvent, setCorrectingEvent] = useState<MahfilEvent | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<MahfilEvent | null>(null);
  const [heroImageError, setHeroImageError] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const lastTrackedDistrictRef = useRef<string>('');
  const lastTrackedQueryRef = useRef<string>('');

  // Apply Universal Bangla Typography & Root Font Scale consistently
  useEffect(() => {
    const fontStack = getFontFamilyStack(siteSettings.theme.fontFamily);
    document.documentElement.style.setProperty('--font-sans', fontStack);
    document.documentElement.style.setProperty('--font-serif', fontStack);
    document.body.style.fontFamily = fontStack;
    document.documentElement.style.fontSize = getFontScaleRootSize(siteSettings.theme.fontScale);
    if (siteSettings.texts.siteName) {
      document.title = `${siteSettings.texts.siteName} — বাংলাদেশের ওয়াজ মাহফিল নির্দেশিকা`;
    }
  }, [siteSettings.theme.fontFamily, siteSettings.theme.fontScale, siteSettings.texts.siteName]);

  useEffect(() => {
    setHeroImageError(false);
  }, [siteSettings.images.heroBannerUrl]);

  // Online / Offline status listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Real-time Firestore Sync & Secret Hash Routing
  useEffect(() => {
    if (window.location.hash === '#/mk-ctrl-98x7z-b42a-portal') {
      setView('admin');
    }
    const onHashChange = () => {
      if (window.location.hash === '#/mk-ctrl-98x7z-b42a-portal') {
        setView('admin');
      }
    };
    window.addEventListener('hashchange', onHashChange);

    // Track monthly visit silently for Admin analytics
    trackMonthlyVisit().catch(() => {});

    // Seed initial samples if DB is empty
    seedSampleMahfilsToFirestore(createInitialSampleMahfils()).catch(() => {});

    const unsubscribeMahfils = subscribeToMahfils(
      (liveEvents) => {
        setEvents(liveEvents);
        saveCachedMahfils(liveEvents);
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
      }
    );

    const unsubscribeSettings = subscribeToSiteSettings((liveSettings) => {
      setSiteSettings(liveSettings);
    });

    const unsubscribeReports = subscribeToReports((liveReports) => {
      setReports(liveReports);
    });

    const unsubscribeCorrections = subscribeToCorrectionRequests((liveCorrections) => {
      setCorrectionRequests(liveCorrections);
    });

    const unsubscribeSearchAnalytics = subscribeToSearchAnalytics((stats) => {
      setSearchAnalytics(stats);
    });

    return () => {
      unsubscribeMahfils();
      unsubscribeSettings();
      unsubscribeReports();
      unsubscribeCorrections();
      unsubscribeSearchAnalytics();
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  // Track District Filter Analytics
  useEffect(() => {
    if (!filterDistrict || filterDistrict === lastTrackedDistrictRef.current) return;
    lastTrackedDistrictRef.current = filterDistrict;
    trackSearchAnalytics({ district: filterDistrict }).catch(() => {});
  }, [filterDistrict]);

  // Debounced Search Keyword Analytics
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 3 || clean === lastTrackedQueryRef.current) return;
    const timer = setTimeout(() => {
      lastTrackedQueryRef.current = clean;
      trackSearchAnalytics({ queryText: clean }).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    return () => {
      if (logoTapTimerRef.current) {
        clearTimeout(logoTapTimerRef.current);
      }
    };
  }, []);

  // 7-Tap Brand Title Trigger for Hidden Admin Access
  const handleLogoClick = () => {
    if (logoTapTimerRef.current) {
      clearTimeout(logoTapTimerRef.current);
    }
    const nextCount = logoTapCount + 1;
    if (nextCount >= 7) {
      setLogoTapCount(0);
      setView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setLogoTapCount(nextCount);
      logoTapTimerRef.current = setTimeout(() => setLogoTapCount(0), 3500);
    }
  };

  // Approved non-expired public Mahfils
  const publicEvents = useMemo(
    () =>
      events.filter(
        (ev) => ev.approvalStatus !== 'pending' && ev.approvalStatus !== 'hidden'
      ),
    [events]
  );

  // Currently Active Mahfils (approved, non-expired, and not postponed)
  const activeMahfilsCount = useMemo(
    () => publicEvents.filter((ev) => ev.status !== 'postponed').length,
    [publicEvents]
  );

  const coveredDistrictsCount = useMemo(
    () => new Set(publicEvents.map((ev) => ev.district).filter(Boolean)).size,
    [publicEvents]
  );

  const hasActiveFilters = Boolean(
    filterDistrict ||
      filterUpazila ||
      filterUnion ||
      timeframe !== 'all' ||
      searchQuery.trim()
  );

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return publicEvents
      .filter((ev) => {
        if (filterDistrict && ev.district !== filterDistrict) return false;
        if (filterUpazila && ev.upazila !== filterUpazila) return false;
        if (filterUnion && ev.union !== filterUnion) return false;
        if (!isDateInTimeframe(ev.startDate, ev.durationDays, timeframe)) return false;

        if (q) {
          const matchesTitle = ev.title.toLowerCase().includes(q);
          const matchesVenue = ev.venue.toLowerCase().includes(q);
          const matchesLoc = `${ev.district} ${ev.upazila} ${ev.union ?? ''}`
            .toLowerCase()
            .includes(q);
          const matchesSpeaker = ev.speakers.some(
            (sp) =>
              sp.name.toLowerCase().includes(q) || sp.role.toLowerCase().includes(q)
          );
          if (!matchesTitle && !matchesVenue && !matchesLoc && !matchesSpeaker) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.isFeatured) !== Boolean(b.isFeatured)) {
          return a.isFeatured ? -1 : 1;
        }
        return a.startDate.localeCompare(b.startDate);
      });
  }, [
    publicEvents,
    filterDistrict,
    filterUpazila,
    filterUnion,
    timeframe,
    searchQuery,
  ]);

  const clearAllFilters = () => {
    setFilterDistrict('');
    setFilterUpazila('');
    setFilterUnion('');
    setTimeframe('all');
    setSearchQuery('');
  };

  const handleCreateMahfil = async (
    newEvent: MahfilEvent,
    posterBlob?: Blob | File,
    originalFilename?: string,
    previousStoragePathToCleanup?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const isEditing = Boolean(editingEvent);
    try {
      const res = await createMahfilInFirestore(
        newEvent,
        posterBlob,
        originalFilename,
        previousStoragePathToCleanup
      );
      if (res.ok) {
        setShareModalOpen(false);
        setEditingEvent(null);
        if (!isEditing) {
          setView('public');
          if (newEvent.approvalStatus === 'pending') {
            setToastMessage(
              `মাশাআল্লাহ! "${newEvent.title}" জমা হয়েছে। অ্যাডমিনের অনুমোদনের পর এটি তালিকাভুক্ত হবে।`
            );
          } else {
            setFilterDistrict(newEvent.district);
            setFilterUpazila(newEvent.upazila);
            setFilterUnion(newEvent.union ?? '');
            setTimeframe('all');
            setSearchQuery('');
            setToastMessage(
              `মাশাআল্লাহ! "${newEvent.title}" সফলভাবে ${newEvent.upazila}, ${newEvent.district} তালিকায় প্রকাশিত হয়েছে।`
            );
            requestAnimationFrame(() => {
              document.getElementById('results-section')?.scrollIntoView({ behavior: 'smooth' });
            });
          }
        } else {
          setToastMessage(`"${newEvent.title}" এর তথ্য সফলভাবে হালনাগাদ করা হয়েছে।`);
        }
        return { ok: true };
      }
      const errMsg = res.error || 'সংরক্ষণে সমস্যা হয়েছে।';
      setToastMessage(errMsg);
      return { ok: false, error: errMsg };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'ফায়ারস্টোর সংযোগে সমস্যা।';
      setToastMessage(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  const handleTogglePin = (event: MahfilEvent) => {
    const updated = { ...event, isFeatured: !event.isFeatured };
    createMahfilInFirestore(updated).then((res: { ok: boolean; error?: string }) => {
      if (res.ok) {
        setToastMessage(
          updated.isFeatured
            ? `"${updated.title}" সফলভাবে পিন করা হয়েছে।`
            : `"${updated.title}" পিন সরিয়ে নেওয়া হয়েছে।`
        );
      } else {
        setToastMessage(res.error || 'পিন পরিবর্তনে সমস্যা হয়েছে।');
      }
    });
  };

  const handleApproveMahfil = async (id: string) => {
    const res = await updateMahfilApprovalInFirestore(id, 'approved', true);
    if (res.ok) {
      setToastMessage('মাহফিলটি অনুমোদন ও প্রকাশিত হয়েছে।');
    } else if (res.error) {
      setToastMessage(res.error);
    }
  };

  const handleHideMahfil = async (id: string) => {
    const res = await updateMahfilApprovalInFirestore(id, 'hidden', false);
    if (res.ok) {
      setToastMessage('মাহফিলটি পাবলিক তালিকা থেকে লুকানো হয়েছে।');
    } else if (res.error) {
      setToastMessage(res.error);
    }
  };

  const handleEditEvent = (event: MahfilEvent) => {
    setEditingEvent(event);
    setShareModalOpen(true);
  };

  const handleAdminLoginSuccess = () => {
    setIsAdminAuthenticated(true);
    saveAdminSession(true);
  };

  const handleAdminLogout = () => {
    setIsAdminAuthenticated(false);
    saveAdminSession(false);
    setView('public');
    setToastMessage('অ্যাডমিন প্যানেল থেকে নিরাপদে লগআউট করা হয়েছে।');
  };

  const handleDeleteEvent = (id: string, posterStoragePath?: string) => {
    deleteMahfilFromFirestore(id, posterStoragePath)
      .then((res) => {
        if (res.ok) {
          if (selectedEvent?.id === id) {
            setSelectedEvent(null);
          }
          setToastMessage('মাহফিলের তথ্যটি ফায়ারস্টোর ও স্টোরেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        } else {
          setToastMessage(res.error || 'মুছে ফেলতে সমস্যা হয়েছে।');
        }
      })
      .catch(() => {
        setToastMessage('মুছে ফেলতে সমস্যা হয়েছে।');
      });
  };

  const handleResetSampleData = () => {
    seedSampleMahfilsToFirestore(createInitialSampleMahfils())
      .then(() => {
        setToastMessage('নমুনা মাহফিলের তালিকা ফায়ারস্টোরে সফলভাবে যুক্ত করা হয়েছে।');
      })
      .catch(() => {
        setToastMessage('নমুনা ডেটা যুক্ত করতে সমস্যা হয়েছে।');
      });
  };

  const handleSaveSettings = async (nextSettings: SiteSettings) => {
    const res = await saveSiteSettingsToFirestore(nextSettings);
    if (res.ok) {
      setSiteSettings(nextSettings);
      setToastMessage('ওয়েবসাইটের পরিবর্তন লাইভ ফায়ারস্টোরে সংরক্ষিত হয়েছে!');
    }
    return res;
  };

  const handleClearSeasonData = async () => {
    const res = await clearSeasonMahfilsFromFirestore(events);
    if (res.ok) {
      setToastMessage(
        `নতুন সিজনের জন্য ${toBengaliDigits(res.deleted)}টি মাহফিল সফলভাবে পরিষ্কার করা হয়েছে।`
      );
    } else if (res.error) {
      setToastMessage(res.error);
    }
    return res;
  };

  const navigateToSection = (sectionId: string) => {
    setView('public');
    setMobileMenuOpen(false);
    requestAnimationFrame(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    });
  };

  const openShareModal = () => {
    setMobileMenuOpen(false);
    setShareModalOpen(true);
  };

  const matchCountSummary = useMemo(() => {
    const countText = toBengaliDigits(filteredEvents.length);
    if (filterUnion && filterUpazila) {
      return `${filterUnion}, ${filterUpazila} এলাকায় মোট ${countText}টি মাহফিল পাওয়া গেছে`;
    }
    if (filterUpazila && filterDistrict) {
      return `${filterUpazila}, ${filterDistrict} এলাকায় মোট ${countText}টি মাহফিল পাওয়া গেছে`;
    }
    if (filterDistrict) {
      return `${filterDistrict} জেলায় মোট ${countText}টি মাহফিল পাওয়া গেছে`;
    }
    return `সারা দেশে মোট ${countText}টি মাহফিল পাওয়া গেছে`;
  }, [filteredEvents.length, filterDistrict, filterUpazila, filterUnion]);

  const { texts, images, theme, moderation } = siteSettings;

  const renderMidCtaCard = () => {
    if (!moderation.showMidCtaCard) return null;
    return (
      <div
        key="mid-cta-banner-card"
        style={{
          borderColor: `${theme.primaryColor}33`,
          backgroundColor: theme.cardBgColor,
        }}
        className="col-span-1 flex flex-col justify-between gap-4 rounded-2xl border p-6 shadow-sm sm:flex-row sm:items-center md:col-span-2 lg:col-span-3"
      >
        <div className="space-y-1">
          <div
            className="inline-flex items-center gap-1.5 text-xs font-bold"
            style={{ color: theme.secondaryColor }}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>সদকায়ে জারিয়ায় অংশ নিন</span>
          </div>
          <h3 className="text-lg font-bold" style={{ color: theme.headingTextColor }}>
            {texts.midCtaTitle}
          </h3>
          <p
            className="max-w-2xl text-xs leading-relaxed sm:text-sm"
            style={{ color: theme.mutedTextColor }}
          >
            {texts.midCtaSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={openShareModal}
          style={{
            backgroundColor: theme.buttonColor,
            color: theme.buttonTextColor,
          }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold shadow-[0_6px_18px_-6px_rgba(17,75,54,0.42)] transition-all duration-200 hover:opacity-95 hover:shadow-md active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{texts.midCtaButton}</span>
        </button>
      </div>
    );
  };

  return (
    <div
      style={{
        backgroundColor: theme.pageBgColor,
        color: theme.bodyTextColor,
        fontFamily: getFontFamilyStack(theme.fontFamily),
      }}
      className="flex min-h-screen flex-col"
    >
      {/* Top Navigation Bar (Strict 3-Zone Contract with 7-Tap Brand Wordmark for Admin) */}
      <header
        style={{ backgroundColor: theme.headerBgColor }}
        className="border-b border-[#E5DFD3]"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark + Optional Logo (Tap 7 times for Admin) */}
          <button
            type="button"
            onClick={handleLogoClick}
            style={{ color: theme.primaryColor }}
            className="flex items-center gap-2.5 text-xl font-bold tracking-tight whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] rounded cursor-pointer"
            title={texts.siteName}
          >
            {images.headerLogoUrl && (
              <img
                src={images.headerLogoUrl}
                alt={texts.siteName}
                className="h-8 w-8 rounded-lg object-contain"
              />
            )}
            <span>{texts.siteName}</span>
          </button>

          {/* Zone 2: Concise single-line navigation links (No Admin link in public nav) */}
          <nav
            aria-label="প্রধান নেভিগেশন"
            style={{ color: theme.bodyTextColor }}
            className="hidden items-center gap-6 text-sm font-medium md:flex"
          >
            <button
              type="button"
              onClick={() => navigateToSection('search-section')}
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {texts.navFindLabel}
            </button>
            <button
              type="button"
              onClick={openShareModal}
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {texts.navShareLabel}
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('guide-section')}
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {texts.navGuideLabel}
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openShareModal}
              style={{
                backgroundColor: theme.buttonColor,
                color: theme.buttonTextColor,
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold shadow-[0_6px_16px_-6px_rgba(17,75,54,0.42)] transition-all duration-200 hover:opacity-95 hover:shadow-md active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 sm:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{texts.navAddButton}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DDD2] bg-[#FBF9F5] text-[#292524] shadow-sm transition-all duration-200 hover:bg-[#F3EFE6] active:scale-95 md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="মোবাইল নেভিগেশন"
            className="border-t border-[#E5DFD3] bg-white px-4 py-3 md:hidden"
          >
            <div className="flex flex-col space-y-1 text-sm font-medium text-[#292524]">
              <button
                type="button"
                onClick={() => navigateToSection('search-section')}
                className="min-h-[44px] rounded-full px-4 py-2 text-left transition-colors hover:bg-[#F3EFE6]"
              >
                {texts.navFindLabel}
              </button>
              <button
                type="button"
                onClick={openShareModal}
                className="min-h-[44px] rounded-full px-4 py-2 text-left transition-colors hover:bg-[#F3EFE6]"
              >
                {texts.navShareLabel}
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('guide-section')}
                className="min-h-[44px] rounded-full px-4 py-2 text-left transition-colors hover:bg-[#F3EFE6]"
              >
                {texts.navGuideLabel}
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view === 'admin' ? (
          <AdminPanel
            events={events}
            reports={reports}
            correctionRequests={correctionRequests}
            settings={siteSettings}
            searchAnalytics={searchAnalytics}
            isAuthenticated={isAdminAuthenticated}
            onLoginSuccess={handleAdminLoginSuccess}
            onLogout={handleAdminLogout}
            onDeleteEvent={(id) => {
              const target = events.find((e) => e.id === id);
              handleDeleteEvent(id, target?.posterStoragePath);
            }}
            onTogglePin={handleTogglePin}
            onEditEvent={handleEditEvent}
            onResetSampleData={handleResetSampleData}
            onSelectEvent={setSelectedEvent}
            onExitAdmin={() => setView('public')}
            onDeleteReport={(id) => {
              deleteReportFromFirestore(id).then((res) => {
                if (res.ok) {
                  setToastMessage('রিপোর্টটি নিষ্পত্তি ও তালিকা থেকে অপসারণ করা হয়েছে।');
                } else if (res.error) {
                  setToastMessage(res.error);
                }
              });
            }}
            onApproveMahfil={handleApproveMahfil}
            onHideMahfil={handleHideMahfil}
            onDeleteCorrection={(id) => {
              deleteCorrectionRequestFromFirestore(id).then((res) => {
                if (res.ok) {
                  setToastMessage('তথ্য সংশোধনের অনুরোধটি নিষ্পত্তি করা হয়েছে।');
                } else if (res.error) {
                  setToastMessage(res.error);
                }
              });
            }}
            onSaveSettings={handleSaveSettings}
            onClearSeasonData={handleClearSeasonData}
          />
        ) : (
          <>
            {/* Offline Cached Data Notice */}
            {!isOnline && (
              <div className="border-b border-[#B45309]/30 bg-[#FEF3C7] px-4 py-2 text-center text-xs font-medium text-[#78350F]">
                <span className="inline-flex items-center gap-1.5">
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে — ফোনে সংরক্ষিত সর্বশেষ মাহফিলের তালিকা প্রদর্শিত হচ্ছে।
                  </span>
                </span>
              </div>
            )}

            {/* Prominent High-Visibility Top Active Mahfil Counter Banner with Animated Bangladesh Map */}
            {moderation.showStatsBar && (
              <section
                aria-label="বর্তমানে সক্রিয় মাহফিলের পরিসংখ্যান"
                style={{ backgroundColor: theme.primaryColor }}
                className="relative overflow-hidden border-b border-[#0A2E21] text-[#FBF9F5]"
              >
                <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-4 py-6 text-center sm:flex-row sm:px-6 sm:py-7 sm:text-left lg:px-8">
                  <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
                    <BangladeshMapAnimation className="h-28 w-24 shrink-0 sm:h-32 sm:w-28" />

                    <div className="flex flex-col items-center sm:items-start">
                      <p className="text-sm font-semibold tracking-wide text-[#E7E2D8] sm:text-base">
                        {texts.statsActiveLabel}
                      </p>
                      <div className="mt-1 flex items-baseline gap-2.5">
                        <span className="text-5xl font-extrabold leading-none tracking-tight text-[#FDE68A] tabular-nums sm:text-6xl">
                          {isLoading && activeMahfilsCount === 0
                            ? '...'
                            : `${toBengaliDigits(activeMahfilsCount)}টি`}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-medium text-[#E7E2D8] tabular-nums sm:text-sm">
                        দেশের {toBengaliDigits(coveredDistrictsCount)}
                        {texts.statsDistrictSuffix} সক্রিয় মাহফিল চলছে
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={openShareModal}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#FDE68A] px-7 py-2.5 text-sm font-bold text-[#0F3D2C] shadow-[0_8px_20px_-6px_rgba(0,0,0,0.35)] transition-all duration-200 hover:bg-[#FCD34D] hover:shadow-lg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE68A] whitespace-nowrap shrink-0 sm:w-auto"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{texts.statsAddButton}</span>
                  </button>
                </div>
              </section>
            )}

            {/* Hero Section */}
            <section className="border-b border-[#E5DFD3] bg-[#F6F2E9]">
              <div className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-14">
                <div className="flex flex-col justify-center lg:col-span-6">
                  <p
                    className="mb-3 text-xs font-semibold tracking-wide"
                    style={{ color: theme.secondaryColor }}
                  >
                    {texts.heroTagline}
                  </p>
                  <h1
                    style={{ color: theme.headingTextColor }}
                    className="max-w-xl text-3xl font-bold leading-[1.28] sm:text-4xl lg:text-[42px]"
                  >
                    {texts.heroTitle}
                  </h1>
                  <p
                    style={{ color: theme.bodyTextColor }}
                    className="mt-4 max-w-xl text-base leading-relaxed"
                  >
                    {texts.heroSubtitle}
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => navigateToSection('search-section')}
                      style={{
                        backgroundColor: theme.buttonColor,
                        color: theme.buttonTextColor,
                      }}
                      className="inline-flex min-h-[46px] items-center justify-center rounded-full px-7 py-2.5 text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:opacity-95 hover:shadow-lg active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      {texts.heroPrimaryCta}
                    </button>
                    <button
                      type="button"
                      onClick={openShareModal}
                      style={{
                        borderColor: `${theme.primaryColor}45`,
                        color: theme.primaryColor,
                      }}
                      className="inline-flex min-h-[46px] items-center justify-center rounded-full border bg-white/90 px-7 py-2.5 text-sm font-semibold shadow-sm transition-all duration-200 hover:bg-[#114B36]/[0.06] hover:shadow-md active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      {texts.heroSecondaryCta}
                    </button>
                  </div>
                </div>

                {/* Atmospheric Mosque Artwork */}
                <div className="lg:col-span-6">
                  <div
                    style={{ backgroundColor: theme.primaryColor }}
                    className="relative h-64 w-full overflow-hidden rounded-2xl border border-[#DFD8C8] sm:h-80 lg:h-full lg:min-h-[340px]"
                  >
                    {images.heroBannerUrl && !heroImageError ? (
                      <img
                        src={images.heroBannerUrl}
                        alt="বাংলাদেশের একটি শান্ত মসজিদ প্রাঙ্গণে ওয়াজ মাহফিলের আলোকসজ্জা"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImageError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0E3F2D] to-[#114B36] p-8 text-center text-[#F5EFE0]">
                        <p className="text-xl font-bold">
                          দ্বীনি ইলম ও হেদায়াতের আলোকিত ময়দান
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Optional Admin Promotional Banner */}
            {images.showPromoBanner && images.promoBannerUrl && (
              <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
                <div className="overflow-hidden rounded-2xl border border-[#DFD8C8] bg-white shadow-sm">
                  <img
                    src={images.promoBannerUrl}
                    alt="বিশেষ ঘোষণা ব্যানার"
                    className="max-h-56 w-full object-cover"
                  />
                </div>
              </section>
            )}

            {/* Search & Cascading 64-District / Upazila / Union Filter Section */}
            <section
              id="search-section"
              className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 lg:px-8"
            >
              <div
                style={{ backgroundColor: theme.cardBgColor }}
                className="rounded-2xl border border-[#DFD8C8] p-5 sm:p-7"
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEAE0] pb-4">
                  <div>
                    <h2
                      style={{ color: theme.headingTextColor }}
                      className="text-xl font-bold sm:text-2xl"
                    >
                      {texts.searchSectionTitle}
                    </h2>
                    <p
                      style={{ color: theme.mutedTextColor }}
                      className="mt-0.5 text-xs sm:text-sm"
                    >
                      {texts.searchSectionSubtitle}
                    </p>
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2DDD2] bg-[#FBF9F5] px-4 py-1.5 text-xs font-medium text-[#44403C] shadow-sm transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{texts.clearFiltersLabel}</span>
                    </button>
                  )}
                </div>

                {/* Cascading 64 Districts -> Upazilas -> Unions Selector */}
                <LocationSelector
                  mode="filter"
                  idPrefix="search"
                  district={filterDistrict}
                  upazila={filterUpazila}
                  union={filterUnion}
                  onDistrictChange={setFilterDistrict}
                  onUpazilaChange={setFilterUpazila}
                  onUnionChange={setFilterUnion}
                />

                {/* Search Input & Timeframe Tabs */}
                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#F0ECE2] pt-5 lg:grid-cols-12 lg:items-end">
                  <div className="lg:col-span-5">
                    <label
                      htmlFor="keyword-search"
                      className="mb-1.5 block text-sm font-medium text-[#292524]"
                    >
                      {texts.keywordSearchLabel}
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                        aria-hidden="true"
                      />
                      <input
                        id="keyword-search"
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={texts.keywordPlaceholder}
                        className="min-h-[44px] w-full rounded-lg border border-[#D6D0C4] bg-white pl-10 pr-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <span className="mb-1.5 block text-sm font-medium text-[#292524]">
                      {texts.timeframeLabel}
                    </span>
                    <div
                      role="group"
                      aria-label="সময়কাল অনুযায়ী ফিল্টার"
                      className="flex flex-wrap items-center gap-1.5 rounded-full border border-[#E5DFD3] bg-[#F7F4EC] p-1"
                    >
                      {TIMEFRAME_OPTIONS.map((option) => {
                        const active = timeframe === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => setTimeframe(option.value)}
                            style={
                              active
                                ? { backgroundColor: theme.primaryColor, color: '#FFFFFF' }
                                : undefined
                            }
                            className={`min-h-[38px] flex-1 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.98] whitespace-nowrap shrink-0 sm:text-sm ${
                              active ? 'shadow-sm' : 'text-[#44403C] hover:bg-white/80 hover:text-[#1C1917]'
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Results Section */}
            <section
              id="results-section"
              className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8"
            >
              {/* Match Count & Quick Union Reset Bar */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <p
                  style={{ color: theme.headingTextColor }}
                  className="text-base font-semibold tabular-nums"
                >
                  {matchCountSummary}
                </p>

                {filterUnion && filterUpazila && (
                  <button
                    type="button"
                    onClick={() => setFilterUnion('')}
                    style={{
                      borderColor: `${theme.primaryColor}45`,
                      color: theme.primaryColor,
                    }}
                    className="inline-flex min-h-[38px] items-center rounded-full border bg-white px-4 py-1.5 text-xs font-semibold shadow-sm transition-all duration-200 hover:bg-[#114B36] hover:text-white active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    পুরো {filterUpazila} দেখুন
                  </button>
                )}
              </div>

              {isLoading ? (
                <div className="rounded-2xl border border-[#DFD8C8] bg-white px-6 py-14 text-center">
                  <p className="text-sm text-[#78716C]">ফায়ারস্টোর থেকে মাহফিলের তথ্য লোড হচ্ছে...</p>
                </div>
              ) : filteredEvents.length === 0 ? (
                /* Clean Empty State without geolocation guessing */
                <div
                  style={{ backgroundColor: theme.cardBgColor }}
                  className="rounded-2xl border border-[#DFD8C8] px-6 py-12 text-center"
                >
                  <h3
                    style={{ color: theme.headingTextColor }}
                    className="text-xl font-bold"
                  >
                    {texts.emptyTitle}
                  </h3>
                  <p
                    style={{ color: theme.mutedTextColor }}
                    className="mx-auto mt-2 max-w-lg text-sm leading-relaxed"
                  >
                    {texts.emptySubtitle}
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="inline-flex min-h-[42px] items-center rounded-full border border-[#E2DDD2] bg-[#FBF9F5] px-5 py-2 text-sm font-medium text-[#292524] shadow-sm transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98]"
                      >
                        {texts.emptyResetBtn}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        clearAllFilters();
                        setTimeframe('today');
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#8A6D3B]/30 bg-[#FEF3C7]/45 px-5 py-2 text-sm font-semibold text-[#78350F] shadow-sm transition-all duration-200 hover:bg-[#FEF3C7]/75 active:scale-[0.98]"
                    >
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                      <span>আজকের সব মাহফিল দেখুন</span>
                    </button>

                    <button
                      type="button"
                      onClick={openShareModal}
                      style={{
                        backgroundColor: theme.buttonColor,
                        color: theme.buttonTextColor,
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-6 py-2 text-sm font-semibold shadow-[0_6px_18px_-6px_rgba(17,75,54,0.42)] transition-all duration-200 hover:opacity-95 hover:shadow-md active:scale-[0.98]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{texts.midCtaButton}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {filteredEvents.map((ev, index) => {
                    const cardEl = (
                      <MahfilCard
                        key={ev.id}
                        event={ev}
                        settings={siteSettings}
                        onSelect={setSelectedEvent}
                        onReport={(event) => setReportingEvent(event)}
                        onRequestCorrection={(event) => setCorrectingEvent(event)}
                        onToast={(msg) => setToastMessage(msg)}
                      />
                    );

                    if (filteredEvents.length >= 4 && index === 2) {
                      return (
                        <div key={`group-${ev.id}`} className="contents">
                          {cardEl}
                          {renderMidCtaCard()}
                        </div>
                      );
                    }
                    return cardEl;
                  })}

                  {filteredEvents.length < 4 && renderMidCtaCard()}
                </div>
              )}
            </section>

            {/* Guide Section */}
            <section
              id="guide-section"
              className="border-t border-[#E5DFD3] bg-[#F6F2E9] py-12"
            >
              <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
                <div className="mb-8 max-w-2xl">
                  <h2
                    style={{ color: theme.headingTextColor }}
                    className="text-2xl font-bold"
                  >
                    {texts.guideTitle}
                  </h2>
                  <p
                    style={{ color: theme.mutedTextColor }}
                    className="mt-2 text-sm leading-relaxed"
                  >
                    {texts.guideSubtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  <div
                    style={{ backgroundColor: theme.cardBgColor }}
                    className="rounded-xl border border-[#DFD8C8] p-6"
                  >
                    <p
                      style={{ color: theme.secondaryColor }}
                      className="mb-2 text-xs font-semibold tabular-nums"
                    >
                      {texts.guideStep1Kicker}
                    </p>
                    <h3
                      style={{ color: theme.headingTextColor }}
                      className="mb-2 text-lg font-bold"
                    >
                      {texts.guideStep1Title}
                    </h3>
                    <p
                      style={{ color: theme.mutedTextColor }}
                      className="text-sm leading-relaxed"
                    >
                      {texts.guideStep1Desc}
                    </p>
                  </div>

                  <div
                    style={{ backgroundColor: theme.cardBgColor }}
                    className="rounded-xl border border-[#DFD8C8] p-6"
                  >
                    <p
                      style={{ color: theme.secondaryColor }}
                      className="mb-2 text-xs font-semibold tabular-nums"
                    >
                      {texts.guideStep2Kicker}
                    </p>
                    <h3
                      style={{ color: theme.headingTextColor }}
                      className="mb-2 text-lg font-bold"
                    >
                      {texts.guideStep2Title}
                    </h3>
                    <p
                      style={{ color: theme.mutedTextColor }}
                      className="text-sm leading-relaxed"
                    >
                      {texts.guideStep2Desc}
                    </p>
                  </div>

                  <div
                    style={{ backgroundColor: theme.cardBgColor }}
                    className="rounded-xl border border-[#DFD8C8] p-6"
                  >
                    <p
                      style={{ color: theme.secondaryColor }}
                      className="mb-2 text-xs font-semibold tabular-nums"
                    >
                      {texts.guideStep3Kicker}
                    </p>
                    <h3
                      style={{ color: theme.headingTextColor }}
                      className="mb-2 text-lg font-bold"
                    >
                      {texts.guideStep3Title}
                    </h3>
                    <p
                      style={{ color: theme.mutedTextColor }}
                      className="text-sm leading-relaxed"
                    >
                      {texts.guideStep3Desc}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* 100% Customizable Bengali Footer (Zero Admin links) */}
      <footer
        style={{ backgroundColor: theme.footerBgColor }}
        className="border-t border-[#E5DFD3] py-8"
      >
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p
              style={{ color: theme.primaryColor }}
              className="text-lg font-bold"
            >
              {texts.footerBrand}
            </p>
            <p style={{ color: theme.mutedTextColor }} className="mt-0.5 text-xs">
              {texts.footerAbout} · {texts.footerContact}
            </p>
            <p style={{ color: theme.mutedTextColor }} className="mt-1 text-[11px]">
              {texts.copyrightText}
            </p>
          </div>
          <div
            style={{ color: theme.bodyTextColor }}
            className="flex flex-wrap items-center gap-5 text-xs font-medium"
          >
            <button
              type="button"
              onClick={() => navigateToSection('search-section')}
              className="hover:underline"
            >
              {texts.footerFindLink}
            </button>
            <button
              type="button"
              onClick={openShareModal}
              className="hover:underline"
            >
              {texts.footerShareLink}
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('guide-section')}
              className="hover:underline"
            >
              {texts.footerGuideLink}
            </button>
          </div>
        </div>
      </footer>

      {/* Detail Modal */}
      <MahfilDetailModal
        event={selectedEvent}
        settings={siteSettings}
        onClose={() => setSelectedEvent(null)}
        onReport={(event) => setReportingEvent(event)}
        onRequestCorrection={(event) => setCorrectingEvent(event)}
        onToast={(msg) => setToastMessage(msg)}
      />

      {/* User Report Submission Modal */}
      <ReportModal
        event={reportingEvent}
        autoHideThreshold={moderation.autoHideReportThreshold}
        onClose={() => setReportingEvent(null)}
        onSuccess={(msg) => setToastMessage(msg)}
      />

      {/* Correction Request Modal */}
      <CorrectionModal
        event={correctingEvent}
        onClose={() => setCorrectingEvent(null)}
        onSuccess={(msg) => setToastMessage(msg)}
      />

      {/* Share Mahfil Form Modal */}
      <ShareMahfilModal
        isOpen={shareModalOpen}
        onClose={() => {
          setShareModalOpen(false);
          setEditingEvent(null);
        }}
        onSubmit={(newEvent, posterBlob, originalFilename, prevStorage) => {
          return handleCreateMahfil(newEvent, posterBlob, originalFilename, prevStorage);
        }}
        initialDistrict={filterDistrict}
        initialUpazila={filterUpazila}
        initialUnion={filterUnion}
        editingEvent={editingEvent}
        existingEvents={events}
        postApprovalMode={moderation.postApprovalMode}
        settings={siteSettings}
      />

      {/* Success Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          style={{ backgroundColor: theme.primaryColor }}
          className="fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-3 rounded-xl border border-white/15 px-4 py-3.5 text-sm font-medium text-white shadow-xl"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#FDE68A]" aria-hidden="true" />
          <p className="flex-1 leading-snug">{toastMessage}</p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="বার্তা বন্ধ করুন"
            className="shrink-0 rounded-full p-1 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

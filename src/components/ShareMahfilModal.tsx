import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  ScanText,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DaySchedule,
  MahfilCategory,
  MahfilEvent,
  MahfilStatus,
  SiteSettings,
  Speaker,
  TabarrukStatus,
} from '../types/mahfil';
import {
  formatBengaliDate,
  getLocalDateISO,
  isPotentialDuplicateEvent,
  toBengaliDigits,
} from '../utils/bengali';
import { usePosterAutoFill } from '../hooks/usePosterAutoFill';
import { compressImageSafely, isSupportedImageFile } from '../utils/imageCompressor';
import { NormalizedPosterResult } from '../utils/posterExtractor';
import { ErrorBoundary } from './ErrorBoundary';
import { LocationSelector } from './LocationSelector';

interface ShareMahfilModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    event: MahfilEvent,
    posterBlob?: Blob | File,
    originalFilename?: string,
    previousStoragePathToCleanup?: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  initialDistrict?: string;
  initialUpazila?: string;
  initialUnion?: string;
  editingEvent?: MahfilEvent | null;
  existingEvents?: MahfilEvent[];
  postApprovalMode?: boolean;
  settings?: SiteSettings;
}

const TIME_PRESETS = [
  'বাদ যোহর (দুপুর ২:০০)',
  'বাদ আসর (বিকাল ৪:৩০)',
  'বাদ মাগরিব (সন্ধ্যা ৫:৪৫)',
  'বাদ এশা (রাত ৭:৩০)',
];

const ROLE_SUGGESTIONS = [
  'প্রধান বক্তা',
  'প্রধান মুফাসসির',
  'প্রধান অতিথি',
  'বিশেষ অতিথি',
  'বিশেষ বক্তা',
  'সভাপতিত্বে',
  'কুরআন তিলাওয়াত',
];

const MAHFIL_CATEGORIES: MahfilCategory[] = [
  'বার্ষিক তাফসিরুল কুরআন মাহফিল',
  'ওয়াজ ও দোয়ার মাহফিল',
  'ইসলামি সম্মেলন',
  'ইসালে সাওয়াব মাহফিল',
  'মাসিক/সাপ্তাহিক মাহফিল',
  'অন্যান্য',
];

const MAHFIL_STATUSES: { value: MahfilStatus; label: string }[] = [
  { value: 'normal', label: 'স্বাভাবিক (নির্ধারিত সময়)' },
  { value: 'ongoing', label: 'চলমান' },
  { value: 'time_changed', label: 'সময় পরিবর্তন হয়েছে' },
  { value: 'postponed', label: 'স্থগিত' },
];

interface FormErrors {
  district?: string;
  upazila?: string;
  title?: string;
  venue?: string;
  startDate?: string;
  startTime?: string;
  speakers?: string;
  poster?: string;
  mapUrl?: string;
  submit?: string;
}

function addDaysToIso(iso: string, offset: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function ShareMahfilModal({
  isOpen,
  onClose,
  onSubmit,
  initialDistrict = '',
  initialUpazila = '',
  initialUnion = '',
  editingEvent = null,
  existingEvents = [],
  postApprovalMode = false,
  settings,
}: ShareMahfilModalProps) {
  const [district, setDistrict] = useState(initialDistrict || '');
  const [upazila, setUpazila] = useState(initialUpazila || '');
  const [union, setUnion] = useState(initialUnion || '');
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [category, setCategory] = useState<MahfilCategory>('বার্ষিক তাফসিরুল কুরআন মাহফিল');
  const [status, setStatus] = useState<MahfilStatus>('normal');
  const [startDate, setStartDate] = useState(getLocalDateISO(0));
  const [startTime, setStartTime] = useState('বাদ আসর (বিকাল ৪:৩০)');
  const [durationDays, setDurationDays] = useState(1);
  const [speakers, setSpeakers] = useState<Speaker[]>([
    { id: 'sp-init-1', name: '', role: 'প্রধান বক্তা' },
  ]);

  // Multi-day per-day schedules
  const [useMultiDaySchedules, setUseMultiDaySchedules] = useState(false);
  const [daySchedules, setDaySchedules] = useState<DaySchedule[]>([]);

  const [tabarrukStatus, setTabarrukStatus] = useState<TabarrukStatus>('unspecified');
  const [tabarrukNote, setTabarrukNote] = useState('');

  // Safe file & preview management
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [organizerInfo, setOrganizerInfo] = useState('');
  const [organizerPhone, setOrganizerPhone] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [travelNote, setTravelNote] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingAutoExtractRef = useRef(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const todayStr = getLocalDateISO(0);

  const applyNormalizedExtraction = useCallback((normalized: NormalizedPosterResult) => {
    if (normalized.district) {
      setDistrict(normalized.district);
      setUpazila(normalized.upazila || '');
      setUnion(normalized.union || '');
    }
    if (normalized.category) setCategory(normalized.category);
    if (normalized.status) setStatus(normalized.status);
    if (normalized.title) setTitle(normalized.title);
    if (normalized.venue) setVenue(normalized.venue);
    if (normalized.startDate) setStartDate(normalized.startDate);
    if (normalized.durationDays) setDurationDays(normalized.durationDays);
    if (normalized.startTime) setStartTime(normalized.startTime);
    if (normalized.tabarrukStatus) {
      setTabarrukStatus(normalized.tabarrukStatus);
      if (normalized.tabarrukStatus === 'yes' && normalized.tabarrukNote) {
        setTabarrukNote(normalized.tabarrukNote);
      }
    }
    if (normalized.speakers && normalized.speakers.length > 0) {
      setSpeakers(normalized.speakers);
    }
    if (normalized.organizerPhone) setOrganizerPhone(normalized.organizerPhone);
    if (normalized.mapUrl) setMapUrl(normalized.mapUrl);
    if (normalized.travelNote) setTravelNote(normalized.travelNote);
    if (normalized.organizerInfo) setOrganizerInfo(normalized.organizerInfo);

    setErrors((prev) => ({
      ...prev,
      district: normalized.district ? undefined : prev.district,
      upazila: normalized.upazila ? undefined : prev.upazila,
      title: normalized.title ? undefined : prev.title,
      venue: normalized.venue ? undefined : prev.venue,
      startDate: normalized.startDate ? undefined : prev.startDate,
      startTime: normalized.startTime ? undefined : prev.startTime,
      speakers: normalized.speakers?.length ? undefined : prev.speakers,
      mapUrl: normalized.mapUrl ? undefined : prev.mapUrl,
    }));

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const {
    isExtracting: isExtractingPoster,
    progressStep: extractionStep,
    progressMessage: extractionProgressMessage,
    feedback: extractionFeedback,
    extractFromFile,
    resetFeedback: resetPosterAutoFill,
  } = usePosterAutoFill({
    onSuccess: applyNormalizedExtraction,
  });

  // Initialize/reset form data
  useEffect(() => {
    if (isOpen) {
      if (editingEvent) {
        setDistrict(editingEvent.district || '');
        setUpazila(editingEvent.upazila || '');
        setUnion(editingEvent.union || '');
        setTitle(editingEvent.title || '');
        setVenue(editingEvent.venue || '');
        setCategory(editingEvent.category || 'বার্ষিক তাফসিরুল কুরআন মাহফিল');
        setStatus(editingEvent.status || 'normal');
        setStartDate(editingEvent.startDate || getLocalDateISO(0));
        setStartTime(editingEvent.startTime || 'বাদ আসর (বিকাল ৪:৩০)');
        setDurationDays(editingEvent.durationDays || 1);
        setSpeakers(
          editingEvent.speakers && editingEvent.speakers.length > 0
            ? editingEvent.speakers
            : [{ id: 'sp-init-1', name: '', role: 'প্রধান বক্তা' }]
        );
        if (editingEvent.daySchedules && editingEvent.daySchedules.length > 0) {
          setUseMultiDaySchedules(true);
          setDaySchedules(editingEvent.daySchedules);
        } else {
          setUseMultiDaySchedules(false);
          setDaySchedules([]);
        }
        setTabarrukStatus(editingEvent.tabarrukStatus || 'unspecified');
        setTabarrukNote(editingEvent.tabarrukNote || '');
        setPreviewUrl(editingEvent.posterUrl || null);
        setSelectedFile(null);
        setOrganizerInfo(editingEvent.organizerInfo || '');
        setOrganizerPhone(editingEvent.organizerPhone || '');
        setMapUrl(editingEvent.mapUrl || '');
        setTravelNote(editingEvent.travelNote || '');
      } else {
        setDistrict(initialDistrict || '');
        setUpazila(initialUpazila || '');
        setUnion(initialUnion || '');
        setTitle('');
        setVenue('');
        setCategory('বার্ষিক তাফসিরুল কুরআন মাহফিল');
        setStatus('normal');
        setStartDate(getLocalDateISO(0));
        setStartTime('বাদ আসর (বিকাল ৪:৩০)');
        setDurationDays(1);
        setSpeakers([{ id: 'sp-init-1', name: '', role: 'প্রধান বক্তা' }]);
        setUseMultiDaySchedules(false);
        setDaySchedules([]);
        setTabarrukStatus('unspecified');
        setTabarrukNote('');
        setPreviewUrl(null);
        setSelectedFile(null);
        setOrganizerInfo('');
        setOrganizerPhone('');
        setMapUrl('');
        setTravelNote('');
      }
      setIsSubmitting(false);
      resetPosterAutoFill();
      pendingAutoExtractRef.current = false;
      setUploadStatus('');
      setErrors({});
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    } else {
      resetPosterAutoFill();
    }
  }, [isOpen, initialDistrict, initialUpazila, initialUnion, editingEvent, resetPosterAutoFill]);

  // Sync daySchedules length when durationDays changes and toggle is enabled
  useEffect(() => {
    if (durationDays <= 1) {
      setUseMultiDaySchedules(false);
      return;
    }
    if (useMultiDaySchedules) {
      setDaySchedules((prev) => {
        const next: DaySchedule[] = [];
        for (let i = 0; i < durationDays; i++) {
          const existing = prev[i];
          next.push({
            dayNumber: i + 1,
            date: addDaysToIso(startDate, i),
            time: existing?.time || startTime,
            speakers:
              existing?.speakers && existing.speakers.length > 0
                ? existing.speakers
                : [{ id: `day-${i + 1}-sp-1`, name: '', role: 'প্রধান বক্তা' }],
          });
        }
        return next;
      });
    }
  }, [durationDays, useMultiDaySchedules, startDate, startTime]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(previewUrl);
        } catch {
          // Ignore
        }
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isSubmitting, onClose]);

  const potentialDuplicate = useMemo(() => {
    if (editingEvent || !existingEvents.length) return null;
    if (!title.trim() && !venue.trim()) return null;
    return isPotentialDuplicateEvent(
      {
        id: 'new',
        title,
        startDate,
        district,
        upazila,
        venue,
      },
      existingEvents
    );
  }, [editingEvent, existingEvents, title, venue, startDate, district, upazila]);

  if (!isOpen) return null;

  const handleAddSpeaker = () => {
    setSpeakers((prev) => [
      ...prev,
      { id: `sp-${Date.now()}-${prev.length}`, name: '', role: 'বিশেষ বক্তা' },
    ]);
  };

  const handleRemoveSpeaker = (id: string) => {
    if (speakers.length <= 1) return;
    setSpeakers((prev) => prev.filter((sp) => sp.id !== id));
  };

  const handleSpeakerChange = (id: string, field: 'name' | 'role', value: string) => {
    setSpeakers((prev) =>
      prev.map((sp) => (sp.id === id ? { ...sp, [field]: value } : sp))
    );
    if (errors.speakers) {
      setErrors((prev) => ({ ...prev, speakers: undefined }));
    }
  };

  const handleDayScheduleChange = (dayIndex: number, field: 'time' | 'speakerName', value: string) => {
    setDaySchedules((prev) =>
      prev.map((day, idx) => {
        if (idx !== dayIndex) return day;
        if (field === 'time') return { ...day, time: value };
        const firstSp = day.speakers?.[0] || {
          id: `day-${day.dayNumber}-sp-1`,
          name: '',
          role: 'প্রধান বক্তা',
        };
        return {
          ...day,
          speakers: [{ ...firstSp, name: value }, ...(day.speakers?.slice(1) || [])],
        };
      })
    );
  };

  const handleExtractFromPoster = async (fileOverride?: File) => {
    const targetFile = fileOverride || selectedFile;
    if (isExtractingPoster || isSubmitting) return;

    if (!targetFile) {
      setErrors((prev) => ({
        ...prev,
        poster: 'অনুগ্রহ করে প্রথমে একটি পোস্টারের ছবি নির্বাচন করুন।',
      }));
      await extractFromFile(null);
      return;
    }

    setErrors((prev) => ({ ...prev, poster: undefined }));
    await extractFromFile(targetFile);
  };

  const handlePosterFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      pendingAutoExtractRef.current = false;
      return;
    }

    setErrors((prev) => ({ ...prev, poster: undefined }));
    resetPosterAutoFill();

    try {
      if (!isSupportedImageFile(file)) {
        pendingAutoExtractRef.current = false;
        setErrors((prev) => ({
          ...prev,
          poster: 'অনুগ্রহ করে JPG, PNG অথবা WEBP ফরম্যাটের ছবি নির্বাচন করুন।',
        }));
        return;
      }

      if (file.size > 15 * 1024 * 1024) {
        pendingAutoExtractRef.current = false;
        setErrors((prev) => ({
          ...prev,
          poster: 'ছবির সাইজ ১৫ মেগাবাইটের বেশি হতে পারবে না।',
        }));
        return;
      }

      if (previewUrl && previewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(previewUrl);
        } catch {
          // Ignore
        }
      }

      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl(objectUrl);
      setSelectedFile(file);

      if (pendingAutoExtractRef.current) {
        pendingAutoExtractRef.current = false;
        void handleExtractFromPoster(file);
      }
    } catch (err) {
      pendingAutoExtractRef.current = false;
      setErrors((prev) => ({
        ...prev,
        poster: err instanceof Error ? err.message : 'ছবি লোড করতে সমস্যা হয়েছে।',
      }));
    } finally {
      if (e.target) {
        e.target.value = '';
      }
    }
  };

  const handleRemovePoster = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(previewUrl);
      } catch {
        // Ignore
      }
    }
    setPreviewUrl(null);
    setSelectedFile(null);
    resetPosterAutoFill();
    pendingAutoExtractRef.current = false;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const nextErrors: FormErrors = {};

    if (!district?.trim()) {
      nextErrors.district = 'অনুগ্রহ করে জেলা নির্বাচন করুন।';
    }
    if (!upazila?.trim()) {
      nextErrors.upazila = 'অনুগ্রহ করে উপজেলা বা থানা নির্বাচন করুন।';
    }
    if (!title?.trim()) {
      nextErrors.title = 'মাহফিলের শিরোনাম বা উপলক্ষ লিখুন।';
    }
    if (!venue?.trim()) {
      nextErrors.venue = 'মসজিদ, মাদরাসা বা স্থানের নাম লিখুন।';
    }
    if (!startDate) {
      nextErrors.startDate = 'শুরুর তারিখ নির্বাচন করুন।';
    } else if (!editingEvent && startDate < todayStr) {
      nextErrors.startDate = 'অতীতের কোনো তারিখ দিয়ে মাহফিল প্রকাশ করা যাবে না।';
    }
    if (!startTime?.trim()) {
      nextErrors.startTime = 'মাহফিলের সময় উল্লেখ করুন।';
    }

    const validSpeakers = (speakers || [])
      .map((sp) => ({
        ...sp,
        name: (sp?.name || '').trim(),
        role: (sp?.role || '').trim(),
      }))
      .filter((sp) => sp.name.length > 0);

    if (validSpeakers.length === 0) {
      nextErrors.speakers = 'কমপক্ষে একজন আমন্ত্রিত বক্তা বা আলেমের নাম লিখুন।';
    }

    const trimmedMapUrl = mapUrl.trim();
    if (trimmedMapUrl && !/^https?:\/\//i.test(trimmedMapUrl)) {
      nextErrors.mapUrl = 'সঠিক গুগল ম্যাপস লিংক দিন (https:// বা http:// দিয়ে শুরু)।';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      return;
    }

    setIsSubmitting(true);
    setUploadStatus('মাহফিলের তথ্য প্রস্তুত হচ্ছে...');

    try {
      let finalPosterBlob: Blob | File | undefined = undefined;

      if (selectedFile) {
        setUploadStatus('পোস্টার অপটিমাইজ ও কম্প্রেস করা হচ্ছে...');
        try {
          const compressed = await compressImageSafely(selectedFile, 1000, 0.78);
          finalPosterBlob = compressed?.blob || selectedFile;
        } catch (compressionErr) {
          console.warn('Image compression fallback:', compressionErr);
          finalPosterBlob = selectedFile;
        }
      }

      setUploadStatus('ফায়ারস্টোর ডাটাবেজে সংরক্ষণ হচ্ছে...');

      const keepExistingPoster = Boolean(!selectedFile && previewUrl && editingEvent?.posterUrl);
      const cleanedDaySchedules =
        durationDays > 1 && useMultiDaySchedules
          ? daySchedules.map((d) => ({
              ...d,
              speakers: (d.speakers || []).filter((s) => s.name.trim().length > 0),
            }))
          : undefined;

      const eventToSave: MahfilEvent = {
        id: editingEvent
          ? editingEvent.id
          : `mahfil-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim(),
        district: district.trim(),
        upazila: upazila.trim(),
        union: union?.trim() || undefined,
        venue: venue.trim(),
        category,
        status,
        startDate,
        startTime: startTime.trim(),
        durationDays: Number(durationDays) || 1,
        speakers: validSpeakers,
        daySchedules: cleanedDaySchedules,
        tabarrukStatus,
        tabarrukNote: tabarrukStatus === 'yes' ? tabarrukNote.trim() : undefined,
        isFeatured: editingEvent ? Boolean(editingEvent.isFeatured) : false,
        posterUrl: keepExistingPoster ? editingEvent?.posterUrl : undefined,
        posterStoragePath: keepExistingPoster ? editingEvent?.posterStoragePath : undefined,
        organizerInfo: organizerInfo?.trim() || undefined,
        organizerPhone: organizerPhone?.trim() || undefined,
        mapUrl: trimmedMapUrl || undefined,
        travelNote: travelNote.trim() || undefined,
        approvalStatus: editingEvent
          ? editingEvent.approvalStatus || 'approved'
          : postApprovalMode
            ? 'pending'
            : 'approved',
        reportCount: editingEvent ? editingEvent.reportCount || 0 : 0,
        createdAt: editingEvent ? editingEvent.createdAt : new Date().toISOString(),
      };

      const prevStorageToClean =
        editingEvent && (selectedFile || !previewUrl) ? editingEvent.posterStoragePath : undefined;

      const res = await onSubmit(
        eventToSave,
        finalPosterBlob,
        selectedFile?.name,
        prevStorageToClean
      );

      if (res && !res.ok) {
        setIsSubmitting(false);
        setUploadStatus('');
        setErrors((prev) => ({
          ...prev,
          submit: res.error || 'মাহফিল প্রকাশ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
        }));
      } else {
        setIsSubmitting(false);
        setUploadStatus('');
      }
    } catch (err) {
      setIsSubmitting(false);
      setUploadStatus('');
      setErrors((prev) => ({
        ...prev,
        submit: err instanceof Error ? err.message : 'মাহফিল প্রকাশ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
      }));
    }
  };

  return (
    <ErrorBoundary fallbackTitle="মাহফিল শেয়ার উইন্ডোতে সমস্যা হয়েছে">
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-3 sm:p-4 backdrop-blur-[2px]"
        onClick={() => !isSubmitting && onClose()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-mahfil-heading"
      >
        <form
          onSubmit={handleSubmit}
          className="relative flex h-full max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#DFD8C8] bg-[#FBF9F5] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
          noValidate
        >
          {/* 1. PINNED MODAL HEADER */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#E5DFD3] bg-white px-5 py-4 sm:px-7">
            <div>
              <h2
                id="share-mahfil-heading"
                className="text-lg font-bold text-[#1C1917] sm:text-xl"
              >
                {editingEvent
                  ? 'মাহফিলের তথ্য সম্পাদনা করুন'
                  : settings?.texts?.shareModalTitle || 'নিজের এলাকার মাহফিল শেয়ার করুন'}
              </h2>
              <p className="mt-0.5 text-xs text-[#78716C]">
                {settings?.texts?.shareModalSubtitle ||
                  'মসজিদ, মাদরাসা বা এলাকার মাহফিলের সঠিক তথ্য দিয়ে দেশজুড়ে সবাইকে জানার সুযোগ করে দিন।'}
              </p>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="ফরমেট বন্ধ করুন"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5DFD3] bg-[#FBF9F5] text-[#44403C] shadow-sm transition-all duration-200 hover:bg-[#F3EFE6] active:scale-95 disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* 2. SCROLLABLE BODY */}
          <div
            ref={scrollContainerRef}
            className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 space-y-6"
          >
            {potentialDuplicate && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#B45309]/40 bg-[#FEF3C7]/60 p-3.5 text-xs text-[#78350F]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                <div>
                  <p className="font-bold">সম্ভাব্য ডুপ্লিকেট মাহফিলের সতর্কতা</p>
                  <p className="mt-0.5">
                    একই তারিখ ও এলাকায় “{potentialDuplicate.title}” ({potentialDuplicate.venue}) ইতোমধ্যে যুক্ত করা হয়েছে। অনুগ্রহ করে নিশ্চিত হয়ে প্রকাশ করুন।
                  </p>
                </div>
              </div>
            )}

            {/* পোস্টার দিয়ে দ্রুত স্বয়ংক্রিয় পূরণ অথবা হাতে পূরণ ব্যানার */}
            <div className="rounded-2xl border border-[#114B36]/20 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#114B36]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>পোস্টার থেকে স্বয়ংক্রিয় তথ্য পূরণ</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#57534E]">
                    মাহফিলের পোস্টার আপলোড করলে এলাকা, শিরোনাম, তারিখ, সময় ও বক্তাদের নাম স্বয়ংক্রিয়ভাবে পূরণ হবে—অথবা নিচে সরাসরি হাতে লিখে পূরণ করুন।
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isSubmitting || isExtractingPoster}
                  onClick={() => {
                    if (selectedFile) {
                      void handleExtractFromPoster();
                    } else {
                      pendingAutoExtractRef.current = true;
                      fileInputRef.current?.click();
                    }
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#114B36] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0E3F2D] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {isExtractingPoster ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{extractionProgressMessage || 'পোস্টার বিশ্লেষণ করা হচ্ছে...'}</span>
                    </>
                  ) : (
                    <>
                      <ScanText className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {selectedFile
                          ? 'পোস্টার থেকে তথ্য স্বয়ংক্রিয়ভাবে পূরণ করুন'
                          : 'পোস্টার আপলোড করে স্বয়ংক্রিয় পূরণ করুন'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {isExtractingPoster && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-3.5 rounded-xl border border-[#114B36]/20 bg-[#114B36]/[0.04] p-3 text-xs"
                >
                  <div className="flex items-center gap-2 font-semibold text-[#114B36]">
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                    <span>{extractionProgressMessage || 'ছবি প্রস্তুত করা হচ্ছে...'}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                    {[
                      { key: 'preparing', label: '১. ছবি প্রস্তুত' },
                      { key: 'analyzing', label: '২. পোস্টার বিশ্লেষণ' },
                      { key: 'filling', label: '৩. ফরম পূরণ' },
                    ].map((step, idx) => {
                      const order = { preparing: 0, analyzing: 1, filling: 2 };
                      const currentIdx = extractionStep ? order[extractionStep] : 0;
                      const isDone = idx < currentIdx;
                      const isActive = idx === currentIdx;
                      return (
                        <div
                          key={step.key}
                          className={`rounded-lg px-2 py-1.5 font-medium transition-colors ${
                            isActive
                              ? 'bg-[#114B36] text-white'
                              : isDone
                                ? 'bg-[#114B36]/15 text-[#114B36]'
                                : 'bg-white/80 text-[#78716C]'
                          }`}
                        >
                          {step.label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {extractionFeedback && extractionFeedback.type === 'success' && (
                <div
                  role="status"
                  className="mt-3.5 rounded-xl border border-[#114B36]/25 bg-[#114B36]/[0.05] p-3.5 text-xs text-[#1C1917]"
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#114B36]" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-bold text-[#114B36]">
                        {extractionFeedback.filledLabels.length > 0
                          ? `পোস্টার থেকে পূরণ হয়েছে: ${extractionFeedback.filledLabels.join(' · ')}`
                          : 'পোস্টার পড়া সম্পন্ন হয়েছে'}
                      </p>
                      {extractionFeedback.warnings.length > 0 ? (
                        <p className="text-[#57534E]">
                          <strong>প্রকাশের আগে যাচাই করুন:</strong>{' '}
                          {extractionFeedback.warnings.join(' ')}
                        </p>
                      ) : (
                        <p className="text-[#57534E]">
                          সব তথ্য ঠিক আছে কিনা একবার দেখে “মাহফিল প্রকাশ করুন” বাটনে ক্লিক করুন।
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {extractionFeedback && extractionFeedback.type === 'error' && (
                <div
                  role="alert"
                  className="mt-3.5 flex items-start gap-2 rounded-xl border border-[#991B1B]/25 bg-[#FEF2F2] p-3 text-xs font-medium text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <p>{extractionFeedback.errorMessage}</p>
                    {extractionFeedback.debugDetail && (
                      <p className="text-[11px] font-normal text-[#991B1B]/80 break-all">
                        Debug: {extractionFeedback.debugDetail}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ১. এলাকা নির্বাচন */}
            <section className="space-y-3 border-b border-[#E8E2D6] pb-6">
              <h3 className="text-base font-semibold text-[#114B36]">
                ১. এলাকা নির্বাচন করুন (৬৪ জেলা ও সকল উপজেলা)
              </h3>
              <LocationSelector
                mode="form"
                idPrefix="share"
                district={district}
                upazila={upazila}
                union={union}
                onDistrictChange={(val) => {
                  setDistrict(val);
                  if (errors.district) setErrors((p) => ({ ...p, district: undefined }));
                }}
                onUpazilaChange={(val) => {
                  setUpazila(val);
                  if (errors.upazila) setErrors((p) => ({ ...p, upazila: undefined }));
                }}
                onUnionChange={setUnion}
                districtError={errors.district}
                upazilaError={errors.upazila}
              />
            </section>

            {/* ২. মাহফিল ও স্থানের বিবরণ */}
            <section className="space-y-4 border-b border-[#E8E2D6] pb-6">
              <h3 className="text-base font-semibold text-[#114B36]">
                ২. মাহফিলের বিবরণ, ধরন ও স্থান
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="mahfil-category" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    মাহফিলের ক্যাটাগরি
                  </label>
                  <select
                    id="mahfil-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MahfilCategory)}
                    className="min-h-[44px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                  >
                    {MAHFIL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="mahfil-status" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    মাহফিলের অবস্থা
                  </label>
                  <select
                    id="mahfil-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MahfilStatus)}
                    className="min-h-[44px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                  >
                    {MAHFIL_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="mahfil-title" className="mb-1.5 block text-sm font-medium text-[#292524]">
                  মাহফিলের শিরোনাম / উপলক্ষ <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="mahfil-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
                  }}
                  placeholder="যেমন: বার্ষিক ওয়াজ ও দোয়ার মাহফিল / তাফসিরুল কুরআন মাহফিল"
                  className={`min-h-[44px] w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] ${
                    errors.title ? 'border-[#991B1B]' : 'border-[#D6D0C4]'
                  }`}
                />
                {errors.title && (
                  <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
                    {errors.title}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="mahfil-venue" className="mb-1.5 block text-sm font-medium text-[#292524]">
                  স্থান / মসজিদ বা মাদরাসার নাম <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="mahfil-venue"
                  type="text"
                  value={venue}
                  onChange={(e) => {
                    setVenue(e.target.value);
                    if (errors.venue) setErrors((p) => ({ ...p, venue: undefined }));
                  }}
                  placeholder="যেমন: কেন্দ্রীয় জামে মসজিদ মাঠ / দারুল উলুম মাদ্রাসা ময়দান"
                  className={`min-h-[44px] w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] ${
                    errors.venue ? 'border-[#991B1B]' : 'border-[#D6D0C4]'
                  }`}
                />
                {errors.venue && (
                  <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
                    {errors.venue}
                  </p>
                )}
              </div>

              {/* তারিখ, ব্যাপ্তি ও সময় */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="mahfil-date" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    শুরুর তারিখ <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="mahfil-date"
                    type="date"
                    min={editingEvent ? undefined : todayStr}
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (errors.startDate) setErrors((p) => ({ ...p, startDate: undefined }));
                    }}
                    className={`min-h-[44px] w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] ${
                      errors.startDate ? 'border-[#991B1B]' : 'border-[#D6D0C4]'
                    }`}
                  />
                  {startDate && (
                    <p className="mt-1 text-xs text-[#57534E] tabular-nums">
                      {formatBengaliDate(startDate)}
                    </p>
                  )}
                  {errors.startDate && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
                      {errors.startDate}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="mahfil-duration" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    কত দিনব্যাপী
                  </label>
                  <select
                    id="mahfil-duration"
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                  >
                    {[1, 2, 3, 4, 5, 7].map((day) => (
                      <option key={day} value={day}>
                        {toBengaliDigits(day)} দিনব্যাপী
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="mahfil-time" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    সময় <span className="text-[#991B1B]">*</span>
                  </label>
                  <input
                    id="mahfil-time"
                    type="text"
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      if (errors.startTime) setErrors((p) => ({ ...p, startTime: undefined }));
                    }}
                    placeholder="যেমন: বাদ আসর (বিকাল ৪:৩০)"
                    className={`min-h-[44px] w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] ${
                      errors.startTime ? 'border-[#991B1B]' : 'border-[#D6D0C4]'
                    }`}
                  />
                  {errors.startTime && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
                      {errors.startTime}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs text-[#78716C]">দ্রুত সময় নির্বাচন:</span>
                {TIME_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setStartTime(preset);
                      if (errors.startTime) setErrors((p) => ({ ...p, startTime: undefined }));
                    }}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-sm transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 ${
                      startTime === preset
                        ? 'border-[#114B36] bg-[#114B36] text-white'
                        : 'border-[#E2DDD2] bg-[#FBF9F5] text-[#44403C] hover:border-[#114B36]/40 hover:bg-[#114B36]/[0.05]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {/* Multi-Day Schedule Option */}
              {durationDays > 1 && (
                <div className="rounded-xl border border-[#DFD8C8] bg-white p-4 space-y-3">
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[#114B36]">
                    <input
                      type="checkbox"
                      checked={useMultiDaySchedules}
                      onChange={(e) => setUseMultiDaySchedules(e.target.checked)}
                      className="h-4 w-4 rounded text-[#114B36] focus:ring-[#114B36]"
                    />
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    <span>প্রতিদিনের আলাদা সময়সূচি ও প্রধান বক্তা যুক্ত করুন (ঐচ্ছিক)</span>
                  </label>

                  {useMultiDaySchedules && (
                    <div className="space-y-2.5 pt-2">
                      {daySchedules.map((dayItem, idx) => (
                        <div
                          key={dayItem.dayNumber}
                          className="grid grid-cols-1 gap-2 rounded-lg border border-[#EFEAE0] bg-[#FAF8F4] p-3 sm:grid-cols-12 sm:items-center"
                        >
                          <div className="sm:col-span-3 text-xs font-bold text-[#1C1917]">
                            {toBengaliDigits(dayItem.dayNumber)}ম দিন ({formatBengaliDate(dayItem.date)})
                          </div>
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              value={dayItem.time}
                              onChange={(e) => handleDayScheduleChange(idx, 'time', e.target.value)}
                              placeholder="সময় (যেমন: বাদ মাগরিব)"
                              className="min-h-[38px] w-full rounded-lg border border-[#D6D0C4] bg-white px-2.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-5">
                            <input
                              type="text"
                              value={dayItem.speakers?.[0]?.name || ''}
                              onChange={(e) =>
                                handleDayScheduleChange(idx, 'speakerName', e.target.value)
                              }
                              placeholder="ঐ দিনের প্রধান বক্তা / আলোচকের নাম"
                              className="min-h-[38px] w-full rounded-lg border border-[#D6D0C4] bg-white px-2.5 text-xs"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* ৩. তবারক ব্যবস্থা */}
            <section className="space-y-3 border-b border-[#E8E2D6] pb-6">
              <h3 className="text-base font-semibold text-[#114B36]">
                ৩. তবারক ব্যবস্থা (খাবার বা মিষ্টি বিতরণ)
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { value: 'yes' as const, label: 'তবারকের ব্যবস্থা আছে' },
                  { value: 'no' as const, label: 'তবারকের ব্যবস্থা নেই' },
                  { value: 'unspecified' as const, label: 'নির্দিষ্ট নয়' },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3.5 transition-colors ${
                      tabarrukStatus === opt.value
                        ? 'border-[#114B36] bg-[#114B36]/5 font-semibold text-[#114B36]'
                        : 'border-[#D6D0C4] bg-white text-[#44403C]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tabarrukStatus"
                      checked={tabarrukStatus === opt.value}
                      onChange={() => setTabarrukStatus(opt.value)}
                      className="text-[#114B36] focus:ring-[#114B36]"
                    />
                    <span className="text-sm">{opt.label}</span>
                  </label>
                ))}
              </div>

              {tabarrukStatus === 'yes' && (
                <div>
                  <label htmlFor="tabarruk-note" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    তবারক সংক্রান্ত ছোট নোট (ঐচ্ছিক)
                  </label>
                  <input
                    id="tabarruk-note"
                    type="text"
                    value={tabarrukNote}
                    onChange={(e) => setTabarrukNote(e.target.value)}
                    placeholder="যেমন: সবার জন্য প্যাকেট তবারক / খিচুড়ি তবারক"
                    className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-sm text-[#1C1917]"
                  />
                </div>
              )}
            </section>

            {/* ৪. আমন্ত্রিত ওলামায়ে কেরাম */}
            <section className="space-y-3 border-b border-[#E8E2D6] pb-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[#114B36]">
                    ৪. আমন্ত্রিত ওলামায়ে কেরাম <span className="text-[#991B1B]">*</span>
                  </h3>
                  <p className="text-xs text-[#78716C]">
                    প্রধান বক্তা, বিশেষ অতিথি ও অন্যান্য আলোচকের নাম যুক্ত করুন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddSpeaker}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#114B36]/35 bg-[#114B36]/[0.05] px-4 py-1.5 text-xs font-semibold text-[#114B36] shadow-sm transition-all duration-200 hover:bg-[#114B36] hover:text-white active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>আরও বক্তা যোগ করুন</span>
                </button>
              </div>

              <div className="space-y-3">
                {speakers.map((speaker, idx) => (
                  <div
                    key={speaker.id}
                    className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E5DFD3] bg-white p-3 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="sm:col-span-6">
                      <label htmlFor={`speaker-name-${speaker.id}`} className="sr-only">
                        বক্তার নাম {toBengaliDigits(idx + 1)}
                      </label>
                      <input
                        id={`speaker-name-${speaker.id}`}
                        type="text"
                        value={speaker.name}
                        onChange={(e) => handleSpeakerChange(speaker.id, 'name', e.target.value)}
                        placeholder="বক্তার নাম (যেমন: মাওলানা / মুফতি...)"
                        className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label htmlFor={`speaker-role-${speaker.id}`} className="sr-only">
                        পদবি বা ভূমিকা
                      </label>
                      <select
                        id={`speaker-role-${speaker.id}`}
                        value={speaker.role}
                        onChange={(e) => handleSpeakerChange(speaker.id, 'role', e.target.value)}
                        className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                      >
                        {ROLE_SUGGESTIONS.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => handleRemoveSpeaker(speaker.id)}
                        disabled={speakers.length <= 1}
                        aria-label="বক্তা সরিয়ে ফেলুন"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5DFD3] bg-[#FBF9F5] text-[#78716C] shadow-sm transition-all duration-200 hover:border-[#991B1B]/40 hover:bg-[#FEF2F2] hover:text-[#991B1B] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {errors.speakers && (
                <p className="text-xs font-medium text-[#991B1B]" role="alert">
                  {errors.speakers}
                </p>
              )}
            </section>

            {/* ৫. নিরাপদ পোস্টার আপলোড ও যোগাযোগ */}
            <section className="space-y-4">
              <h3 className="text-base font-semibold text-[#114B36]">
                ৫. মাহফিলের পোস্টার, ম্যাপ ও যোগাযোগ <span className="text-xs font-normal text-[#78716C]">(ঐচ্ছিক)</span>
              </h3>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handlePosterFileSelect}
                disabled={isSubmitting}
                className="hidden"
                id="hidden-poster-file-input"
              />

              <div>
                <span className="mb-1.5 block text-sm font-medium text-[#292524]">
                  মাহফিলের পোস্টার (JPG, PNG বা WEBP)
                </span>
                {previewUrl ? (
                  <div className="rounded-xl border border-[#DFD8C8] bg-white p-4">
                    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                      <img
                        src={previewUrl}
                        alt="আপলোডকৃত মাহফিলের পোস্টার প্রিভিউ"
                        className="h-44 w-32 shrink-0 rounded-lg border border-[#E5DFD3] object-contain bg-[#FAF8F4] shadow-sm"
                      />
                      <div className="flex flex-1 flex-col justify-between self-stretch space-y-3">
                        <div>
                          <p className="text-sm font-semibold text-[#114B36]">
                            পোস্টার সফলভাবে নির্বাচন করা হয়েছে
                          </p>
                          <p className="mt-1 text-xs text-[#78716C] break-all">
                            {selectedFile
                              ? `ফাইল: ${selectedFile.name} (${toBengaliDigits(
                                  Math.round(selectedFile.size / 1024)
                                )} KB)`
                              : 'পূর্ববর্তী সংরক্ষিত পোস্টার'}
                          </p>
                          <p className="mt-1 text-xs text-[#57534E]">
                            মাহফিল প্রকাশের সময় ছবিটি স্বয়ংক্রিয়ভাবে অপটিমাইজ হয়ে সংরক্ষিত হবে।
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {selectedFile && (
                            <button
                              type="button"
                              onClick={() => void handleExtractFromPoster()}
                              disabled={isSubmitting || isExtractingPoster}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#114B36] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#0E3F2D] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              {isExtractingPoster ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  <span>{extractionProgressMessage || 'পোস্টার বিশ্লেষণ করা হচ্ছে...'}</span>
                                </>
                              ) : (
                                <>
                                  <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>পোস্টার থেকে তথ্য স্বয়ংক্রিয়ভাবে পূরণ করুন</span>
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isSubmitting || isExtractingPoster}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#114B36]/30 bg-[#114B36]/[0.06] px-4 py-1.5 text-xs font-semibold text-[#114B36] shadow-sm transition-all duration-200 hover:bg-[#114B36]/15 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>অন্য ছবি বাছাই করুন</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRemovePoster}
                            disabled={isSubmitting || isExtractingPoster}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#991B1B]/30 bg-[#FEF2F2]/60 px-4 py-1.5 text-xs font-medium text-[#991B1B] shadow-sm transition-all duration-200 hover:bg-[#FEF2F2] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>ছবি বাদ দিন</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting}
                    className="flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C7BFB0] bg-white px-5 py-7 text-center shadow-sm transition-all duration-200 hover:border-[#114B36] hover:bg-[#F7F4EC] active:scale-[0.99]"
                  >
                    <ImagePlus className="mb-2 h-8 w-8 text-[#114B36]" aria-hidden="true" />
                    <span className="text-sm font-medium text-[#1C1917]">
                      পোস্টারের ছবি নির্বাচন করতে এখানে ট্যাপ করুন
                    </span>
                    <span className="mt-1 text-xs text-[#78716C]">
                      মোবাইলে তোলা যেকোনো ছবি বা ডিজিটাল পোস্টার (JPG, PNG, WEBP)
                    </span>
                  </button>
                )}
                {errors.poster && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]" role="alert">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errors.poster}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="mahfil-phone" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    আয়োজক / স্বেচ্ছাসেবকের মোবাইল নম্বর (ঐচ্ছিক)
                  </label>
                  <input
                    id="mahfil-phone"
                    type="tel"
                    value={organizerPhone}
                    onChange={(e) => setOrganizerPhone(e.target.value)}
                    placeholder="যেমন: 017XXXXXXXX"
                    className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                  />
                </div>

                <div>
                  <label htmlFor="mahfil-map-url" className="mb-1.5 block text-sm font-medium text-[#292524]">
                    গুগল ম্যাপস লিংক (ঐচ্ছিক)
                  </label>
                  <input
                    id="mahfil-map-url"
                    type="url"
                    value={mapUrl}
                    onChange={(e) => {
                      setMapUrl(e.target.value);
                      if (errors.mapUrl) setErrors((p) => ({ ...p, mapUrl: undefined }));
                    }}
                    placeholder="https://maps.app.goo.gl/..."
                    className={`min-h-[42px] w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] ${
                      errors.mapUrl ? 'border-[#991B1B]' : 'border-[#D6D0C4]'
                    }`}
                  />
                  {errors.mapUrl && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
                      {errors.mapUrl}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="mahfil-travel-note" className="mb-1.5 block text-sm font-medium text-[#292524]">
                  যাতায়াত / দিকনির্দেশনার নোট (ঐচ্ছিক)
                </label>
                <textarea
                  id="mahfil-travel-note"
                  rows={2}
                  value={travelNote}
                  onChange={(e) => setTravelNote(e.target.value)}
                  placeholder="যেমন: বাজার থেকে উত্তর দিকে ১ কিমি গেলে হাতের ডানে কেন্দ্রীয় ঈদগাহ মাঠ"
                  className="w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                />
              </div>

              <div>
                <label htmlFor="mahfil-organizer" className="mb-1.5 block text-sm font-medium text-[#292524]">
                  আয়োজক কমিটি বা অতিরিক্ত তথ্য (ঐচ্ছিক)
                </label>
                <textarea
                  id="mahfil-organizer"
                  rows={2}
                  value={organizerInfo}
                  onChange={(e) => setOrganizerInfo(e.target.value)}
                  placeholder="যেমন: আয়োজনে গ্রামবাসী ও যুবসমাজ, মহিলাদের জন্য সুব্যবস্থা আছে..."
                  className="w-full rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
                />
              </div>
            </section>

            {errors.submit && (
              <div
                className="flex items-center gap-2 rounded-lg border border-[#991B1B]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
                role="alert"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errors.submit}</span>
              </div>
            )}
          </div>

          {/* 3. PINNED MODAL FOOTER */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3] bg-white px-5 py-3.5 sm:px-7">
            <div className="flex-1 min-w-[200px]">
              {isSubmitting && uploadStatus ? (
                <div className="flex items-center gap-2 text-xs font-medium text-[#114B36]">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0 text-[#114B36]" />
                  <span>{uploadStatus}</span>
                </div>
              ) : (
                <p className="text-xs text-[#78716C]">
                  {postApprovalMode && !editingEvent
                    ? 'অ্যাডমিন অনুমোদনের পর তালিকাভুক্ত হবে'
                    : 'সঠিক তথ্য দিয়ে সবার উপকারে অংশ নিন'}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-[#E2DDD2] bg-[#FBF9F5] px-5 py-2 text-sm font-medium text-[#44403C] shadow-sm transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                বাতিল করুন
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#114B36] px-6 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0E3F2D] hover:shadow-md active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>সংরক্ষণ হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>{editingEvent ? 'পরিবর্তন সংরক্ষণ করুন' : 'মাহফিল প্রকাশ করুন'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </ErrorBoundary>
  );
}

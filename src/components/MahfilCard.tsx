import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CalendarPlus,
  Clock,
  Compass,
  FileEdit,
  Flag,
  MapPin,
  Star,
  Users,
  Utensils,
} from 'lucide-react';
import { MahfilEvent, SiteSettings } from '../types/mahfil';
import {
  formatDurationLabel,
  formatShortBengaliDate,
  getLiveCountdownInfo,
  getMahfilStatusInfo,
  getSafeGoogleMapsUrl,
  isRecentlyAdded,
  toBengaliDigits,
} from '../utils/bengali';
import { downloadIcsCalendar } from '../utils/calendar';
import { GeometricPosterFallback } from './GeometricPosterFallback';

interface MahfilCardProps {
  event: MahfilEvent;
  settings?: SiteSettings;
  onSelect: (event: MahfilEvent) => void;
  onReport?: (event: MahfilEvent) => void;
  onRequestCorrection?: (event: MahfilEvent) => void;
  onToast?: (msg: string) => void;
}

export function MahfilCard({
  event,
  settings,
  onSelect,
  onReport,
  onRequestCorrection,
  onToast,
}: MahfilCardProps) {
  const [imageError, setImageError] = useState(false);
  const [, setNowTick] = useState(0);

  // Reset imageError whenever posterUrl changes so newly uploaded posters always render
  useEffect(() => {
    setImageError(false);
  }, [event?.posterUrl, settings?.images?.defaultPosterUrl]);

  // Keep live countdown text fresh while page stays open
  useEffect(() => {
    const interval = setInterval(() => setNowTick((t) => t + 1), 60000);
    return () => clearInterval(interval);
  }, []);

  const effectivePosterUrl = event?.posterUrl || settings?.images?.defaultPosterUrl || '';
  const hasPoster = Boolean(effectivePosterUrl) && !imageError;

  const liveInfo = getLiveCountdownInfo(event);
  const recentlyAdded = isRecentlyAdded(event?.createdAt);
  const statusInfo = getMahfilStatusInfo(event?.status);

  const primarySpeaker = event?.speakers?.[0];
  const extraSpeakersCount = Math.max(0, (event?.speakers?.length || 0) - 1);

  const googleMapsUrl = getSafeGoogleMapsUrl(event);

  const primaryColor = settings?.theme?.primaryColor || '#114B36';
  const cardBgColor = settings?.theme?.cardBgColor || '#FFFFFF';
  const headingColor = settings?.theme?.headingTextColor || '#1C1917';
  const bodyColor = settings?.theme?.bodyTextColor || '#44403C';
  const mutedColor = settings?.theme?.mutedTextColor || '#78716C';
  const badgeBgColor = settings?.theme?.badgeBgColor || '#114B36';

  const handleSaveCalendar = (e: React.MouseEvent) => {
    e.stopPropagation();
    downloadIcsCalendar(event);
    if (onToast) {
      onToast(`"${event.title}" মাহফিলটি ক্যালেন্ডারে সেভ করার ফাইল ডাউনলোড হয়েছে।`);
    }
  };

  return (
    <article
      style={{
        backgroundColor: cardBgColor,
        borderColor: event.isFeatured ? primaryColor : '#E5DFD3',
      }}
      className={`group relative flex flex-col overflow-hidden rounded-xl border transition-colors duration-150 ${
        event.isFeatured ? 'shadow-md ring-1 ring-[#114B36]/20' : 'hover:border-[#B9B0A0]'
      }`}
    >
      {/* Top-Left Pin or Live Pulsing Badge */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
        {liveInfo.badgeType && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#991B1B] px-2.5 py-1 text-xs font-bold text-white shadow-md">
            <span className="h-2 w-2 rounded-full bg-[#FDE68A] animate-pulse" aria-hidden="true" />
            <span>
              {liveInfo.badgeType === 'ongoing'
                ? settings?.texts?.badgeOngoing || 'আজকে চলছে'
                : settings?.texts?.badgeToday || 'আজকে'}
            </span>
          </span>
        )}

        {event.isFeatured && (
          <span
            style={{ backgroundColor: badgeBgColor }}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-white shadow-md"
          >
            <Star className="h-3.5 w-3.5 fill-[#FDE68A] text-[#FDE68A]" aria-hidden="true" />
            <span>{settings?.texts?.badgeFeatured || 'বিশেষভাবে পিনকৃত'}</span>
          </span>
        )}
      </div>

      {/* Top-Right Quick Correction & Report Icon Buttons */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
        {onRequestCorrection && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestCorrection(event);
            }}
            title={settings?.texts?.cardCorrectionBtn || 'তথ্য সংশোধনের অনুরোধ'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/60 bg-white/90 text-[#57534E] shadow-sm backdrop-blur-sm transition-all duration-200 hover:bg-white hover:text-[#114B36] hover:shadow-md active:scale-95"
          >
            <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">তথ্য সংশোধনের অনুরোধ</span>
          </button>
        )}

        {onReport && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReport(event);
            }}
            title={settings?.texts?.cardReportBtn || 'রিপোর্ট করুন'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/60 bg-white/90 text-[#78716C] shadow-sm backdrop-blur-sm transition-all duration-200 hover:bg-white hover:text-[#991B1B] hover:shadow-md active:scale-95"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">রিপোর্ট করুন</span>
          </button>
        )}
      </div>

      {/* Poster Thumbnail or Geometric Fallback */}
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#EFEAE0] bg-[#EFECE4]">
        {hasPoster ? (
          <img
            src={effectivePosterUrl}
            alt={`${event.title} এর পোস্টার`}
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <GeometricPosterFallback venue={event.venue} compact />
        )}
      </div>

      {/* Clean 5-Core-Essentials Card Body */}
      <div className="flex flex-1 flex-col p-5">
        {/* Recently Added / Category / Live Countdown Header Line */}
        <div
          style={{ color: mutedColor }}
          className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium"
        >
          {recentlyAdded && (
            <span className="font-semibold text-[#114B36]">
              {settings?.texts?.badgeRecentlyAdded || 'মাত্র যুক্ত হয়েছে'}
            </span>
          )}
          {recentlyAdded && event.category && (
            <span aria-hidden="true" className="text-[#A8A29E]">
              ·
            </span>
          )}
          {event.category && <span>{event.category}</span>}
        </div>

        {/* 1. মাহফিলের নাম (Mahfil Title) */}
        <h3
          style={{ color: headingColor }}
          className="mb-3 line-clamp-2 text-lg font-semibold leading-snug"
        >
          {event.title}
        </h3>

        {/* 2. প্রধান বক্তা / বক্তাগণ (Main Speakers) */}
        <div className="mb-3 flex items-start gap-2">
          <Users
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: primaryColor }}
            aria-hidden="true"
          />
          <div className="min-w-0 text-xs leading-relaxed" style={{ color: bodyColor }}>
            {primarySpeaker ? (
              <>
                <span className="font-semibold" style={{ color: headingColor }}>
                  {primarySpeaker.name}
                </span>
                {primarySpeaker.role && (
                  <span style={{ color: mutedColor }}> ({primarySpeaker.role})</span>
                )}
                {extraSpeakersCount > 0 && (
                  <span style={{ color: mutedColor }}>
                    {' '}
                    ও আরও {toBengaliDigits(extraSpeakersCount)} জন
                  </span>
                )}
              </>
            ) : (
              <span>স্থানীয় ওলামায়ে কেরাম</span>
            )}
          </div>
        </div>

        {/* 3. তারিখ ও সময় + লাইভ কাউন্টডাউন (Date, Time & Live Countdown) */}
        <div className="mb-2.5 flex items-start gap-2 text-xs" style={{ color: bodyColor }}>
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D3B]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium tabular-nums" style={{ color: headingColor }}>
              {formatShortBengaliDate(event.startDate)} · {formatDurationLabel(event.durationDays)}
            </p>
            <p className="mt-0.5 flex items-center gap-1" style={{ color: mutedColor }}>
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{event.startTime}</span>
            </p>
            {liveInfo.countdownText && (
              <p className="mt-1 font-semibold text-[#991B1B] tabular-nums">
                {liveInfo.countdownText}
              </p>
            )}
          </div>
        </div>

        {/* 4. স্থান: জেলা / উপজেলা (District / Upazila & Venue) */}
        <div className="mb-3.5 flex items-start gap-2 text-xs" style={{ color: bodyColor }}>
          <MapPin
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: primaryColor }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-semibold" style={{ color: headingColor }}>
              {event.district} · {event.upazila}
              {event.union ? ` · ${event.union}` : ''}
            </p>
            <p className="mt-0.5 line-clamp-1" style={{ color: mutedColor }}>
              {event.venue}
            </p>
          </div>
        </div>

        {/* 5. তবারক / স্ট্যাটাস ব্যাজ (Tabarruk or Status Badge) */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          {statusInfo && (
            <span
              className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${statusInfo.toneClass}`}
            >
              {statusInfo.label}
            </span>
          )}
          {event.tabarrukStatus === 'yes' && (
            <span
              style={{ color: primaryColor }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#114B36]/10 px-2.5 py-1 text-xs font-medium"
            >
              <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {settings?.texts?.cardTabarrukYes || 'তবারকের ব্যবস্থা আছে'}
                {event.tabarrukNote ? ` (${event.tabarrukNote})` : ''}
              </span>
            </span>
          )}
        </div>

        {/* Compact Quick Icons + Primary Details CTA */}
        <div className="mt-auto flex items-center gap-2 border-t border-[#F0ECE2] pt-3.5">
          <button
            type="button"
            onClick={() => onSelect(event)}
            style={{
              borderColor: `${primaryColor}45`,
              color: primaryColor,
            }}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border bg-[#114B36]/[0.04] px-4 py-2 text-sm font-semibold shadow-sm transition-all duration-200 hover:bg-[#114B36] hover:!text-white hover:shadow-md active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36] whitespace-nowrap shrink-0"
          >
            <span>{settings?.texts?.cardDetailBtn || 'বিস্তারিত দেখুন'}</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={settings?.texts?.cardMapBtn || 'ম্যাপে দেখুন'}
            aria-label={settings?.texts?.cardMapBtn || 'ম্যাপে দেখুন'}
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-[#E2DDD2] bg-[#FBF9F5] text-[#44403C] shadow-sm transition-all duration-200 hover:border-[#114B36]/40 hover:bg-[#114B36]/10 hover:text-[#114B36] active:scale-95"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={handleSaveCalendar}
            title={settings?.texts?.cardCalendarBtn || 'ক্যালেন্ডারে সেভ'}
            aria-label={settings?.texts?.cardCalendarBtn || 'ক্যালেন্ডারে সেভ'}
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-[#E2DDD2] bg-[#FBF9F5] text-[#44403C] shadow-sm transition-all duration-200 hover:border-[#8A6D3B]/40 hover:bg-[#FEF3C7]/60 hover:text-[#78350F] active:scale-95"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

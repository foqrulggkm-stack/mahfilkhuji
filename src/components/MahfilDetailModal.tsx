import { useEffect, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileEdit,
  Flag,
  Info,
  MapPin,
  Navigation,
  Phone,
  Users,
  Utensils,
  X,
  ZoomIn,
} from 'lucide-react';
import { MahfilEvent, SiteSettings } from '../types/mahfil';
import {
  buildShareableSummary,
  formatBengaliDate,
  formatDurationLabel,
  formatLocationPath,
  getLiveCountdownInfo,
  getMahfilStatusInfo,
  getSafeGoogleMapsUrl,
  sanitizeTelHref,
  toBengaliDigits,
} from '../utils/bengali';
import { downloadIcsCalendar, getGoogleCalendarUrl } from '../utils/calendar';
import { downloadMahfilInvitationCard } from '../utils/inviteCardGenerator';
import { GeometricPosterFallback } from './GeometricPosterFallback';

interface MahfilDetailModalProps {
  event: MahfilEvent | null;
  settings?: SiteSettings;
  onClose: () => void;
  onReport?: (event: MahfilEvent) => void;
  onRequestCorrection?: (event: MahfilEvent) => void;
  onToast?: (msg: string) => void;
}

export function MahfilDetailModal({
  event,
  settings,
  onClose,
  onReport,
  onRequestCorrection,
  onToast,
}: MahfilDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);

  useEffect(() => {
    setCopied(false);
    setImageError(false);
    setLightboxOpen(false);
  }, [event?.id, event?.posterUrl]);

  useEffect(() => {
    if (!event) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [event, lightboxOpen, onClose]);

  if (!event) return null;

  const liveInfo = getLiveCountdownInfo(event);
  const statusInfo = getMahfilStatusInfo(event.status);
  const effectivePosterUrl = event.posterUrl || settings?.images?.defaultPosterUrl || '';
  const hasPoster = Boolean(effectivePosterUrl) && !imageError;
  const summaryText = buildShareableSummary(event);
  const telHref = sanitizeTelHref(event.organizerPhone);

  const googleMapsUrl = getSafeGoogleMapsUrl(event);
  const googleCalUrl = getGoogleCalendarUrl(event);
  const whatsAppShareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(summaryText)}`;
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    window.location.href
  )}&quote=${encodeURIComponent(summaryText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = summaryText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleSaveCalendar = () => {
    downloadIcsCalendar(event);
    if (onToast) {
      onToast(`"${event.title}" মাহফিলটি ক্যালেন্ডারে সেভ করার ফাইল ডাউনলোড হয়েছে।`);
    }
  };

  const handleDownloadInviteCard = async () => {
    if (downloadingCard) return;
    setDownloadingCard(true);
    try {
      await downloadMahfilInvitationCard(
        event,
        settings?.texts?.siteName || 'মাহফিল খুঁজি',
        settings?.theme?.primaryColor || '#114B36',
        settings?.theme?.secondaryColor || '#8A6D3B'
      );
      if (onToast) {
        onToast('দাওয়াত কার্ড (PNG) সফলভাবে ডাউনলোড হয়েছে।');
      }
    } catch {
      if (onToast) {
        onToast('দাওয়াত কার্ড তৈরি করতে সমস্যা হয়েছে।');
      }
    } finally {
      setDownloadingCard(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-[2px]"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mahfil-detail-title"
      >
        <div
          className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#DFD8C8] bg-[#FBF9F5] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Modal Header */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD3] bg-white px-5 py-3.5 sm:px-7">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#57534E]">
              <span>{settings?.texts?.detailModalTitle || 'মাহফিলের বিস্তারিত তথ্য'}</span>
              {liveInfo.badgeType && (
                <span className="inline-flex items-center gap-1 rounded bg-[#991B1B] px-2 py-0.5 text-[11px] font-bold text-white">
                  {liveInfo.badgeType === 'ongoing'
                    ? settings?.texts?.badgeOngoing || 'আজকে চলছে'
                    : settings?.texts?.badgeToday || 'আজকে'}
                </span>
              )}
              {statusInfo && (
                <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${statusInfo.toneClass}`}>
                  {statusInfo.label}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onRequestCorrection && (
                <button
                  type="button"
                  onClick={() => onRequestCorrection(event)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5DFD3] bg-[#FBF9F5] px-3.5 py-1.5 text-xs font-medium text-[#114B36] shadow-sm transition-all duration-200 hover:border-[#114B36]/30 hover:bg-[#114B36]/5 active:scale-[0.98]"
                >
                  <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{settings?.texts?.cardCorrectionBtn || 'তথ্য সংশোধনের অনুরোধ'}</span>
                </button>
              )}
              {onReport && (
                <button
                  type="button"
                  onClick={() => onReport(event)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5DFD3] bg-[#FBF9F5] px-3.5 py-1.5 text-xs font-medium text-[#78716C] shadow-sm transition-all duration-200 hover:border-[#991B1B]/30 hover:bg-[#FEF2F2] hover:text-[#991B1B] active:scale-[0.98]"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{settings?.texts?.cardReportBtn || 'রিপোর্ট করুন'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="বন্ধ করুন"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DFD3] bg-[#FBF9F5] text-[#44403C] shadow-sm transition-all duration-200 hover:bg-[#F3EFE6] active:scale-95"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="grid grid-cols-1 flex-1 min-h-0 overflow-y-auto md:grid-cols-12">
            {/* Left: Full-Size Poster Preview with Zoom */}
            <div className="flex flex-col items-center justify-center border-b border-[#E5DFD3] bg-[#EFECE4] p-5 md:col-span-5 md:border-b-0 md:border-r">
              <div
                onClick={() => hasPoster && setLightboxOpen(true)}
                className={`group relative w-full max-w-xs cursor-pointer overflow-hidden rounded-xl border border-[#DFD8C8] bg-white ${
                  hasPoster ? 'hover:ring-2 hover:ring-[#114B36]' : ''
                }`}
              >
                {hasPoster ? (
                  <>
                    <img
                      src={effectivePosterUrl}
                      alt={`${event.title} এর পূর্ণ পোস্টার`}
                      referrerPolicy="no-referrer"
                      onError={() => setImageError(true)}
                      className="max-h-[440px] w-full object-contain bg-[#FAF8F4]"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#1C1917] shadow">
                        <ZoomIn className="h-4 w-4" aria-hidden="true" />
                        <span>বড় করে দেখুন</span>
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="aspect-[3/4] w-full">
                    <GeometricPosterFallback venue={event.venue} />
                  </div>
                )}
              </div>

              {/* Invitation Card PNG Download Button */}
              <button
                type="button"
                disabled={downloadingCard}
                onClick={handleDownloadInviteCard}
                className="mt-4 inline-flex min-h-[42px] w-full max-w-xs items-center justify-center gap-2 rounded-full border border-[#114B36]/35 bg-white px-5 py-2 text-xs font-semibold text-[#114B36] shadow-sm transition-all duration-200 hover:bg-[#114B36] hover:text-white hover:shadow-md active:scale-[0.98] disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{downloadingCard ? 'তৈরি হচ্ছে...' : 'অটো দাওয়াত কার্ড (PNG) ডাউনলোড'}</span>
              </button>
            </div>

            {/* Right: Structured Details */}
            <div className="flex flex-col p-5 sm:p-7 md:col-span-7">
              {event.category && (
                <p className="mb-1.5 text-xs font-semibold text-[#8A6D3B]">{event.category}</p>
              )}
              <h2
                id="mahfil-detail-title"
                className="mb-4 text-2xl font-bold leading-snug text-[#1C1917]"
              >
                {event.title}
              </h2>

              <dl className="divide-y divide-[#ECE7DC] border-y border-[#ECE7DC] text-sm">
                <div className="flex items-start gap-3 py-3">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#114B36]" aria-hidden="true" />
                  <div>
                    <dt className="text-xs text-[#78716C]">তারিখ ও ব্যাপ্তি</dt>
                    <dd className="mt-0.5 font-medium text-[#1C1917] tabular-nums">
                      {formatBengaliDate(event.startDate)} · {formatDurationLabel(event.durationDays)}
                    </dd>
                    {liveInfo.countdownText && (
                      <dd className="mt-1 text-xs font-semibold text-[#991B1B] tabular-nums">
                        {liveInfo.countdownText}
                      </dd>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3 py-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D3B]" aria-hidden="true" />
                  <div>
                    <dt className="text-xs text-[#78716C]">সময়</dt>
                    <dd className="mt-0.5 font-medium text-[#1C1917]">{event.startTime}</dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 py-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#114B36]" aria-hidden="true" />
                  <div className="flex-1">
                    <dt className="text-xs text-[#78716C]">স্থান ও প্রশাসনিক এলাকা</dt>
                    <dd className="mt-0.5 font-semibold text-[#1C1917]">{event.venue}</dd>
                    <dd className="mt-0.5 text-xs text-[#57534E]">{formatLocationPath(event)}</dd>
                    <a
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#114B36] hover:underline"
                    >
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>গুগল ম্যাপে লোকেশন দেখুন</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {event.travelNote?.trim() && (
                  <div className="flex items-start gap-3 py-3">
                    <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D3B]" aria-hidden="true" />
                    <div>
                      <dt className="text-xs text-[#78716C]">যাতায়াত / দিকনির্দেশনার নোট</dt>
                      <dd className="mt-0.5 text-xs leading-relaxed text-[#292524]">{event.travelNote}</dd>
                    </div>
                  </div>
                )}

                {event.tabarrukStatus === 'yes' && (
                  <div className="flex items-start gap-3 py-3">
                    <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-[#114B36]" aria-hidden="true" />
                    <div>
                      <dt className="text-xs text-[#78716C]">তবারক ব্যবস্থা</dt>
                      <dd className="mt-0.5 font-semibold text-[#114B36]">
                        তবারকের ব্যবস্থা আছে {event.tabarrukNote ? `(${event.tabarrukNote})` : ''}
                      </dd>
                    </div>
                  </div>
                )}

                {event.organizerPhone?.trim() && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <div className="flex items-start gap-3">
                      <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#114B36]" aria-hidden="true" />
                      <div>
                        <dt className="text-xs text-[#78716C]">আয়োজক / স্বেচ্ছাসেবকের নম্বর</dt>
                        <dd className="mt-0.5 font-semibold text-[#1C1917] tabular-nums">
                          {event.organizerPhone}
                        </dd>
                      </div>
                    </div>
                    {telHref && (
                      <a
                        href={telHref}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#114B36] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0E3F2D] hover:shadow-md active:scale-[0.98] whitespace-nowrap shrink-0"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{settings?.texts?.cardCallBtn || 'কল করুন'}</span>
                      </a>
                    )}
                  </div>
                )}
              </dl>

              {/* Invited Speakers List */}
              <div className="mt-5">
                <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
                  <Users className="h-4 w-4 text-[#114B36]" aria-hidden="true" />
                  <span>আমন্ত্রিত ওলামায়ে কেরাম</span>
                </div>
                <ul className="space-y-2 rounded-xl border border-[#E5DFD3] bg-white p-4">
                  {(event?.speakers || []).map((speaker, idx) => (
                    <li
                      key={speaker.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#F4F0E8] pb-2 text-sm last:border-b-0 last:pb-0"
                    >
                      <span className="font-medium text-[#1C1917]">
                        <span className="mr-1.5 text-xs text-[#78716C] tabular-nums">
                          {toBengaliDigits(idx + 1)}.
                        </span>
                        {speaker.name}
                      </span>
                      {speaker.role && (
                        <span className="text-xs font-medium text-[#114B36]">{speaker.role}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Multi-Day Schedule Breakdown (when available) */}
              {Array.isArray(event.daySchedules) && event.daySchedules.length > 0 && (
                <div className="mt-5">
                  <h3 className="mb-2.5 text-sm font-semibold text-[#1C1917]">
                    একাধিক দিনের বিস্তারিত সময়সূচি
                  </h3>
                  <div className="space-y-2.5">
                    {event.daySchedules.map((dayItem) => (
                      <div
                        key={dayItem.dayNumber}
                        className="rounded-xl border border-[#E5DFD3] bg-white p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F4F0E8] pb-2">
                          <span className="font-bold text-[#114B36]">
                            {toBengaliDigits(dayItem.dayNumber)}ম দিন · {formatBengaliDate(dayItem.date)}
                          </span>
                          <span className="font-medium text-[#78350F]">{dayItem.time}</span>
                        </div>
                        {dayItem.speakers && dayItem.speakers.length > 0 && (
                          <p className="mt-2 leading-relaxed text-[#44403C]">
                            <strong className="text-[#1C1917]">বক্তাগণ: </strong>
                            {dayItem.speakers
                              .map((s) => `${s.name}${s.role ? ` (${s.role})` : ''}`)
                              .join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Organizer / Extra Info */}
              {event.organizerInfo?.trim() && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#E5DFD3] bg-white p-4 text-xs leading-relaxed text-[#44403C]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D3B]" aria-hidden="true" />
                  <div>
                    <p className="mb-0.5 font-semibold text-[#1C1917]">আয়োজক ও অতিরিক্ত তথ্য</p>
                    <p>{event.organizerInfo}</p>
                  </div>
                </div>
              )}

              {/* Disclaimer */}
              {settings?.texts?.disclaimerText && (
                <p className="mt-4 text-[11px] leading-relaxed text-[#78716C]">
                  {settings.texts.disclaimerText}
                </p>
              )}

              {/* Action Buttons */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveCalendar}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#8A6D3B]/30 bg-[#FEF3C7]/45 px-4 py-1.5 text-xs font-semibold text-[#78350F] shadow-sm transition-all duration-200 hover:bg-[#FEF3C7]/75 active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{settings?.texts?.cardCalendarBtn || 'ক্যালেন্ডারে সেভ'} (.ics)</span>
                  </button>
                  <a
                    href={googleCalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E2DDD2] bg-white px-4 py-1.5 text-xs font-medium text-[#44403C] shadow-sm transition-all duration-200 hover:bg-[#F3EFE6] active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>গুগল ক্যালেন্ডার</span>
                  </a>
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#114B36]/25 bg-[#114B36]/[0.05] px-4 py-1.5 text-xs font-semibold text-[#114B36] shadow-sm transition-all duration-200 hover:bg-[#114B36]/10 active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{settings?.texts?.cardMapBtn || 'ম্যাপে দেখুন'}</span>
                  </a>
                  <a
                    href={whatsAppShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#25D366]/35 bg-[#25D366]/10 px-4 py-1.5 text-xs font-medium text-[#075E54] shadow-sm transition-all duration-200 hover:bg-[#25D366]/20 active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>হোয়াটসঅ্যাপ</span>
                  </a>
                  <a
                    href={facebookShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#1877F2]/35 bg-[#1877F2]/10 px-4 py-1.5 text-xs font-medium text-[#1877F2] shadow-sm transition-all duration-200 hover:bg-[#1877F2]/20 active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ফেসবুক</span>
                  </a>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#114B36] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0E3F2D] hover:shadow-md active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>তথ্য কপি করুন</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Poster Lightbox */}
      {lightboxOpen && hasPoster && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="লাইটবক্স বন্ধ করুন"
            className="absolute right-5 top-5 inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
          <img
            src={effectivePosterUrl}
            alt={`${event.title} এর বড় পোস্টার`}
            referrerPolicy="no-referrer"
            className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}

import { useState, useEffect, FormEvent } from 'react';
import { AlertTriangle, Loader2, Send, X } from 'lucide-react';
import { MahfilEvent } from '../types/mahfil';
import { submitReportToFirestore } from '../services/firebaseMahfilService';
import { ErrorBoundary } from './ErrorBoundary';

interface ReportModalProps {
  event: MahfilEvent | null;
  autoHideThreshold?: number;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const REPORT_REASONS = [
  'ভুল তথ্য বা ভুল তারিখ/স্থান',
  'ভুয়া বা স্প্যাম মাহফিল',
  'অনুপযুক্ত বা অস্পষ্ট পোস্টার ছবি',
  'অন্যান্য কারণ',
];

export function ReportModal({
  event,
  autoHideThreshold = 3,
  onClose,
  onSuccess,
}: ReportModalProps) {
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (event) {
      setSelectedReason(REPORT_REASONS[0]);
      setNote('');
      setIsSubmitting(false);
      setErrorMsg('');
    }
  }, [event]);

  useEffect(() => {
    if (!event) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [event, isSubmitting, onClose]);

  if (!event) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMsg('');

    const res = await submitReportToFirestore({
      mahfilId: event.id,
      mahfilTitle: event.title,
      reason: selectedReason,
      note: note.trim() || undefined,
      autoHideThreshold,
    });

    setIsSubmitting(false);

    if (res.ok) {
      onSuccess('আপনার রিপোর্টটি অ্যাডমিনের কাছে পাঠানো হয়েছে। ধন্যবাদ।');
      onClose();
    } else {
      setErrorMsg(res.error || 'রিপোর্ট জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    }
  };

  return (
    <ErrorBoundary fallbackTitle="রিপোর্ট উইন্ডোতে সমস্যা হয়েছে">
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-[2px]"
        onClick={() => !isSubmitting && onClose()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-heading"
      >
        <div
          className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#DFD8C8] bg-white p-6 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="mb-4 flex items-center justify-between border-b border-[#E5DFD3] pb-4">
            <div className="flex items-center gap-2 text-[#991B1B]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <h2 id="report-modal-heading" className="text-lg font-bold text-[#1C1917]">
                মাহফিল রিপোর্ট করুন
              </h2>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DFD3] bg-[#FBF9F5] text-[#44403C] shadow-sm transition-all duration-200 hover:bg-[#F3EFE6] active:scale-95 disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <p className="mb-4 text-xs leading-relaxed text-[#57534E]">
            <strong className="text-[#1C1917]">{event.title}</strong> মাহফিলের তথ্য বা পোস্টারে কোনো অসঙ্গতি থাকলে অ্যাডমিনকে জানান।
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-[#292524]">
                রিপোর্টের কারণ নির্বাচন করুন <span className="text-[#991B1B]">*</span>
              </label>
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm transition-colors ${
                    selectedReason === reason
                      ? 'border-[#114B36] bg-[#114B36]/5 font-semibold text-[#114B36]'
                      : 'border-[#D6D0C4] bg-white text-[#44403C] hover:bg-[#FBF9F5]'
                  }`}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                    className="text-[#114B36] focus:ring-[#114B36]"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            <div>
              <label htmlFor="report-note" className="mb-1 block text-sm font-medium text-[#292524]">
                বিস্তারিত মন্তব্য (ঐচ্ছিক)
              </label>
              <textarea
                id="report-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="সঠিক তথ্য বা সমস্যাটি সম্পর্কে বিস্তারিত লিখুন..."
                className="w-full rounded-lg border border-[#D6D0C4] p-3 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              />
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-[#991B1B]/30 bg-[#FEF2F2] px-3.5 py-2 text-xs font-medium text-[#991B1B]" role="alert">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-[42px] rounded-full border border-[#E2DDD2] bg-[#FBF9F5] px-5 py-2 text-sm font-medium text-[#44403C] shadow-sm transition-all duration-200 hover:bg-[#EFEAE0] active:scale-[0.98] disabled:opacity-50"
              >
                বাতিল করুন
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#991B1B] px-6 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(153,27,27,0.45)] transition-all duration-200 hover:bg-[#7F1D1D] hover:shadow-md active:scale-[0.98] disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>পাঠানো হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>রিপোর্ট জমা দিন</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ErrorBoundary>
  );
}

import { FormEvent, useEffect, useState } from 'react';
import { FileEdit, Loader2, Send, X } from 'lucide-react';
import { submitCorrectionRequestToFirestore } from '../services/firebaseMahfilService';
import { MahfilEvent } from '../types/mahfil';
import { ErrorBoundary } from './ErrorBoundary';

interface CorrectionModalProps {
  event: MahfilEvent | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const CORRECTION_FIELDS = [
  'তারিখ পরিবর্তন',
  'সময় পরিবর্তন',
  'বক্তা / আলেমের তালিকা',
  'স্থান / মসজিদ বা এলাকার নাম',
  'তবারকের তথ্য',
  'মাহফিলের বর্তমান অবস্থা (চলমান / স্থগিত)',
  'অন্যান্য তথ্য',
];

export function CorrectionModal({ event, onClose, onSuccess }: CorrectionModalProps) {
  const [selectedField, setSelectedField] = useState(CORRECTION_FIELDS[0]);
  const [suggestedValue, setSuggestedValue] = useState('');
  const [note, setNote] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (event) {
      setSelectedField(CORRECTION_FIELDS[0]);
      setSuggestedValue('');
      setNote('');
      setRequesterName('');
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

    if (!suggestedValue.trim()) {
      setErrorMsg('অনুগ্রহ করে সঠিক তথ্যটি কী হবে তা লিখুন।');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    const res = await submitCorrectionRequestToFirestore({
      mahfilId: event.id,
      mahfilTitle: event.title,
      field: selectedField,
      suggestedValue: suggestedValue.trim(),
      note: note.trim() || undefined,
      requesterName: requesterName.trim() || undefined,
    });

    setIsSubmitting(false);

    if (res.ok) {
      onSuccess('তথ্য সংশোধনের অনুরোধ অ্যাডমিনের কাছে সফলভাবে পাঠানো হয়েছে। জাযাকাল্লাহু খাইরান।');
      onClose();
    } else {
      setErrorMsg(res.error || 'অনুরোধ পাঠাতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    }
  };

  return (
    <ErrorBoundary fallbackTitle="সংশোধন অনুরোধ উইন্ডোতে সমস্যা হয়েছে">
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-[2px]"
        onClick={() => !isSubmitting && onClose()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="correction-modal-heading"
      >
        <div
          className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#DFD8C8] bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-[#E5DFD3] px-6 py-4">
            <div className="flex items-center gap-2 text-[#114B36]">
              <FileEdit className="h-5 w-5" aria-hidden="true" />
              <h2 id="correction-modal-heading" className="text-lg font-bold text-[#1C1917]">
                তথ্য সংশোধনের অনুরোধ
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

          <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
            <p className="text-xs leading-relaxed text-[#57534E]">
              <strong className="text-[#1C1917]">{event.title}</strong> মাহফিলের কোনো তথ্য পরিবর্তন বা সংশোধন প্রয়োজন হলে নিচে জানান।
            </p>

            <div>
              <label htmlFor="corr-field" className="mb-1.5 block text-sm font-medium text-[#292524]">
                কোন তথ্যটি সংশোধন করতে চান?
              </label>
              <select
                id="corr-field"
                value={selectedField}
                onChange={(e) => setSelectedField(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#D6D0C4] bg-white px-3 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              >
                {CORRECTION_FIELDS.map((field) => (
                  <option key={field} value={field}>
                    {field}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="corr-value" className="mb-1.5 block text-sm font-medium text-[#292524]">
                সঠিক তথ্যটি লিখুন <span className="text-[#991B1B]">*</span>
              </label>
              <textarea
                id="corr-value"
                rows={3}
                value={suggestedValue}
                onChange={(e) => {
                  setSuggestedValue(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="যেমন: সময় বাদ আসরের পরিবর্তে বাদ মাগরিব হবে / নতুন বক্তার নাম..."
                className="w-full rounded-lg border border-[#D6D0C4] p-3 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              />
            </div>

            <div>
              <label htmlFor="corr-name" className="mb-1.5 block text-xs font-medium text-[#292524]">
                আপনার নাম বা পরিচয় (ঐচ্ছিক)
              </label>
              <input
                id="corr-name"
                type="text"
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="যেমন: মো. আব্দুল্লাহ (মসজিদ কমিটি)"
                className="min-h-[40px] w-full rounded-lg border border-[#D6D0C4] px-3 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              />
            </div>

            <div>
              <label htmlFor="corr-note" className="mb-1.5 block text-xs font-medium text-[#292524]">
                অতিরিক্ত মন্তব্য (ঐচ্ছিক)
              </label>
              <input
                id="corr-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="সংশোধনের কারণ বা সূত্র..."
                className="min-h-[40px] w-full rounded-lg border border-[#D6D0C4] px-3 text-sm text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#114B36]"
              />
            </div>

            {errorMsg && (
              <p
                className="rounded-lg border border-[#991B1B]/30 bg-[#FEF2F2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
                role="alert"
              >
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
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#114B36] px-6 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,75,54,0.45)] transition-all duration-200 hover:bg-[#0E3F2D] hover:shadow-md active:scale-[0.98] disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>পাঠানো হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>অনুরোধ পাঠান</span>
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

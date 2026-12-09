import { useCallback, useEffect, useRef, useState } from 'react';
import { compressImageSafely } from '../utils/imageCompressor';
import {
  ExtractedPosterRaw,
  LocationMatcherOptions,
  NormalizedPosterResult,
  normalizeExtractedPosterData,
} from '../utils/posterExtractor';

export type PosterExtractionStep = 'preparing' | 'analyzing' | 'filling' | null;

export interface PosterExtractionFeedback {
  type: 'success' | 'error';
  filledLabels: string[];
  warnings: string[];
  errorMessage?: string;
  debugDetail?: string;
}

export interface UsePosterAutoFillOptions {
  endpoint?: string;
  locationMatcherOptions?: LocationMatcherOptions;
  onSuccess?: (normalized: NormalizedPosterResult) => void;
}

interface ExtractPosterApiResponse {
  ok?: boolean;
  data?: ExtractedPosterRaw;
  error?: string;
  details?: string;
}

const AI_OCR_MAX_DIMENSION = 1400;
const AI_OCR_JPEG_QUALITY = 0.8;

const PROGRESS_MESSAGES: Record<Exclude<PosterExtractionStep, null>, string> = {
  preparing: 'ছবি প্রস্তুত করা হচ্ছে...',
  analyzing: 'পোস্টার বিশ্লেষণ করা হচ্ছে...',
  filling: 'ফরম পূরণ করা হচ্ছে...',
};

function isDevOrPreviewHost(): boolean {
  if (import.meta.env?.DEV) return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.includes('aistudio')
    );
  }
  return false;
}

function getDebugDetail(err: unknown): string | undefined {
  if (!isDevOrPreviewHost()) return undefined;
  if (err instanceof Error) return err.message || String(err);
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function resolveMimeType(file: File, blob: Blob): string {
  if (blob !== file && blob.type) {
    return blob.type;
  }
  if (file.type && file.type.trim().length > 0) {
    return file.type.trim();
  }
  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function stripDataUrlPrefix(dataUrlOrBase64: string): string {
  return dataUrlOrBase64.replace(/^data:[^;]+;base64,/i, '').trim();
}

function blobToRawBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const stripped = stripDataUrlPrefix(res);
      if (!stripped) {
        reject(new Error('ছবিটি বেস৬৪ ফরম্যাটে রূপান্তর করা যায়নি।'));
        return;
      }
      resolve(stripped);
    };
    reader.onerror = () => reject(new Error('ছবিটি পড়তে সমস্যা হয়েছে।'));
    reader.readAsDataURL(blob);
  });
}

function safeParseApiJson(rawText: string): {
  data: ExtractPosterApiResponse | null;
  parseError?: unknown;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { data: null, parseError: new Error('Empty response body from /api/extract-poster.') };
  }
  if (trimmed.startsWith('<')) {
    return {
      data: null,
      parseError: new Error(`Received HTML instead of JSON: ${trimmed.slice(0, 120)}`),
    };
  }

  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { data: parsed as ExtractPosterApiResponse };
    }
    return { data: null, parseError: new Error('Response JSON is not an object.') };
  } catch (err) {
    return { data: null, parseError: err };
  }
}

export function usePosterAutoFill({
  endpoint = '/api/extract-poster',
  locationMatcherOptions,
  onSuccess,
}: UsePosterAutoFillOptions = {}) {
  const [isExtracting, setIsExtracting] = useState(false);
  const [progressStep, setProgressStep] = useState<PosterExtractionStep>(null);
  const [feedback, setFeedback] = useState<PosterExtractionFeedback | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const cancelExtraction = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cancelExtraction();
  }, [cancelExtraction]);

  const resetFeedback = useCallback(() => {
    cancelExtraction();
    setIsExtracting(false);
    setProgressStep(null);
    setFeedback(null);
  }, [cancelExtraction]);

  const extractFromFile = useCallback(
    async (file?: File | null): Promise<NormalizedPosterResult | null> => {
      if (!file || !(file instanceof File) || file.size === 0) {
        const missingErr = new Error('No poster image selected or file is empty.');
        console.error('Poster extraction error:', missingErr);
        setIsExtracting(false);
        setProgressStep(null);
        setFeedback({
          type: 'error',
          filledLabels: [],
          warnings: [],
          errorMessage: 'অনুগ্রহ করে প্রথমে একটি মাহফিলের পোস্টারের ছবি (JPG, PNG বা WEBP) নির্বাচন করুন।',
          debugDetail: getDebugDetail(missingErr),
        });
        return null;
      }

      cancelExtraction();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsExtracting(true);
      setProgressStep('preparing');
      setFeedback(null);

      try {
        let blobForAi: Blob = file;
        let mimeType = resolveMimeType(file, file);

        // Resize & compress every poster image (<=1400px, JPEG ~0.8) for fast upload and vision OCR
        try {
          const compressed = await compressImageSafely(
            file,
            AI_OCR_MAX_DIMENSION,
            AI_OCR_JPEG_QUALITY
          );
          if (compressed?.blob) {
            blobForAi = compressed.blob;
            mimeType = resolveMimeType(file, compressed.blob);
          }
        } catch {
          blobForAi = file;
          mimeType = resolveMimeType(file, file);
        }

        const imageBase64 = await blobToRawBase64(blobForAi);
        if (!imageBase64) {
          throw new Error('Selected poster image produced empty base64 data.');
        }

        if (controller.signal.aborted) return null;
        setProgressStep('analyzing');

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64, mimeType }),
          signal: controller.signal,
        });

        const rawResponseText = await response.text();
        const { data: result, parseError } = safeParseApiJson(rawResponseText);

        if (!result) {
          const errToLog = parseError || new Error(`Unexpected HTTP ${response.status} non-JSON response.`);
          console.error('Poster extraction error:', errToLog);
          setFeedback({
            type: 'error',
            filledLabels: [],
            warnings: [],
            errorMessage:
              'সার্ভার থেকে সঠিক তথ্য পাওয়া যায়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা নিচে হাতে ফরম পূরণ করুন।',
            debugDetail: getDebugDetail(errToLog),
          });
          return null;
        }

        if (!response.ok || !result.ok || !result.data) {
          const detailText = result.details || result.error || `HTTP ${response.status}`;
          const apiErr = new Error(detailText);
          console.error('Poster extraction error:', apiErr);

          const isProxyDisabled = detailText.toUpperCase().includes('PROXY_GENERATION_DISABLED');
          setFeedback({
            type: 'error',
            filledLabels: [],
            warnings: [],
            errorMessage: isProxyDisabled
              ? 'প্রিভিউ প্রক্সিতে স্বয়ংক্রিয় পোস্টার পড়া সীমিত রয়েছে। অনুগ্রহ করে নিচের ফরমটি হাতে পূরণ করুন অথবা সার্ভারে API কী যাচাই করুন।'
              : result.error ||
                'পোস্টার থেকে তথ্য পড়া যায়নি। অনুগ্রহ করে স্পষ্ট ছবি দিন অথবা নিচে হাতে ফরম পূরণ করুন।',
            debugDetail: getDebugDetail(apiErr),
          });
          return null;
        }

        setProgressStep('filling');
        const normalized = normalizeExtractedPosterData(result.data, locationMatcherOptions);
        setFeedback({
          type: 'success',
          filledLabels: normalized.filledLabels,
          warnings: normalized.reviewWarnings,
        });

        onSuccess?.(normalized);
        return normalized;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return null;
        }
        console.error('Poster extraction error:', err);
        setFeedback({
          type: 'error',
          filledLabels: [],
          warnings: [],
          errorMessage:
            'পোস্টার বিশ্লেষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন অথবা নিচে হাতে ফরম পূরণ করুন।',
          debugDetail: getDebugDetail(err),
        });
        return null;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setIsExtracting(false);
          setProgressStep(null);
        }
      }
    },
    [cancelExtraction, endpoint, locationMatcherOptions, onSuccess]
  );

  const progressMessage = progressStep ? PROGRESS_MESSAGES[progressStep] : '';

  return {
    isExtracting,
    progressStep,
    progressMessage,
    feedback,
    extractFromFile,
    resetFeedback,
  };
}

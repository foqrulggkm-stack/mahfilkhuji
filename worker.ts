import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface Env {
  GEMINI_API_KEY?: string;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const PRIMARY_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const FALLBACK_GEMINI_MODEL = 'gemini-4-hydrogen';

const POSTER_EXTRACTION_SYSTEM_INSTRUCTION = `Extract legible facts from this Bangladeshi Bangla/Arabic Islamic Waz Mahfil poster as concise JSON.
Rules:
- Never guess or invent missing data. Unreadable/absent fields = "" (durationDays = null, speakers = []).
- district, upazila, union: Bangla names if printed.
- category: one of "বার্ষিক তাফসিরুল কুরআন মাহফিল", "ওয়াজ ও দোয়ার মাহফিল", "ইসলামি সম্মেলন", "ইসালে সাওয়াব মাহফিল", "মাসিক/সাপ্তাহিক মাহফিল", "অন্যান্য" (else "").
- status: "postponed" (স্থগিত), "time_changed" (সময় পরিবর্তন), else "normal" or "".
- title: main Bangla heading; venue: mosque/madrasa/eidgah/village.
- startDate: ISO YYYY-MM-DD (convert Bangla digits) only if full date is clear, else "".
- durationDays: integer days if stated, else null.
- startTime: prayer slot (বাদ যোহর/বাদ আসর/বাদ মাগরিব/বাদ এশা) or printed Bangla time.
- tabarrukStatus: "yes" only if তবারক/খাবার/মিষ্টি mentioned, "no" if stated none, else "unspecified"; short tabarrukNote if printed.
- speakers: all printed speakers with role from "প্রধান বক্তা", "প্রধান মুফাসসির", "প্রধান অতিথি", "বিশেষ অতিথি", "বিশেষ বক্তা", "সভাপতিত্বে", "কুরআন তিলাওয়াত".
- organizerPhone: 01XXXXXXXXX ASCII digits; mapUrl: Google Maps URL if printed; travelNote: directions; organizerInfo: committee/extra notes.
- confidenceNotes: max 1 short Bangla note ONLY if any printed part was blurry/ambiguous; otherwise [].`;

const POSTER_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    district: { type: Type.STRING, nullable: true },
    upazila: { type: Type.STRING, nullable: true },
    union: { type: Type.STRING, nullable: true },
    category: { type: Type.STRING, nullable: true },
    status: { type: Type.STRING, nullable: true },
    title: { type: Type.STRING, nullable: true },
    venue: { type: Type.STRING, nullable: true },
    startDate: { type: Type.STRING, nullable: true },
    durationDays: { type: Type.INTEGER, nullable: true },
    startTime: { type: Type.STRING, nullable: true },
    tabarrukStatus: { type: Type.STRING, nullable: true },
    tabarrukNote: { type: Type.STRING, nullable: true },
    speakers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          role: { type: Type.STRING },
        },
        required: ['name', 'role'],
      },
    },
    organizerPhone: { type: Type.STRING, nullable: true },
    mapUrl: { type: Type.STRING, nullable: true },
    travelNote: { type: Type.STRING, nullable: true },
    organizerInfo: { type: Type.STRING, nullable: true },
    confidenceNotes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function isNonRetryableAuthError(err: unknown): boolean {
  const upper = (err instanceof Error ? err.message : String(err ?? '')).toUpperCase();
  return (
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('403')
  );
}

async function extractPosterFast(
  ai: GoogleGenAI,
  mimeType: string,
  base64Data: string
) {
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: PRIMARY_GEMINI_MODEL, thinkingLevel: ThinkingLevel.MINIMAL },
    { model: FALLBACK_GEMINI_MODEL, thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastError: unknown;
  for (const { model, thinkingLevel } of attempts) {
    try {
      return await ai.models.generateContent({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                data: base64Data,
              },
            },
            {
              text: 'Extract visible Mahfil poster fields into JSON strictly.',
            },
          ],
        },
        config: {
          systemInstruction: POSTER_EXTRACTION_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: POSTER_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel },
        },
      });
    } catch (err) {
      lastError = err;
      if (isNonRetryableAuthError(err)) {
        break;
      }
    }
  }
  throw lastError;
}

async function handleExtractPoster(request: Request, env: Env): Promise<Response> {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      {
        ok: false,
        error:
          'সার্ভারে GEMINI_API_KEY কনফিগার করা নেই। Cloudflare-এ ভেরিয়েবল যুক্ত করুন।',
      },
      503
    );
  }

  let body: { imageBase64?: unknown; mimeType?: unknown } | null = null;
  try {
    body = (await request.json()) as { imageBase64?: unknown; mimeType?: unknown };
  } catch {
    return jsonResponse(
      {
        ok: false,
        error: 'অনুরোধের তথ্যটি সঠিক নয়।',
      },
      400
    );
  }

  const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const rawMimeType =
    typeof body?.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : '';

  if (!rawBase64 || !ALLOWED_MIME_TYPES.has(rawMimeType)) {
    return jsonResponse(
      {
        ok: false,
        error: 'অনুগ্রহ করে সঠিক JPG, PNG অথবা WEBP পোস্টার ছবি নির্বাচন করুন।',
      },
      400
    );
  }

  if (rawBase64.length > 12 * 1024 * 1024) {
    return jsonResponse(
      {
        ok: false,
        error: 'ছবির আকার ১২ মেগাবাইটের বেশি হতে পারবে না।',
      },
      413
    );
  }

  const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    return jsonResponse(
      {
        ok: false,
        error: 'ছবির ফরম্যাটটি সঠিক নয়।',
      },
      400
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    const response = await extractPosterFast(ai, rawMimeType, cleanBase64);
    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return jsonResponse(
        {
          ok: false,
          error:
            'পোস্টার থেকে কোনো তথ্য পড়া যায়নি। অনুগ্রহ করে স্পষ্ট ছবি দিন অথবা হাতে পূরণ করুন।',
        },
        422
      );
    }

    const cleanJsonText = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(cleanJsonText);
    } catch {
      const firstBrace = cleanJsonText.indexOf('{');
      const lastBrace = cleanJsonText.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try {
          parsed = JSON.parse(cleanJsonText.slice(firstBrace, lastBrace + 1));
        } catch {
          parsed = null;
        }
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(
        {
          ok: false,
          error:
            'পোস্টার থেকে সঠিক তথ্য পড়া যায়নি। অনুগ্রহ করে স্পষ্ট ছবি দিন অথবা হাতে পূরণ করুন।',
        },
        422
      );
    }

    return jsonResponse({ ok: true, data: parsed }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const upper = message.toUpperCase();
    console.error('Worker poster extraction error:', err);

    if (upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID')) {
      return jsonResponse(
        {
          ok: false,
          error: 'Gemini API কী সঠিক নয় বা অনুমতি নেই। ভেরিয়েবল যাচাই করুন।',
          details: message.slice(0, 200),
        },
        403
      );
    }
    if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
      return jsonResponse(
        {
          ok: false,
          error: 'এখন অনেক বেশি অনুরোধ এসেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
          details: message.slice(0, 200),
        },
        429
      );
    }

    return jsonResponse(
      {
        ok: false,
        error:
          'পোস্টার বিশ্লেষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন অথবা হাতে তথ্য লিখুন।',
        details: message.slice(0, 200),
      },
      502
    );
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/extract-poster') {
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
      }
      return handleExtractPoster(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};

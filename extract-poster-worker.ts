/**
 * Cloudflare Worker & Cloudflare Pages Function handler for extracting Bangladeshi
 * Waz Mahfil details from an uploaded poster image using @google/genai.
 *
 * Works both as:
 * - A standalone Cloudflare Worker (`export default { fetch }`)
 * - A Cloudflare Pages Function at `functions/api/extract-poster.ts` (`onRequestPost` / `onRequestOptions`)
 *
 * Configure `GEMINI_API_KEY` securely via Wrangler secret or Pages Dashboard:
 *   npx wrangler secret put GEMINI_API_KEY
 */
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface Env {
  GEMINI_API_KEY: string;
  ALLOWED_ORIGIN?: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const GEMINI_MODEL = 'gemini-3.1-flash-lite';

const EXTRACTION_SYSTEM_INSTRUCTION = `Extract legible facts from this Bangladeshi Bangla/Arabic Islamic Waz Mahfil poster as concise JSON.
Rules:
- Never guess missing data. Unreadable/absent fields = "" (durationDays = null, speakers = []).
- district, upazila, union: Bangla names if printed.
- category: one of "বার্ষিক তাফসিরুল কুরআন মাহফিল", "ওয়াজ ও দোয়ার মাহফিল", "ইসলামি সম্মেলন", "ইসালে সাওয়াব মাহফিল", "মাসিক/সাপ্তাহিক মাহফিল", "অন্যান্য" (else "").
- status: "postponed" (স্থগিত), "time_changed" (সময় পরিবর্তন), else "normal" or "".
- startDate: ISO YYYY-MM-DD (ASCII digits) only if clear; organizerPhone: 01XXXXXXXXX ASCII digits.
- startTime: prayer slot (বাদ যোহর/বাদ আসর/বাদ মাগরিব/বাদ এশা) or printed Bangla time.
- tabarrukStatus: "yes" only if তবারক/খাবার/মিষ্টি mentioned, "no" if stated none, else "unspecified".
- speakers: all printed speakers with role from "প্রধান বক্তা", "প্রধান মুফাসসির", "প্রধান অতিথি", "বিশেষ অতিথি", "বিশেষ বক্তা", "সভাপতিত্বে", "কুরআন তিলাওয়াত".
- confidenceNotes: max 1 short Bangla note ONLY if blurry/ambiguous; else [].`;

const RESPONSE_SCHEMA = {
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

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowedOrigin = env.ALLOWED_ORIGIN || origin || 'https://mahfilkhuji.pages.dev';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

async function handleExtractPoster(request: Request, env: Env): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return Response.json(
      { ok: false, error: 'শুধুমাত্র POST অনুরোধ গ্রহণযোগ্য।' },
      { status: 405, headers: corsHeaders }
    );
  }

  if (!env.GEMINI_API_KEY) {
    return Response.json(
      { ok: false, error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই।' },
      { status: 503, headers: corsHeaders }
    );
  }

  try {
    const body = (await request.json()) as {
      imageBase64?: unknown;
      mimeType?: unknown;
    } | null;

    const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : '';

    if (!rawBase64 || !ALLOWED_MIME_TYPES.has(mimeType)) {
      return Response.json(
        { ok: false, error: 'সঠিক JPG, PNG অথবা WEBP ছবি প্রদান করুন।' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (rawBase64.length > 12 * 1024 * 1024) {
      return Response.json(
        { ok: false, error: 'ছবির আকার ১২ মেগাবাইটের বেশি হতে পারবে না।' },
        { status: 413, headers: corsHeaders }
      );
    }

    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
      return Response.json(
        { ok: false, error: 'ছবির ফরম্যাটটি সঠিক নয়।' },
        { status: 400, headers: corsHeaders }
      );
    }

    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
              data: cleanBase64,
            },
          },
          {
            text: 'Extract visible Mahfil poster fields into JSON strictly.',
          },
        ],
      },
      config: {
        systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    });

    const jsonText = (response.text ?? '').trim();
    if (!jsonText) {
      return Response.json(
        { ok: false, error: 'পোস্টার থেকে কোনো তথ্য পড়া যায়নি।' },
        { status: 422, headers: corsHeaders }
      );
    }

    const cleanJson = jsonText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const extracted = JSON.parse(cleanJson);
    return Response.json({ ok: true, data: extracted }, { status: 200, headers: corsHeaders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'অজানা সার্ভার ত্রুটি';
    return Response.json(
      { ok: false, error: 'পোস্টার থেকে তথ্য পড়তে ব্যর্থ হয়েছে।', details: msg },
      { status: 500, headers: corsHeaders }
    );
  }
}

// Cloudflare Pages Function handlers (functions/api/extract-poster.ts)
export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return handleExtractPoster(context.request, context.env);
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  return handleExtractPoster(context.request, context.env);
}

// Cloudflare Worker default export
export default {
  fetch: handleExtractPoster,
};

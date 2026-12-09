/// <reference types="node" />
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
- category: one of "বার্ষিক তাফসিরুল কুরআন মাহফিল", "ওয়াজ ও দোয়ার মাহফিল", "ইসলামি সম্মেলন", "ইসালে সাওয়াব মাহফিল", "মাসিক/সাপ্তাহিক মাহফিল", "অন্যান্য" (else "").
- status: "postponed" (স্থগিত), "time_changed" (সময় পরিবর্তন), else "normal" or "".
- title: main Bangla heading; venue: mosque/madrasa/eidgah/village.
- startDate: ISO YYYY-MM-DD (convert Bangla digits) only if full date is clear, else "".
- durationDays: integer days if stated, else null.
- startTime: prayer slot (বাদ যোহর/বাদ আসর/বাদ মাগরিব/বাদ এশা) or printed Bangla time.
- tabarrukStatus: "yes" only if তবারক/খাবার/মিষ্টি mentioned, "no" if stated none, else "unspecified"; short tabarrukNote if printed.
- speakers: all printed speakers with role from "প্রধান বক্তা", "প্রধান মুফাসসির", "প্রধান অতিথি", "বিশেষ অতিথি", "বিশেষ বক্তা", "সভাপতিত্বে", "কুরআন তিলাওয়াত".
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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isNonRetryableAuthError(err: unknown): boolean {
  const upper = (err instanceof Error ? err.message : String(err ?? '')).toUpperCase();
  return upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID') || upper.includes('403');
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/extract-poster', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error:
          'সার্ভারে GEMINI_API_KEY কনফিগার করা নেই। Settings > Secrets প্যানেল থেকে কী যুক্ত করুন।',
      });
    }

    const body = req.body as { imageBase64?: unknown; mimeType?: unknown } | null;
    const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawMimeType = typeof body?.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : '';

    if (!rawBase64 || !ALLOWED_MIME_TYPES.has(rawMimeType)) {
      return res.status(400).json({
        ok: false,
        error: 'অনুগ্রহ করে সঠিক JPG, PNG অথবা WEBP পোস্টার ছবি নির্বাচন করুন।',
      });
    }

    if (rawBase64.length > 12 * 1024 * 1024) {
      return res.status(413).json({
        ok: false,
        error: 'ছবির আকার ১২ মেগাবাইটের বেশি হতে পারবে না।',
      });
    }

    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
      return res.status(400).json({
        ok: false,
        error: 'ছবির ফরম্যাটটি সঠিক নয়।',
      });
    }

    try {
      const response = await extractPosterFast(ai, rawMimeType, cleanBase64);
      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(422).json({
          ok: false,
          error: 'পোস্টার থেকে কোনো তথ্য পড়া যায়নি। অনুগ্রহ করে স্পষ্ট ছবি দিন অথবা হাতে পূরণ করুন।',
        });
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
        return res.status(422).json({
          ok: false,
          error: 'পোস্টার থেকে সঠিক তথ্য পড়া যায়নি। অনুগ্রহ করে স্পষ্ট ছবি দিন অথবা হাতে পূরণ করুন।',
        });
      }

      return res.json({ ok: true, data: parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const upper = message.toUpperCase();
      console.error('Server poster extraction error:', err);

      if (upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID')) {
        return res.status(403).json({
          ok: false,
          error: 'Gemini API কী সঠিক নয় বা অনুমতি নেই। Settings > Secrets যাচাই করুন।',
          details: message.slice(0, 200),
        });
      }
      if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
        return res.status(429).json({
          ok: false,
          error: 'এখন অনেক বেশি অনুরোধ এসেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
          details: message.slice(0, 200),
        });
      }

      return res.status(502).json({
        ok: false,
        error: 'পোস্টার বিশ্লেষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন অথবা হাতে তথ্য লিখুন।',
        details: message.slice(0, 200),
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

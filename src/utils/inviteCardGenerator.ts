import { MahfilEvent } from '../types/mahfil';
import {
  formatBengaliDate,
  formatDurationLabel,
  formatLocationPath,
  toBengaliDigits,
} from './bengali';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4
): number {
  const words = text.split(' ');
  let line = '';
  let currentY = y;
  let lineCount = 0;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, currentY);
      line = words[n] + ' ';
      currentY += lineHeight;
      lineCount++;
      if (lineCount >= maxLines - 1) {
        break;
      }
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

/**
 * Generates an Islamic-inspired PNG Invitation Card and triggers browser download.
 */
export async function downloadMahfilInvitationCard(
  event: MahfilEvent,
  siteName = 'মাহফিল খুঁজি',
  primaryColor = '#114B36',
  secondaryColor = '#8A6D3B'
): Promise<void> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ক্যানভাস তৈরি করা সম্ভব হয়নি।');

  // Ensure fonts are ready if available
  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch {
    // Proceed cleanly
  }

  // Background paper
  ctx.fillStyle = '#FBF9F5';
  ctx.fillRect(0, 0, width, height);

  // Top Header Emerald Band
  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, width, 240);

  // Subtle decorative inner border
  ctx.strokeStyle = secondaryColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  ctx.strokeStyle = 'rgba(253, 230, 138, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(50, 50, width - 100, height - 100);

  // Header Bismillah & Site Name
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '600 28px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillText('বিসমিল্লাহির রাহমানির রাহিম · মাহফিলের দাওয়াত', width / 2, 118);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 42px "Noto Serif Bengali", "Hind Siliguri", serif';
  ctx.fillText(event.category || 'ওয়াজ ও দোয়ার মাহফিল', width / 2, 182);

  // Main Title
  ctx.fillStyle = '#1C1917';
  ctx.font = '700 48px "Noto Serif Bengali", "Hind Siliguri", serif';
  let cursorY = wrapCanvasText(ctx, event.title, width / 2, 330, width - 160, 64, 3);

  // Divider line
  cursorY += 16;
  ctx.strokeStyle = '#DFD8C8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, cursorY);
  ctx.lineTo(width - 140, cursorY);
  ctx.stroke();

  // Date & Time Box
  cursorY += 54;
  ctx.fillStyle = primaryColor;
  ctx.font = '700 32px "Hind Siliguri", sans-serif';
  ctx.fillText(
    `${formatBengaliDate(event.startDate)} · ${formatDurationLabel(event.durationDays)}`,
    width / 2,
    cursorY
  );

  cursorY += 46;
  ctx.fillStyle = secondaryColor;
  ctx.font = '600 30px "Hind Siliguri", sans-serif';
  ctx.fillText(`সময়: ${event.startTime}`, width / 2, cursorY);

  // Venue & Area
  cursorY += 68;
  ctx.fillStyle = '#1C1917';
  ctx.font = '700 32px "Hind Siliguri", sans-serif';
  cursorY = wrapCanvasText(ctx, `স্থান: ${event.venue}`, width / 2, cursorY, width - 170, 44, 2);

  ctx.fillStyle = '#57534E';
  ctx.font = '500 26px "Hind Siliguri", sans-serif';
  ctx.fillText(formatLocationPath(event), width / 2, cursorY + 8);

  // Speakers Box
  cursorY += 64;
  const speakersToShow = (event.speakers || []).slice(0, 5);
  const boxHeight = Math.max(200, 90 + speakersToShow.length * 50);

  ctx.fillStyle = '#F3EFE6';
  ctx.fillRect(90, cursorY, width - 180, boxHeight);
  ctx.strokeStyle = '#DFD8C8';
  ctx.lineWidth = 2;
  ctx.strokeRect(90, cursorY, width - 180, boxHeight);

  let spY = cursorY + 52;
  ctx.fillStyle = primaryColor;
  ctx.font = '700 28px "Hind Siliguri", sans-serif';
  ctx.fillText('আমন্ত্রিত ওলামায়ে কেরাম', width / 2, spY);

  spY += 48;
  ctx.fillStyle = '#1C1917';
  ctx.font = '600 26px "Hind Siliguri", sans-serif';
  speakersToShow.forEach((sp, idx) => {
    const label = `${toBengaliDigits(idx + 1)}. ${sp.name}${sp.role ? ` (${sp.role})` : ''}`;
    ctx.fillText(label.slice(0, 56), width / 2, spY);
    spY += 46;
  });

  cursorY += boxHeight + 48;

  // Tabarruk & Organizer Contact
  if (event.tabarrukStatus === 'yes') {
    ctx.fillStyle = primaryColor;
    ctx.font = '700 26px "Hind Siliguri", sans-serif';
    ctx.fillText(
      `তবারকের সুব্যবস্থা রয়েছে${event.tabarrukNote ? ` (${event.tabarrukNote})` : ''}`,
      width / 2,
      cursorY
    );
    cursorY += 42;
  }

  if (event.organizerPhone) {
    ctx.fillStyle = '#44403C';
    ctx.font = '600 24px "Hind Siliguri", sans-serif';
    ctx.fillText(`যোগাযোগ: ${event.organizerPhone}`, width / 2, cursorY);
    cursorY += 38;
  }

  // Footer Attribution
  ctx.fillStyle = primaryColor;
  ctx.fillRect(36, height - 132, width - 72, 96);
  ctx.fillStyle = '#FDE68A';
  ctx.font = '700 28px "Noto Serif Bengali", "Hind Siliguri", serif';
  ctx.fillText(`${siteName} — ধর্মীয় অনুষ্ঠানে সবার অংশগ্রহণ কাম্য`, width / 2, height - 74);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
  );
  if (!blob) throw new Error('দাওয়াত কার্ড তৈরি করা যায়নি।');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `dawat-card-${event.startDate || 'mahfil'}.png`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

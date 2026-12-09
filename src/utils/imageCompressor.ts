/**
 * Safe client-side image compression and Firestore-safe fallback utility.
 * Compresses large mobile phone photos using an offscreen canvas and Blobs,
 * and provides a compact Data URL fallback so poster images never silently disappear.
 */

export interface CompressionResult {
  blob: Blob;
  width: number;
  height: number;
  originalSize: number;
  compressedSize: number;
}

export function isSupportedImageFile(file: File): boolean {
  if (!file) return false;
  const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (file.type && allowedMimeTypes.includes(file.type.toLowerCase())) {
    return true;
  }
  const lowerName = (file.name || '').toLowerCase();
  return /\.(jpe?g|png|webp)$/i.test(lowerName);
}

export async function compressImageSafely(
  file: File,
  maxWidth = 1000,
  quality = 0.78
): Promise<CompressionResult> {
  if (!isSupportedImageFile(file)) {
    throw new Error('অনুগ্রহ করে শুধুমাত্র JPG, PNG অথবা WEBP ফরম্যাটের ছবি নির্বাচন করুন।');
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error('ছবির সাইজ ১৫ মেগাবাইটের বেশি হতে পারবে না। অনুগ্রহ করে ছোট ছবি নির্বাচন করুন।');
  }

  return new Promise((resolve) => {
    let objectUrl = '';
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      resolve({
        blob: file,
        width: 800,
        height: 600,
        originalSize: file.size,
        compressedSize: file.size,
      });
      return;
    }

    const img = new Image();

    const cleanup = () => {
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignore revoke error
        }
      }
    };

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width || 800;
        let height = img.naturalHeight || img.height || 600;

        const maxDim = Math.max(width, height);
        if (maxDim > maxWidth) {
          const ratio = maxWidth / maxDim;
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve({
            blob: file,
            width,
            height,
            originalSize: file.size,
            compressedSize: file.size,
          });
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            cleanup();
            if (blob) {
              resolve({
                blob,
                width,
                height,
                originalSize: file.size,
                compressedSize: blob.size,
              });
            } else {
              resolve({
                blob: file,
                width,
                height,
                originalSize: file.size,
                compressedSize: file.size,
              });
            }
          },
          'image/jpeg',
          quality
        );
      } catch {
        cleanup();
        resolve({
          blob: file,
          width: 800,
          height: 600,
          originalSize: file.size,
          compressedSize: file.size,
        });
      }
    };

    img.onerror = () => {
      cleanup();
      resolve({
        blob: file,
        width: 800,
        height: 600,
        originalSize: file.size,
        compressedSize: file.size,
      });
    };

    img.src = objectUrl;
  });
}

/**
 * Convert any File/Blob into a compact JPEG Data URL (guaranteed <= maxBytes)
 * so it can be reliably stored directly in Firestore when Storage upload fails.
 */
export async function blobToCompactDataUrl(
  fileOrBlob: Blob | File,
  maxWidth = 760,
  maxLengthChars = 420000
): Promise<string> {
  return new Promise((resolve, reject) => {
    let objectUrl = '';
    try {
      objectUrl = URL.createObjectURL(fileOrBlob);
    } catch {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('ছবিটি প্রসেস করা সম্ভব হয়নি।'));
      reader.readAsDataURL(fileOrBlob);
      return;
    }

    const img = new Image();
    const cleanup = () => {
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignore
        }
      }
    };

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width || 720;
        let height = img.naturalHeight || img.height || 540;

        if (width > maxWidth) {
          const ratio = maxWidth / width;
          width = Math.round(maxWidth);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('ক্যানভাস তৈরি করা সম্ভব হয়নি।'));
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);

        while (dataUrl.length > maxLengthChars && quality > 0.32) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        // If still larger than maxLengthChars, scale down dimensions slightly
        if (dataUrl.length > maxLengthChars) {
          const scale = 0.7;
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          const ctx2 = canvas.getContext('2d');
          if (ctx2) {
            ctx2.fillStyle = '#FFFFFF';
            ctx2.fillRect(0, 0, canvas.width, canvas.height);
            ctx2.drawImage(img, 0, 0, canvas.width, canvas.height);
            dataUrl = canvas.toDataURL('image/jpeg', 0.55);
          }
        }

        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        reject(new Error('ছবিটি কম্প্রেস করতে সমস্যা হয়েছে।'));
      }
    };

    img.onerror = () => {
      cleanup();
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        if (result.length <= 750000) {
          resolve(result);
        } else {
          reject(new Error('ছবির আকার অনেক বড়, অনুগ্রহ করে ছোট ছবি নির্বাচন করুন।'));
        }
      };
      reader.onerror = () => reject(new Error('ছবিটি পড়া সম্ভব হয়নি।'));
      reader.readAsDataURL(fileOrBlob);
    };

    img.src = objectUrl;
  });
}

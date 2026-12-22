/**
 * Fast, memory-safe client-side image compressor for payment screenshots.
 * Uses Object URLs (avoiding huge intermediate FileReader Base64 heap spikes on mobile)
 * and releases Canvas backing memory immediately after JPEG export.
 */
const loadImageFromFile = (file: File): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('Failed to decode image file'));
    };
    img.onload = () => {
      cleanup();
      resolve(img);
    };
    img.src = objectUrl;
  });
};

const drawScaledJpeg = (img: HTMLImageElement, maxWidth: number, maxHeight: number, quality: number): string => {
  let width = img.naturalWidth || img.width || 720;
  let height = img.naturalHeight || img.height || 720;

  if (width > height) {
    if (width > maxWidth) {
      height = Math.max(1, Math.round((height * maxWidth) / width));
      width = maxWidth;
    }
  } else {
    if (height > maxHeight) {
      width = Math.max(1, Math.round((width * maxHeight) / height));
      height = maxHeight;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL('image/webp', quality);
  if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  // Immediately free mobile GPU/Canvas backing buffer
  canvas.width = 0;
  canvas.height = 0;

  return dataUrl;
};

export const compressImage = async (
  file: File,
  maxWidth = 760,
  maxHeight = 760,
  quality = 0.68
): Promise<string> => {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selected file is not a valid image');
  }

  const compressionTask = (async () => {
    const img = await loadImageFromFile(file);

    let result = drawScaledJpeg(img, maxWidth, maxHeight, quality);

    const MAX_BASE64_LENGTH = 240_000;
    if (result.length > MAX_BASE64_LENGTH) {
      result = drawScaledJpeg(img, 600, 600, 0.52);
    }
    if (result.length > MAX_BASE64_LENGTH) {
      result = drawScaledJpeg(img, 460, 460, 0.38);
    }

    return result;
  })();

  const timeoutGuard = new Promise<string>((_, reject) =>
    setTimeout(() => reject(new Error('Image compression timed out. Please try a smaller screenshot.')), 5000)
  );

  return Promise.race([compressionTask, timeoutGuard]);
};

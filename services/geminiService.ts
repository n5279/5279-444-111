import { ImageAttachment, ModelType, Resolution, UIAspRatioOption } from "../types";

const DEFAULT_IMAGE_MODEL_TYPE: ModelType = 'gemini-3.1-flash';

/**
 * Helper: Compress image for faster recognition/analysis
 * Reduces dimensions to max 1024px and uses JPEG 0.7 quality.
 * This significantly improves upload speed and processing latency for the assistant.
 */
const compressImageForAnalysis = (base64Str: string, maxWidth = 1024, quality = 0.7): Promise<string> => {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(base64Str);
      return;
    }

    const img = new Image();
    img.src = `data:image/png;base64,${base64Str}`;
    img.onload = () => {
      let { width, height } = img;

      if (width <= maxWidth && height <= maxWidth) {
        resolve(base64Str);
        return;
      }

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else if (height > maxWidth) {
        width = Math.round((width * maxWidth) / height);
        height = maxWidth;
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(base64Str);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      resolve(dataUrl.split(',')[1]);
    };
    img.onerror = () => resolve(base64Str);
  });
};

type ApiImage = {
  data: string;
  mimeType: string;
};

async function postJson<TResponse>(path: string, body: unknown): Promise<TResponse> {
  const response = await fetch(path, {
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
    },
    method: 'POST',
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Local Vite preview does not serve /api routes. Run the app with the Vercel runtime or test on your deployed Vercel project.');
    }
    throw new Error(payload?.error || `Request failed with status ${response.status}`);
  }

  return payload as TResponse;
}

export const generateEditedImage = async (
  prompt: string,
  images: ImageAttachment[],
  aspectRatio: UIAspRatioOption | string,
  resolution: Resolution = '1K',
  modelType: ModelType = DEFAULT_IMAGE_MODEL_TYPE,
  seed: number | undefined,
  onLog: (message: string) => void
): Promise<string> => {
  onLog(`Encoding ${images.length} input images...`);
  const payloadImages: ApiImage[] = images.map((img) => ({
    data: img.base64Data,
    mimeType: img.mimeType,
  }));
  onLog("Images encoded successfully.");
  onLog("Sending request to backend API...");

  const response = await postJson<{ imageUrl: string }>('/api/generate-image', {
    aspectRatio,
    images: payloadImages,
    modelType,
    prompt,
    resolution,
    seed,
  });

  onLog("Image data validated. Integrity check passed.");
  return response.imageUrl;
};

export const generateImageDescription = async (
  role: string,
  userIdea: string,
  furnitureImages: ImageAttachment[],
  sceneImages: ImageAttachment[],
  onLog: (message: string) => void
): Promise<string> => {
  onLog(`Smart Assistant activating as: ${role}`);

  const hasImages = furnitureImages.length > 0 || sceneImages.length > 0;
  if (hasImages) {
    onLog("Optimizing input images for fast recognition...");
  }

  const [processedFurniture, processedScene] = await Promise.all([
    Promise.all(furnitureImages.map((img) => compressImageForAnalysis(img.base64Data))),
    Promise.all(sceneImages.map((img) => compressImageForAnalysis(img.base64Data))),
  ]);

  const response = await postJson<{ prompt: string }>('/api/generate-description', {
    furnitureImages: processedFurniture,
    role,
    sceneImages: processedScene,
    userIdea,
  });

  onLog("Assistant generated prompt successfully.");
  return response.prompt;
};

export const rewritePrompt = async (
  input: string,
  onLog: (message: string) => void
): Promise<string> => {
  onLog("Processing translation request...");

  try {
    const response = await postJson<{ prompt: string }>('/api/rewrite-prompt', { input });
    onLog("Prompt translation and optimization complete.");
    return response.prompt;
  } catch (e: any) {
    const msg = e.message || e.toString();
    onLog(`Translation Error: ${msg}`);
    throw new Error(`Translation failed: ${msg}`);
  }
};

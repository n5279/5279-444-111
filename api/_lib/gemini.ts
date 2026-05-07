import type { ModelType, Resolution, SupportedAspectRatio, UIAspRatioOption } from "../../types";

const MAX_RETRIES = 3;
const DEFAULT_IMAGE_MODEL_TYPE: ModelType = 'gemini-3.1-flash';
const GEMINI_31_FLASH_IMAGE_MODEL = 'gemini-3.1-flash-image-preview';
const GEMINI_FLASH_TEXT_MODEL = 'gemini-3-flash-preview';
const DEFAULT_VECTOR_ENGINE_BASE_URL = 'https://api.vectorengine.cn';
const API_SUPPORTED_ASPECT_RATIOS = new Set<SupportedAspectRatio>([
  '1:1',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
]);

type InlineImage = {
  data: string;
  mimeType: string;
};

type GenerateImagePayload = {
  aspectRatio: UIAspRatioOption | string;
  images: InlineImage[];
  modelType?: ModelType;
  prompt: string;
  resolution?: Resolution;
  seed?: number;
};

type GenerateDescriptionPayload = {
  furnitureImages: string[];
  role: string;
  sceneImages: string[];
  userIdea: string;
};

type RewritePromptPayload = {
  input: string;
};

type GeminiPart =
  | { inlineData: { data: string; mimeType: string } }
  | { text: string };

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(name + ' is not configured');
  }
  return value;
}

function getVectorEngineBaseUrl(): string {
  const value = process.env.VECTOR_ENGINE_BASE_URL?.trim();
  return (value || DEFAULT_VECTOR_ENGINE_BASE_URL).replace(/\/+$/, '');
}

function getImageModelName(modelType: ModelType = DEFAULT_IMAGE_MODEL_TYPE): string {
  if (modelType === 'gemini-3-pro' || modelType === 'gemini-2.5-pro') {
    return 'gemini-3-pro-image-preview';
  }

  if (modelType === 'gemini-2.5-flash') {
    return 'gemini-2.5-flash-image';
  }

  return GEMINI_31_FLASH_IMAGE_MODEL;
}

function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, init);
}

async function postGeminiGenerateContent(model: string, body: Record<string, unknown>) {
  const response = await fetch(
    getVectorEngineBaseUrl() + '/v1beta/models/' + model + ':generateContent',
    {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + getRequiredEnv('VECTOR_ENGINE_API_KEY'),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || ('Vector Engine request failed with status ' + response.status);
    throw new Error(message);
  }

  return payload;
}

export async function handleGenerateImageRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const payload = await request.json() as GenerateImagePayload;
    const imageUrl = await generateEditedImage(payload);
    return json({ imageUrl });
  } catch (error: any) {
    return json({ error: error?.message || 'Failed to generate image' }, { status: 500 });
  }
}

export async function handleGenerateDescriptionRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const payload = await request.json() as GenerateDescriptionPayload;
    const prompt = await generateImageDescription(payload);
    return json({ prompt });
  } catch (error: any) {
    return json({ error: error?.message || 'Failed to generate description' }, { status: 500 });
  }
}

export async function handleRewritePromptRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const payload = await request.json() as RewritePromptPayload;
    const prompt = await rewritePrompt(payload.input);
    return json({ prompt });
  } catch (error: any) {
    return json({ error: error?.message || 'Failed to rewrite prompt' }, { status: 500 });
  }
}

async function generateEditedImage(payload: GenerateImagePayload): Promise<string> {
  const modelName = getImageModelName(payload.modelType);
  const parts: GeminiPart[] = payload.images.map((img) => ({
    inlineData: {
      data: img.data,
      mimeType: img.mimeType,
    },
  }));
  parts.push({ text: payload.prompt });

  const generationConfig: Record<string, unknown> = {
    responseModalities: ['IMAGE'],
  };

  if (
    payload.aspectRatio &&
    payload.aspectRatio !== 'Auto' &&
    API_SUPPORTED_ASPECT_RATIOS.has(payload.aspectRatio as SupportedAspectRatio)
  ) {
    generationConfig.imageConfig = { aspectRatio: payload.aspectRatio };
  }

  if (typeof payload.seed === 'number') {
    generationConfig.seed = payload.seed;
  }

  if (modelName === 'gemini-3-pro-image-preview' || modelName === GEMINI_31_FLASH_IMAGE_MODEL) {
    generationConfig.imageConfig = {
      ...(generationConfig.imageConfig as Record<string, unknown> | undefined),
      imageSize: payload.resolution || '1K',
    };
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await postGeminiGenerateContent(modelName, {
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig,
      });

      const candidate = response?.candidates?.[0];
      const responseParts = candidate?.content?.parts || [];
      for (const part of responseParts) {
        const base64 = part?.inlineData?.data;
        if (base64 && base64.length > 100) {
          const mimeType = part.inlineData?.mimeType || 'image/png';
          return 'data:' + mimeType + ';base64,' + base64;
        }
      }

      throw new Error('No image generated in response');
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Vector Engine request failed');
}

async function generateImageDescription(payload: GenerateDescriptionPayload): Promise<string> {
  const parts: GeminiPart[] = [];
  let systemPrompt = 'Role: ' + payload.role + '.\n'
    + 'Task: Create a professional, detailed image generation prompt.\n'
    + 'Output: ONLY the prompt text. No Markdown, no explanations.\n\n'
    + 'Input Analysis:\n';

  if (payload.userIdea.trim()) {
    systemPrompt += 'User Concept: "' + payload.userIdea + '" (Primary Directive)\n';
  }

  if (payload.furnitureImages.length > 0) {
    systemPrompt += '\n[Input 1: Product/Furniture]\nAction: Analyze specific details (material, texture, color, style). Ensure these objects are seamlessly integrated.\n';
    payload.furnitureImages.forEach((data) => {
      parts.push({ inlineData: { mimeType: 'image/jpeg', data } });
    });
  }

  if (payload.sceneImages.length > 0) {
    systemPrompt += '\n[Input 2: Scene Context]\nAction: Analyze lighting, perspective, shadows, and room dimensions. Maintain these environmental properties.\n';
    payload.sceneImages.forEach((data) => {
      parts.push({ inlineData: { mimeType: 'image/jpeg', data } });
    });
  }

  let goal = '\nDirective: ';
  if (payload.furnitureImages.length > 0 && payload.sceneImages.length > 0) {
    goal += 'Synthesize a photorealistic image where the Objects from Input 1 are placed into the Scene of Input 2. Match perspective, lighting, and shadows perfectly. Remove conflicting original objects from the scene if necessary to fit the new items.';
  } else {
    goal += 'Generate a high-quality scene description based on the provided inputs and concept.';
  }

  parts.push({ text: systemPrompt + goal });

  const response = await postGeminiGenerateContent(GEMINI_FLASH_TEXT_MODEL, {
    contents: [
      {
        role: 'user',
        parts,
      },
    ],
    generationConfig: {
      maxOutputTokens: 1000,
      responseModalities: ['TEXT'],
      temperature: 0.7,
    },
  });

  const text = response?.candidates?.[0]?.content?.parts?.find((part: any) => typeof part?.text === 'string')?.text;
  if (!text) {
    throw new Error('No text returned from assistant');
  }

  return text;
}

async function rewritePrompt(input: string): Promise<string> {
  const response = await postGeminiGenerateContent(GEMINI_FLASH_TEXT_MODEL, {
    contents: [
      {
        role: 'user',
        parts: [{ text: input }],
      },
    ],
    generationConfig: {
      responseModalities: ['TEXT'],
      temperature: 0.7,
    },
    systemInstruction: {
      parts: [
        {
          text: 'You are an expert AI art prompt optimizer.\n'
            + 'Task: Translate the user text to English (if it is not in English) and refine it into a high-quality, descriptive image generation prompt.\n'
            + '- Keep the original intent and subjects absolutely clear.\n'
            + '- Enhance with professional photography/art keywords (e.g., specific lighting, composition, 8k, highly detailed, texture descriptions) suitable for the context.\n'
            + '- Output ONLY the final prompt text. Do not include markdown, quotes, or introductory text.',
        },
      ],
    },
  });

  const text = response?.candidates?.[0]?.content?.parts?.find((part: any) => typeof part?.text === 'string')?.text;
  if (!text) {
    throw new Error('Empty response received from model');
  }

  return text.trim();
}

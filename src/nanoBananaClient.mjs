export const DEFAULT_MODEL = 'gemini-nano-banana-3';
export const DEFAULT_API_BASE_URL = 'https://generativelanguage.googleapis.com';
export const INTERACTIONS_PATH = '/v1beta/interactions';
export const DEFAULT_TIMEOUT_MS = 300_000;

export const ALLOWED_ASPECT_RATIOS = Object.freeze([
  '1:1', '1:4', '1:8', '2:3', '3:2', '3:4', '4:1', '4:3', '4:5', '5:4', '8:1', '9:16', '16:9', '21:9',
]);

export const ALLOWED_IMAGE_SIZES = Object.freeze(['1K', '2K', '4K', '8K']);

export const ALLOWED_THINKING_LEVELS = Object.freeze(['minimal', 'medium', 'high']);

export const ALLOWED_RASTER_MIME_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const DEFAULT_LAYER_SPECS = Object.freeze([
  Object.freeze({
    index: 0,
    id: 'layer-0',
    name: 'Sky & Horizon Backdrop',
    role: 'background',
    opaque: true,
    depthZ: -120,
    description: 'Opaque inpainted background with occluded regions reconstructed.',
  }),
  Object.freeze({
    index: 1,
    id: 'layer-1',
    name: 'Architecture & Midground',
    role: 'midground',
    opaque: false,
    depthZ: -25,
    description: 'Midground structures and scenery on a transparent RGBA cutout.',
  }),
  Object.freeze({
    index: 2,
    id: 'layer-2',
    name: 'Hero Subject',
    role: 'subject',
    opaque: false,
    depthZ: 60,
    description: 'Primary foreground subject locked to its canvas coordinates on RGBA transparency.',
  }),
  Object.freeze({
    index: 3,
    id: 'layer-3',
    name: 'Foreground Accents & Title',
    role: 'foreground',
    opaque: false,
    depthZ: 145,
    description: 'Foreground framing elements, lanterns, petals, and poster typography on RGBA transparency.',
  }),
]);

export class NanoBananaError extends Error {
  constructor(message, { status = 500, code = 'nano_banana_error', details = null } = {}) {
    super(message);
    this.name = 'NanoBananaError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function scrubSecret(text, secret) {
  if (!text) return '';
  let result = String(text);
  if (secret && secret.length >= 6) {
    result = result.split(secret).join('[REDACTED]');
  }
  return result;
}

function validateMimeType(mimeType, fallback = 'image/png') {
  const normalized = String(mimeType || fallback).trim().toLowerCase();
  if (!ALLOWED_RASTER_MIME_TYPES.includes(normalized)) {
    throw new NanoBananaError(
      `Unsupported image MIME type "${normalized}". Allowed types: ${ALLOWED_RASTER_MIME_TYPES.join(', ')}.`,
      { status: 400, code: 'invalid_mime_type' }
    );
  }
  return normalized;
}

function cleanBase64(value) {
  const stripped = String(value || '').replace(/\s+/g, '');
  if (!stripped) {
    throw new NanoBananaError('Image base64 payload cannot be empty.', {
      status: 400,
      code: 'empty_image',
    });
  }
  if (!/^[A-Za-z0-9+/=_-]+$/.test(stripped)) {
    throw new NanoBananaError('Image payload is not valid base64 data.', {
      status: 400,
      code: 'invalid_base64',
    });
  }
  return stripped;
}

export function parseDataUrl(input, fallbackMimeType = 'image/png') {
  if (typeof input !== 'string' || !input.trim()) {
    throw new NanoBananaError('Image input must be a non-empty data URL or base64 string.', {
      status: 400,
      code: 'invalid_image_input',
    });
  }
  const trimmed = input.trim();
  const dataUrlMatch = /^data:([^;,]+);base64,([\s\S]+)$/i.exec(trimmed);
  if (dataUrlMatch) {
    const mimeType = validateMimeType(dataUrlMatch[1]);
    const base64 = cleanBase64(dataUrlMatch[2]);
    return { mimeType, base64 };
  }
  if (/^data:/i.test(trimmed)) {
    throw new NanoBananaError('Only base64-encoded raster image data URLs are supported.', {
      status: 400,
      code: 'invalid_data_url',
    });
  }
  return {
    mimeType: validateMimeType(fallbackMimeType),
    base64: cleanBase64(trimmed),
  };
}

export function toDataUrl(base64, mimeType = 'image/png') {
  const validMime = validateMimeType(mimeType);
  const validData = cleanBase64(base64);
  return `data:${validMime};base64,${validData}`;
}

function validateAspectRatio(aspectRatio = '3:4') {
  const normalized = String(aspectRatio).trim();
  if (!ALLOWED_ASPECT_RATIOS.includes(normalized)) {
    throw new NanoBananaError(
      `Unsupported aspect ratio "${normalized}".`,
      { status: 400, code: 'invalid_aspect_ratio' }
    );
  }
  return normalized;
}

function validateImageSize(imageSize = '2K') {
  const normalized = String(imageSize).trim();
  if (!ALLOWED_IMAGE_SIZES.includes(normalized)) {
    throw new NanoBananaError(
      `Unsupported image size "${normalized}". Expected one of: ${ALLOWED_IMAGE_SIZES.join(', ')}.`,
      { status: 400, code: 'invalid_image_size' }
    );
  }
  return normalized;
}

function validateThinkingLevel(thinkingLevel, fallback = 'medium') {
  const normalized = String(thinkingLevel || fallback).trim().toLowerCase();
  if (!ALLOWED_THINKING_LEVELS.includes(normalized)) {
    throw new NanoBananaError(
      `Unsupported thinking_level "${normalized}".`,
      { status: 400, code: 'invalid_thinking_level' }
    );
  }
  return normalized;
}

export function buildDecomposePrompt(customPrompt = '') {
  const base = [
    'Decompose this flat poster into exactly 4 separate full-canvas pixel-registered PNG layers in order.',
    'Keep every element at its exact original canvas coordinates, perspective, lighting, and scale (do not crop, zoom, or re-center any layer).',
    'Layer 0 (first image): Clean, fully opaque inpainted background scene (sky, horizon, water, distant scenery) with occluded areas behind removed midground, hero, and foreground elements naturally reconstructed.',
    'Layer 1 (second image): Midground architecture, structures, and scenery isolated on a crisp true transparent RGBA background.',
    'Layer 2 (third image): Main hero subject isolated on a crisp true transparent RGBA background.',
    'Layer 3 (fourth image): Foreground framing accents (hanging lanterns, branches, drifting petals) and poster title typography isolated on a crisp true transparent RGBA background.',
  ].join(' ');

  const extra = String(customPrompt || '').trim();
  return extra ? `${base} Additional direction: ${extra}` : base;
}

/**
 * Builds a POST /v1beta/interactions request body for 4-layer decomposition.
 * Intentionally omits response_format.background so Layer 0 remains opaque
 * while Layers 1-3 are returned as transparent RGBA PNG cutouts.
 */
export function buildDecomposeRequest({
  imageBase64,
  mimeType = 'image/png',
  aspectRatio = '3:4',
  imageSize = '2K',
  prompt = '',
  thinkingLevel = 'high',
  model = DEFAULT_MODEL,
} = {}) {
  const validMime = validateMimeType(mimeType);
  const validData = cleanBase64(imageBase64);
  const validAspect = validateAspectRatio(aspectRatio);
  const validSize = validateImageSize(imageSize);
  const validThinking = validateThinkingLevel(thinkingLevel, 'high');

  return {
    model,
    input: [
      {
        type: 'image',
        mime_type: validMime,
        data: validData,
      },
      {
        type: 'text',
        text: buildDecomposePrompt(prompt),
      },
    ],
    generation_config: {
      thinking_level: validThinking,
    },
    response_format: {
      type: 'image',
      aspect_ratio: validAspect,
      mime_type: 'image/png',
      image_size: validSize,
    },
  };
}

/**
 * Builds a POST /v1beta/interactions request body for editing a single layer in place.
 * Uses background: "opaque" for Layer 0 and background: "transparent" for Layers 1-3,
 * always paired with mime_type: "image/png" to satisfy the v1beta contract.
 */
export function buildEditLayerRequest({
  layerImageBase64,
  layerMimeType = 'image/png',
  prompt,
  layerIndex = 2,
  aspectRatio = '3:4',
  imageSize = '2K',
  referencePosterBase64,
  referencePosterMimeType = 'image/png',
  thinkingLevel = 'medium',
  model = DEFAULT_MODEL,
} = {}) {
  const trimmedPrompt = String(prompt || '').trim();
  if (!trimmedPrompt) {
    throw new NanoBananaError('Layer edit prompt cannot be empty.', {
      status: 400,
      code: 'empty_prompt',
    });
  }

  const index = Number(layerIndex);
  if (!Number.isInteger(index) || index < 0 || index > 3) {
    throw new NanoBananaError('layerIndex must be an integer between 0 and 3.', {
      status: 400,
      code: 'invalid_layer_index',
    });
  }

  const validLayerMime = validateMimeType(layerMimeType);
  const validLayerData = cleanBase64(layerImageBase64);
  const validAspect = validateAspectRatio(aspectRatio);
  const validSize = validateImageSize(imageSize);
  const validThinking = validateThinkingLevel(thinkingLevel, 'medium');
  const isOpaqueLayer = index === 0;

  const input = [
    {
      type: 'image',
      mime_type: validLayerMime,
      data: validLayerData,
    },
  ];

  if (referencePosterBase64) {
    input.push({
      type: 'image',
      mime_type: validateMimeType(referencePosterMimeType),
      data: cleanBase64(referencePosterBase64),
    });
  }

  const transparencyRule = isOpaqueLayer
    ? 'Keep the entire canvas completely opaque with no transparency.'
    : 'Preserve a crisp true transparent RGBA background with clean silhouette edges and no checkerboard or solid backdrop.';

  const referenceRule = referencePosterBase64
    ? 'Use the second image only as a lighting and composition reference.'
    : '';

  const fullText = [
    `Edit Layer ${index} in place while preserving exact canvas coordinates, scale, perspective, and poster lighting.`,
    `Requested edit: ${trimmedPrompt}`,
    transparencyRule,
    referenceRule,
    'Return exactly one full-canvas PNG image.',
  ]
    .filter(Boolean)
    .join(' ');

  input.push({
    type: 'text',
    text: fullText,
  });

  return {
    model,
    input,
    generation_config: {
      thinking_level: validThinking,
    },
    response_format: {
      type: 'image',
      mime_type: 'image/png',
      aspect_ratio: validAspect,
      image_size: validSize,
      background: isOpaqueLayer ? 'opaque' : 'transparent',
    },
  };
}

/**
 * Extracts final image blocks from an Interactions API response.
 * Explicitly skips thought steps so intermediate thinking images are never returned.
 */
export function extractImagesFromInteraction(response) {
  if (!response || typeof response !== 'object') {
    return [];
  }

  const images = [];

  if (Array.isArray(response.steps)) {
    for (const step of response.steps) {
      if (!step || step.type !== 'model_output') continue;
      if (!Array.isArray(step.content)) continue;
      for (const item of step.content) {
        if (item && item.type === 'image' && typeof item.data === 'string' && item.data.trim()) {
          images.push({
            mimeType: item.mime_type || item.mimeType || 'image/png',
            data: item.data.replace(/\s+/g, ''),
          });
        }
      }
    }
    return images;
  }

  if (Array.isArray(response.outputs)) {
    for (const item of response.outputs) {
      if (!item || item.type === 'thought') continue;
      if (item.type === 'image' && typeof item.data === 'string' && item.data.trim()) {
        images.push({
          mimeType: item.mime_type || item.mimeType || 'image/png',
          data: item.data.replace(/\s+/g, ''),
        });
      }
    }
    if (images.length > 0) return images;
  }

  if (
    response.output_image &&
    typeof response.output_image.data === 'string' &&
    response.output_image.data.trim()
  ) {
    images.push({
      mimeType: response.output_image.mime_type || response.output_image.mimeType || 'image/png',
      data: response.output_image.data.replace(/\s+/g, ''),
    });
  }

  return images;
}

export function createNanoBananaClient({
  apiKey,
  baseUrl = DEFAULT_API_BASE_URL,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  model = DEFAULT_MODEL,
} = {}) {
  const normalizedBaseUrl = String(baseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');

  function resolveApiKey(overrideKey) {
    const resolved = String(overrideKey ?? apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    if (!resolved) {
      throw new NanoBananaError(
        'GEMINI_API_KEY is required for live Gemini Nano Banana 3 requests. Use the bundled Kyoto sample and Calico Cat / Shiba Inu preview for zero-key exploration.',
        { status: 401, code: 'missing_api_key' }
      );
    }
    return resolved;
  }

  async function postInteraction(body, { apiKey: overrideKey } = {}) {
    if (typeof fetchImpl !== 'function') {
      throw new NanoBananaError('No fetch implementation available.', {
        status: 500,
        code: 'missing_fetch',
      });
    }

    const resolvedKey = resolveApiKey(overrideKey);
    const url = `${normalizedBaseUrl}${INTERACTIONS_PATH}`;

    let response;
    try {
      response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': resolvedKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw new NanoBananaError(
        isTimeout
          ? `Gemini Interactions API request timed out after ${timeoutMs}ms.`
          : `Failed to reach Gemini Interactions API: ${scrubSecret(err?.message, resolvedKey)}`,
        {
          status: isTimeout ? 504 : 502,
          code: isTimeout ? 'deadline_exceeded' : 'network_error',
        }
      );
    }

    let payload = null;
    const text = await response.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { raw: scrubSecret(text.slice(0, 500), resolvedKey) };
      }
    }

    if (!response.ok) {
      const apiErr = payload?.error || {};
      const message = scrubSecret(
        apiErr.message || `Gemini Interactions API returned HTTP ${response.status}.`,
        resolvedKey
      );
      throw new NanoBananaError(message, {
        status: response.status,
        code: apiErr.code || 'api_error',
        details: apiErr.details || null,
      });
    }

    return payload || {};
  }

  async function decomposePoster({
    image,
    mimeType = 'image/png',
    aspectRatio = '3:4',
    imageSize = '2K',
    prompt = '',
    thinkingLevel = 'high',
    apiKey: overrideKey,
  } = {}) {
    const parsed = parseDataUrl(image, mimeType);
    const requestBody = buildDecomposeRequest({
      imageBase64: parsed.base64,
      mimeType: parsed.mimeType,
      aspectRatio,
      imageSize,
      prompt,
      thinkingLevel,
      model,
    });

    const interaction = await postInteraction(requestBody, { apiKey: overrideKey });
    const extracted = extractImagesFromInteraction(interaction);

    if (extracted.length < 4) {
      throw new NanoBananaError(
        `Expected 4 decomposed PNG layers from ${model}, but received ${extracted.length}.`,
        { status: 502, code: 'insufficient_layers', details: { received: extracted.length } }
      );
    }

    const layers = DEFAULT_LAYER_SPECS.map((spec, idx) => {
      const img = extracted[idx];
      return {
        index: spec.index,
        id: spec.id,
        name: spec.name,
        role: spec.role,
        opaque: spec.opaque,
        depthZ: spec.depthZ,
        mimeType: validateMimeType(img.mimeType, 'image/png'),
        dataUrl: toDataUrl(img.data, img.mimeType || 'image/png'),
      };
    });

    return {
      interactionId: interaction.id || null,
      model: interaction.model || model,
      aspectRatio: requestBody.response_format.aspect_ratio,
      layers,
    };
  }

  async function editLayer({
    layerImage,
    layerMimeType = 'image/png',
    layerIndex = 2,
    prompt,
    aspectRatio = '3:4',
    imageSize = '2K',
    referencePoster,
    referencePosterMimeType = 'image/png',
    thinkingLevel = 'medium',
    apiKey: overrideKey,
  } = {}) {
    const parsedLayer = parseDataUrl(layerImage, layerMimeType);
    const parsedRef = referencePoster
      ? parseDataUrl(referencePoster, referencePosterMimeType)
      : null;

    const requestBody = buildEditLayerRequest({
      layerImageBase64: parsedLayer.base64,
      layerMimeType: parsedLayer.mimeType,
      prompt,
      layerIndex,
      aspectRatio,
      imageSize,
      referencePosterBase64: parsedRef?.base64,
      referencePosterMimeType: parsedRef?.mimeType,
      thinkingLevel,
      model,
    });

    const interaction = await postInteraction(requestBody, { apiKey: overrideKey });
    const extracted = extractImagesFromInteraction(interaction);

    if (extracted.length === 0) {
      throw new NanoBananaError(
        `Model ${model} completed without returning an edited image.`,
        { status: 502, code: 'no_image' }
      );
    }

    const finalImage = extracted[extracted.length - 1];
    const mimeType = validateMimeType(finalImage.mimeType, 'image/png');
    const numericIndex = Number(layerIndex);

    return {
      interactionId: interaction.id || null,
      model: interaction.model || model,
      layerIndex: numericIndex,
      opaque: numericIndex === 0,
      mimeType,
      dataUrl: toDataUrl(finalImage.data, mimeType),
    };
  }

  return {
    model,
    baseUrl: normalizedBaseUrl,
    hasApiKey: () => Boolean(String(apiKey ?? process.env.GEMINI_API_KEY ?? '').trim()),
    decomposePoster,
    editLayer,
  };
}

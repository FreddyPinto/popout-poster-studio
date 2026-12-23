import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MODEL,
  INTERACTIONS_PATH,
  NanoBananaError,
  buildDecomposeRequest,
  buildEditLayerRequest,
  createNanoBananaClient,
  extractImagesFromInteraction,
  parseDataUrl,
  toDataUrl,
} from '../src/nanoBananaClient.mjs';

const SAMPLE_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SAMPLE_DATA_URL = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;

test('parseDataUrl and toDataUrl validate raster MIME types', () => {
  const parsed = parseDataUrl(SAMPLE_DATA_URL);
  assert.equal(parsed.mimeType, 'image/png');
  assert.equal(parsed.base64, SAMPLE_PNG_BASE64);
  assert.equal(toDataUrl(SAMPLE_PNG_BASE64, 'image/png'), SAMPLE_DATA_URL);

  assert.throws(() => parseDataUrl('data:image/svg+xml;base64,PHN2Zz4='), NanoBananaError);
  assert.throws(() => parseDataUrl('data:image/png;notbase64,abc'), NanoBananaError);
  assert.throws(() => parseDataUrl(''), NanoBananaError);
});

test('buildDecomposeRequest omits background transparent so Layer 0 stays opaque', () => {
  const req = buildDecomposeRequest({
    imageBase64: SAMPLE_PNG_BASE64,
    mimeType: 'image/png',
    aspectRatio: '3:4',
    imageSize: '2K',
  });

  assert.equal(req.model, DEFAULT_MODEL);
  assert.equal(req.model, 'gemini-nano-banana-3');
  assert.equal(req.generation_config.thinking_level, 'high');
  assert.equal(req.response_format.type, 'image');
  assert.equal(req.response_format.mime_type, 'image/png');
  assert.equal(req.response_format.aspect_ratio, '3:4');
  assert.equal(req.response_format.image_size, '2K');
  assert.equal('background' in req.response_format, false);
  assert.equal(req.input[0].type, 'image');
  assert.equal(req.input[1].type, 'text');
  assert.match(req.input[1].text, /Layer 0/i);
  assert.match(req.input[1].text, /Layer 3/i);
});

test('buildEditLayerRequest sets opaque for Layer 0 and transparent PNG for Layers 1-3', () => {
  const bgReq = buildEditLayerRequest({
    layerImageBase64: SAMPLE_PNG_BASE64,
    layerIndex: 0,
    prompt: 'Warm lantern dusk sky',
  });
  assert.equal(bgReq.response_format.background, 'opaque');
  assert.equal(bgReq.response_format.mime_type, 'image/png');

  const fgReq = buildEditLayerRequest({
    layerImageBase64: SAMPLE_PNG_BASE64,
    layerMimeType: 'image/jpeg',
    layerIndex: 2,
    prompt: 'Swap calico cat for Shiba Inu',
    referencePosterBase64: SAMPLE_PNG_BASE64,
  });
  assert.equal(fgReq.response_format.background, 'transparent');
  assert.equal(fgReq.response_format.mime_type, 'image/png');
  assert.equal(fgReq.input.length, 3);
  assert.equal(fgReq.input[2].type, 'text');

  assert.throws(
    () => buildEditLayerRequest({ layerImageBase64: SAMPLE_PNG_BASE64, layerIndex: 4, prompt: 'x' }),
    NanoBananaError
  );
  assert.throws(
    () => buildEditLayerRequest({ layerImageBase64: SAMPLE_PNG_BASE64, layerIndex: 2, prompt: '   ' }),
    NanoBananaError
  );
});

test('extractImagesFromInteraction ignores thought steps and preserves model_output order', () => {
  const response = {
    id: 'int_123',
    steps: [
      {
        type: 'thought',
        content: [{ type: 'image', mime_type: 'image/png', data: 'THOUGHT_IMG' }],
      },
      {
        type: 'model_output',
        content: [
          { type: 'text', text: 'Here are 4 layers.' },
          { type: 'image', mime_type: 'image/png', data: 'LAYER_0' },
          { type: 'image', mime_type: 'image/png', data: 'LAYER_1' },
          { type: 'image', mime_type: 'image/png', data: 'LAYER_2' },
          { type: 'image', mime_type: 'image/png', data: 'LAYER_3' },
        ],
      },
    ],
  };

  const imgs = extractImagesFromInteraction(response);
  assert.equal(imgs.length, 4);
  assert.deepEqual(
    imgs.map((i) => i.data),
    ['LAYER_0', 'LAYER_1', 'LAYER_2', 'LAYER_3']
  );
});

test('createNanoBananaClient calls /v1beta/interactions for decomposePoster and editLayer', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    const body = JSON.parse(init.body);
    if (body.generation_config?.thinking_level === 'high') {
      return new Response(
        JSON.stringify({
          id: 'int_decomp',
          model: DEFAULT_MODEL,
          steps: [
            { type: 'thought', content: [{ type: 'image', mime_type: 'image/png', data: 'SKIP' }] },
            {
              type: 'model_output',
              content: [0, 1, 2, 3].map((i) => ({
                type: 'image',
                mime_type: 'image/png',
                data: Buffer.from(`layer-${i}`).toString('base64'),
              })),
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        id: 'int_edit',
        model: DEFAULT_MODEL,
        steps: [
          {
            type: 'model_output',
            content: [
              {
                type: 'image',
                mime_type: 'image/png',
                data: Buffer.from('edited-shiba').toString('base64'),
              },
            ],
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const client = createNanoBananaClient({
    apiKey: 'secret-test-key-999999',
    fetchImpl: fakeFetch,
  });

  const split = await client.decomposePoster({ image: SAMPLE_DATA_URL, aspectRatio: '3:4' });
  assert.equal(calls[0].url, `https://generativelanguage.googleapis.com${INTERACTIONS_PATH}`);
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'secret-test-key-999999');
  assert.equal(split.layers.length, 4);
  assert.equal(split.layers[0].opaque, true);
  assert.equal(split.layers[1].opaque, false);
  assert.equal(split.layers[2].opaque, false);
  assert.equal(split.layers[3].opaque, false);

  const edited = await client.editLayer({
    layerImage: SAMPLE_DATA_URL,
    layerIndex: 2,
    prompt: 'Swap calico cat for Shiba Inu',
  });
  assert.equal(edited.layerIndex, 2);
  assert.equal(edited.opaque, false);
  assert.match(edited.dataUrl, /^data:image\/png;base64,/);
});

test('createNanoBananaClient rejects missing API key and scrubs keys from errors', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const noKeyClient = createNanoBananaClient({ apiKey: '', fetchImpl: async () => new Response() });
    await assert.rejects(
      () => noKeyClient.decomposePoster({ image: SAMPLE_DATA_URL }),
      (err) => err instanceof NanoBananaError && err.code === 'missing_api_key' && err.status === 401
    );

    const secret = 'AIzaSECRETKEY123456789';
    const leakyClient = createNanoBananaClient({
      apiKey: secret,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: { code: 'invalid_request', message: `Bad key ${secret}` } }),
          { status: 400 }
        ),
    });
    await assert.rejects(
      () => leakyClient.editLayer({ layerImage: SAMPLE_DATA_URL, layerIndex: 2, prompt: 'test' }),
      (err) => err instanceof NanoBananaError && !err.message.includes(secret) && err.message.includes('[REDACTED]')
    );
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('decomposePoster fails cleanly when fewer than 4 layers are returned', async () => {
  const client = createNanoBananaClient({
    apiKey: 'valid-key-123456',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          id: 'int_short',
          steps: [
            {
              type: 'model_output',
              content: [{ type: 'image', mime_type: 'image/png', data: SAMPLE_PNG_BASE64 }],
            },
          ],
        }),
        { status: 200 }
      ),
  });

  await assert.rejects(
    () => client.decomposePoster({ image: SAMPLE_DATA_URL }),
    (err) => err instanceof NanoBananaError && err.code === 'insufficient_layers'
  );
});

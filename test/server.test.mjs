import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createAppServer, SECURITY_HEADERS } from '../server.mjs';

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function createMockClient() {
  return {
    model: 'gemini-nano-banana-3',
    hasApiKey: () => true,
    async decomposePoster({ aspectRatio }) {
      return {
        interactionId: 'mock_decomp',
        model: 'gemini-nano-banana-3',
        aspectRatio,
        layers: [0, 1, 2, 3].map((idx) => ({
          index: idx,
          id: `layer-${idx}`,
          name: `Layer ${idx}`,
          role: idx === 0 ? 'background' : 'cutout',
          opaque: idx === 0,
          depthZ: -120 + idx * 85,
          mimeType: 'image/png',
          dataUrl: TINY_PNG,
        })),
      };
    },
    async editLayer({ layerIndex, prompt }) {
      return {
        interactionId: 'mock_edit',
        model: 'gemini-nano-banana-3',
        layerIndex,
        opaque: layerIndex === 0,
        mimeType: 'image/png',
        dataUrl: TINY_PNG,
        echoedPrompt: prompt,
      };
    },
  };
}

async function withServer(fn) {
  const server = createAppServer({
    nanoBananaClient: createMockClient(),
    host: '127.0.0.1',
    port: 0,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('server serves index.html and static assets with strict CSP headers', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-security-policy'), SECURITY_HEADERS['Content-Security-Policy']);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    const html = await res.text();
    assert.match(html, /Pop-Out Poster Studio/);
    assert.match(html, /Warm Lantern/);
    assert.match(html, /Moonlit Mist/);
    assert.match(html, /Studio Print/);
    assert.match(html, /Calico Cat/);
    assert.match(html, /Shiba Inu/);
    assert.match(html, /Paper Theater/);
    assert.match(html, /id="btn-paper-theater"/);
    assert.match(html, /id="shadow-box"/);
    assert.match(html, /Phone Tilt/);
    assert.match(html, /id="btn-phone-tilt"/);
    assert.match(html, /Center View/);
    assert.match(html, /id="btn-center-view"/);
    assert.match(html, /Save Layer Strip/);
    assert.match(html, /id="btn-export-strip"/);
    assert.match(html, /Save Web Card/);

    const motionRes = await fetch(`${baseUrl}/motionTilt.js`);
    assert.equal(motionRes.status, 200);
    assert.match(motionRes.headers.get('content-type') || '', /text\/javascript/);
    assert.equal(motionRes.headers.get('content-security-policy'), SECURITY_HEADERS['Content-Security-Policy']);

    const stripRes = await fetch(`${baseUrl}/layerStrip.js`);
    assert.equal(stripRes.status, 200);
    assert.match(stripRes.headers.get('content-type') || '', /text\/javascript/);
    assert.equal(stripRes.headers.get('content-security-policy'), SECURITY_HEADERS['Content-Security-Policy']);

    const sampleRes = await fetch(`${baseUrl}/samples/kyoto/layer-2-shiba-inu.png`);
    assert.equal(sampleRes.status, 200);
    assert.equal(sampleRes.headers.get('content-type'), 'image/png');
    assert.equal(sampleRes.headers.get('x-content-type-options'), 'nosniff');

    const traversalRes = await fetch(`${baseUrl}/samples/%2e%2e/server.mjs`);
    assert.ok(traversalRes.status === 403 || traversalRes.status === 404);
  });
});

test('server handles /api/health, /api/samples, /api/decompose, /api/edit-layer, and /api/export-html', async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.model, 'gemini-nano-banana-3');
    assert.equal(health.apiEndpoint, '/v1beta/interactions');
    assert.equal(health.hasApiKey, true);

    const samplesRes = await fetch(`${baseUrl}/api/samples`);
    assert.equal(samplesRes.status, 200);
    const samplesData = await samplesRes.json();
    assert.equal(samplesData.samples[0].layers.length, 4);

    const decompRes = await fetch(`${baseUrl}/api/decompose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: '/samples/kyoto/flat-original.png', aspectRatio: '3:4' }),
    });
    assert.equal(decompRes.status, 200);
    const decomp = await decompRes.json();
    assert.equal(decomp.ok, true);
    assert.equal(decomp.layers.length, 4);
    assert.equal(decomp.layers[0].opaque, true);

    const editRes = await fetch(`${baseUrl}/api/edit-layer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        layerImage: '/samples/kyoto/layer-2-calico-cat.png',
        layerIndex: 2,
        prompt: 'Swap calico cat for Shiba Inu',
      }),
    });
    assert.equal(editRes.status, 200);
    const edited = await editRes.json();
    assert.equal(edited.ok, true);
    assert.equal(edited.layerIndex, 2);
    assert.equal(edited.opaque, false);

    const exportRes = await fetch(`${baseUrl}/api/export-html`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Kyoto <Test>',
        subtitle: 'Unit Test Card',
        lighting: 'studio-print',
        spread: true,
        paperTheater: true,
        layers: [
          { index: 0, name: 'Backdrop', opaque: true, depthZ: -120, url: '/samples/kyoto/layer-0-background.png' },
          { index: 2, name: 'Shiba', opaque: false, depthZ: 60, url: '/samples/kyoto/layer-2-shiba-inu.png' },
        ],
      }),
    });
    assert.equal(exportRes.status, 200);
    assert.match(exportRes.headers.get('content-type') || '', /^text\/html/);
    assert.match(exportRes.headers.get('content-disposition') || '', /kyoto-test-3d-card\.html/);
    const exportedHtml = await exportRes.text();
    assert.match(exportedHtml, /Kyoto &lt;Test&gt;/);
    assert.match(exportedHtml, /data-paper-theater="true"/);
    assert.match(exportedHtml, /data:image\/png;base64,/);

    const badJsonRes = await fetch(`${baseUrl}/api/decompose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    assert.equal(badJsonRes.status, 400);

    const wrongMethodRes = await fetch(`${baseUrl}/api/decompose`, { method: 'GET' });
    assert.equal(wrongMethodRes.status, 405);
  });
});

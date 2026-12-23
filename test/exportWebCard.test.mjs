import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWebCardHtml,
  escapeHtml,
  escapeJsonForScript,
  sanitizeFilenameSlug,
  validateLayerDataUrl,
} from '../src/exportWebCard.mjs';

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('escapeHtml and escapeJsonForScript neutralize XSS payloads', () => {
  assert.equal(escapeHtml('<script>"\'&'), '&lt;script&gt;&quot;&#39;&amp;');
  const json = escapeJsonForScript({ title: '</script><img src=x onerror=alert(1)>' });
  assert.equal(json.includes('</script>'), false);
  assert.match(json, /\\u003c\/script\\u003e/);
});

test('validateLayerDataUrl only accepts raster base64 data URLs', () => {
  assert.equal(validateLayerDataUrl(TINY_PNG), TINY_PNG);
  assert.throws(() => validateLayerDataUrl('https://evil.example/a.png'));
  assert.throws(() => validateLayerDataUrl('javascript:alert(1)'));
  assert.throws(() => validateLayerDataUrl('data:image/svg+xml;base64,PHN2Zz4='));
});

test('sanitizeFilenameSlug produces safe download names', () => {
  assert.equal(sanitizeFilenameSlug('Kyoto Nights: Edition #04!'), 'kyoto-nights-edition-04');
  assert.equal(sanitizeFilenameSlug('***'), 'poster');
});

test('buildWebCardHtml outputs self-contained escaped interactive HTML5 card', () => {
  const html = buildWebCardHtml({
    title: 'Kyoto <script>alert(1)</script>',
    subtitle: 'Edition "04" & Moonlit',
    lighting: 'moonlit-mist',
    spread: true,
    paperTheater: true,
    layers: [
      { index: 0, name: 'Sky <b>Bg</b>', depthZ: -120, opaque: true, visible: true, dataUrl: TINY_PNG },
      { index: 1, name: 'Pagoda', depthZ: -25, opaque: false, visible: true, dataUrl: TINY_PNG },
    ],
  });

  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /data-lighting="moonlit-mist"/);
  assert.match(html, /data-paper-theater="true"/);
  assert.match(html, /class="is-spread"/);
  assert.match(html, /class="shadow-box\b/);
  assert.match(html, /id="btn-paper-theater" aria-pressed="true"/);
  assert.match(html, /class="paper-shadow-plane" data-for-index="1"/);
  assert.equal(html.includes('data-for-index="0"'), false);
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.match(html, /Kyoto &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Edition &quot;04&quot; &amp; Moonlit/);
  assert.match(html, /Sky &lt;b&gt;Bg&lt;\/b&gt;/);
  assert.match(html, /Warm Lantern/);
  assert.match(html, /Moonlit Mist/);
  assert.match(html, /Studio Print/);
  assert.match(html, /Paper Theater/);
  assert.match(html, /id="btn-phone-tilt"/);
  assert.match(html, /Phone Tilt/);
  assert.match(html, /id="btn-center-view"/);
  assert.match(html, /Center View/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_SAMPLES_DIR,
  loadBundledSamples,
  resolveBundledAssetDataUrl,
  resolveSafeSamplePath,
} from '../src/samples.mjs';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readPngHeader(buf) {
  assert.ok(buf.length >= 26, 'PNG buffer too short');
  assert.ok(buf.subarray(0, 8).equals(PNG_SIGNATURE), 'Invalid PNG signature');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf.readUInt8(25); // 2=RGB (opaque), 6=RGBA
  return { width, height, colorType };
}

test('loadBundledSamples returns Kyoto 4-layer sample and Layer 2 variants', async () => {
  const samples = await loadBundledSamples();
  assert.equal(samples.length, 1);

  const kyoto = samples[0];
  assert.equal(kyoto.id, 'kyoto-nights');
  assert.equal(kyoto.layers.length, 4);
  assert.equal(kyoto.layers[0].opaque, true);
  assert.equal(kyoto.layers[1].opaque, false);
  assert.equal(kyoto.layers[2].opaque, false);
  assert.equal(kyoto.layers[3].opaque, false);

  const variantIds = kyoto.layer2Variants.map((v) => v.id);
  assert.deepEqual(variantIds, ['calico-cat', 'shiba-inu']);
});

test('bundled Kyoto PNG assets have valid dimensions and RGBA transparency on cutout layers', async () => {
  const samples = await loadBundledSamples();
  const kyoto = samples[0];

  const flatPath = resolveSafeSamplePath(kyoto.flatOriginalUrl, DEFAULT_SAMPLES_DIR);
  const flatHeader = readPngHeader(await readFile(flatPath));
  assert.equal(flatHeader.width, 768);
  assert.equal(flatHeader.height, 1024);

  const l0Path = resolveSafeSamplePath(kyoto.layers[0].url, DEFAULT_SAMPLES_DIR);
  const l0Header = readPngHeader(await readFile(l0Path));
  assert.equal(l0Header.width, 768);
  assert.equal(l0Header.height, 1024);
  assert.equal(l0Header.colorType, 2, 'Layer 0 should be opaque RGB PNG');

  for (const idx of [1, 2, 3]) {
    const p = resolveSafeSamplePath(kyoto.layers[idx].url, DEFAULT_SAMPLES_DIR);
    const h = readPngHeader(await readFile(p));
    assert.equal(h.width, 768);
    assert.equal(h.height, 1024);
    assert.equal(h.colorType, 6, `Layer ${idx} must be RGBA PNG`);
  }

  for (const variant of kyoto.layer2Variants) {
    const p = resolveSafeSamplePath(variant.url, DEFAULT_SAMPLES_DIR);
    const h = readPngHeader(await readFile(p));
    assert.equal(h.width, 768);
    assert.equal(h.height, 1024);
    assert.equal(h.colorType, 6, `Variant ${variant.id} must be RGBA PNG`);
  }
});

test('resolveBundledAssetDataUrl blocks path traversal and returns PNG data URLs', async () => {
  const dataUrl = await resolveBundledAssetDataUrl('/samples/kyoto/layer-2-shiba-inu.png');
  assert.match(dataUrl, /^data:image\/png;base64,[A-Za-z0-9+/=]+$/);

  assert.throws(() => resolveSafeSamplePath('/samples/../../package.json'));
  assert.throws(() => resolveSafeSamplePath('/samples/kyoto/%2e%2e/%2e%2e/server.mjs'));
  assert.throws(() => resolveSafeSamplePath('/samples/kyoto/layer-0-background.png\0.txt'));
  assert.throws(() => resolveSafeSamplePath('/etc/passwd'));
});

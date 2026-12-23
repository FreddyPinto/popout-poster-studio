import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SAMPLES_DIR = path.resolve(__dirname, '..', 'samples');

const KYOTO_SAMPLE_DEFINITION = Object.freeze({
  id: 'kyoto-nights',
  title: 'Kyoto Nights',
  subtitle: 'Lantern & Sakura Edition · 04',
  description: 'A pixel-registered 4-layer Kyoto twilight poster with opaque sky backdrop and three transparent RGBA cutouts.',
  aspectRatio: '3:4',
  width: 768,
  height: 1024,
  defaultLighting: 'warm-lantern',
  flatOriginalUrl: '/samples/kyoto/flat-original.png',
  defaultLayer2Variant: 'calico-cat',
  layers: Object.freeze([
    Object.freeze({
      index: 0,
      id: 'layer-0',
      name: 'Sky & Horizon Backdrop',
      role: 'background',
      opaque: true,
      depthZ: -120,
      url: '/samples/kyoto/layer-0-background.png',
      description: 'Opaque harvest moon dusk sky, Higashiyama ridges, and reflective canal water.',
    }),
    Object.freeze({
      index: 1,
      id: 'layer-1',
      name: 'Pagoda & Vermilion Bridge',
      role: 'midground',
      opaque: false,
      depthZ: -25,
      url: '/samples/kyoto/layer-1-architecture.png',
      description: 'Five-tier Yasaka pagoda, torii gate, stone toro lantern, bridge, and black pines on transparent RGBA.',
    }),
    Object.freeze({
      index: 2,
      id: 'layer-2',
      name: 'Calico Cat Guardian',
      role: 'subject',
      opaque: false,
      depthZ: 60,
      url: '/samples/kyoto/layer-2-calico-cat.png',
      description: 'Seated calico cat with braided crimson collar and brass bell on the mossy stone parapet.',
    }),
    Object.freeze({
      index: 3,
      id: 'layer-3',
      name: 'Chochin Lantern & Title',
      role: 'foreground',
      opaque: false,
      depthZ: 145,
      url: '/samples/kyoto/layer-3-lantern-title.png',
      description: 'Overhanging sakura boughs, glowing chochin lantern halo, drifting petals, and Kyoto Nights lettering.',
    }),
  ]),
  layer2Variants: Object.freeze([
    Object.freeze({
      id: 'calico-cat',
      label: 'Calico Cat',
      layerName: 'Calico Cat Guardian',
      url: '/samples/kyoto/layer-2-calico-cat.png',
      defaultPrompt:
        'Replace the subject on the mossy stone parapet with a seated calico cat wearing a braided crimson collar and brass suzu bell, warm lantern rim lighting.',
    }),
    Object.freeze({
      id: 'shiba-inu',
      label: 'Shiba Inu',
      layerName: 'Shiba Inu Guardian',
      url: '/samples/kyoto/layer-2-shiba-inu.png',
      defaultPrompt:
        'Swap the calico cat on the mossy stone parapet for a cheerful sesame-red Shiba Inu wearing a crimson karakusa neckerchief with a brass bell, same pose and lantern rim light.',
    }),
  ]),
});

export async function loadBundledSamples({ samplesDir = DEFAULT_SAMPLES_DIR } = {}) {
  const requiredFiles = [
    'kyoto/flat-original.png',
    'kyoto/layer-0-background.png',
    'kyoto/layer-1-architecture.png',
    'kyoto/layer-2-calico-cat.png',
    'kyoto/layer-2-shiba-inu.png',
    'kyoto/layer-3-lantern-title.png',
  ];

  const available = [];
  for (const rel of requiredFiles) {
    try {
      await access(path.join(samplesDir, rel));
      available.push(rel);
    } catch {
      // Missing sample asset handled below
    }
  }

  if (available.length !== requiredFiles.length) {
    throw new Error(
      `Bundled Kyoto sample assets are incomplete. Found ${available.length}/${requiredFiles.length} PNG files in ${samplesDir}.`
    );
  }

  return [
    {
      ...KYOTO_SAMPLE_DEFINITION,
      layers: KYOTO_SAMPLE_DEFINITION.layers.map((layer) => ({ ...layer })),
      layer2Variants: KYOTO_SAMPLE_DEFINITION.layer2Variants.map((variant) => ({ ...variant })),
    },
  ];
}

export function resolveSafeSamplePath(assetUrl, samplesDir = DEFAULT_SAMPLES_DIR) {
  if (typeof assetUrl !== 'string' || !assetUrl.startsWith('/samples/')) {
    throw new Error(`Invalid bundled sample asset URL: "${assetUrl}".`);
  }
  if (assetUrl.includes('\0')) {
    throw new Error('Sample asset URL contains a null byte.');
  }

  let decoded;
  try {
    decoded = decodeURIComponent(assetUrl.slice('/samples/'.length));
  } catch {
    throw new Error('Malformed percent-encoding in sample asset URL.');
  }

  if (decoded.includes('\0')) {
    throw new Error('Sample asset path contains a null byte.');
  }

  const root = path.resolve(samplesDir);
  const candidate = path.resolve(root, decoded);
  const rel = path.relative(root, candidate);

  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Blocked sample path traversal attempt: "${assetUrl}".`);
  }

  return candidate;
}

const MIME_BY_EXT = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
});

export async function resolveBundledAssetDataUrl(assetUrl, { samplesDir = DEFAULT_SAMPLES_DIR } = {}) {
  const fullPath = resolveSafeSamplePath(assetUrl, samplesDir);
  const ext = path.extname(fullPath).toLowerCase();
  const mimeType = MIME_BY_EXT[ext];
  if (!mimeType) {
    throw new Error(`Unsupported bundled sample file type: "${ext}".`);
  }
  const buffer = await readFile(fullPath);
  return `data:${mimeType};base64,${buffer.toString('base64')}`;
}

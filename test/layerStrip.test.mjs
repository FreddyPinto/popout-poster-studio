import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLayerStripFilename,
  computeLayerStripLayout,
  renderLayerStripToCanvas,
} from '../public/layerStrip.js';

function createMockCanvas() {
  const texts = [];
  const images = [];
  let fillRectCount = 0;

  const gradient = { addColorStop() {} };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    clip() {},
    fill() {},
    stroke() {},
    createLinearGradient() {
      return gradient;
    },
    createRadialGradient() {
      return gradient;
    },
    fillRect() {
      fillRectCount += 1;
    },
    drawImage(img, x, y, w, h) {
      images.push({ img, x, y, w, h });
    },
    measureText(str) {
      return { width: String(str).length * 7 };
    },
    fillText(text, x, y) {
      texts.push({ text, x, y });
    },
  };

  return {
    width: 0,
    height: 0,
    getContext(type) {
      return type === '2d' ? ctx : null;
    },
    _recorded: {
      texts,
      images,
      get fillRectCount() {
        return fillRectCount;
      },
    },
  };
}

test('buildLayerStripFilename sanitizes titles and falls back cleanly', () => {
  assert.equal(buildLayerStripFilename('Kyoto Nights: Edition #04!'), 'kyoto-nights-edition-04-layer-strip.png');
  assert.equal(buildLayerStripFilename('***'), 'poster-layer-strip.png');
  assert.equal(buildLayerStripFilename(''), 'poster-layer-strip.png');
});

test('computeLayerStripLayout arranges original poster followed by separated layers left to right', () => {
  const layout = computeLayerStripLayout({ layerCount: 4 });
  assert.equal(layout.cards.length, 5);
  assert.equal(layout.cards[0].kind, 'original');
  assert.ok(layout.width > layout.height, 'strip must be horizontal');
  assert.ok(layout.arrow !== null);

  for (let i = 1; i < layout.cards.length; i += 1) {
    assert.equal(layout.cards[i].kind, 'layer');
    assert.ok(
      layout.cards[i].x > layout.cards[i - 1].x + layout.cards[i - 1].width,
      `card ${i} must sit strictly to the right of card ${i - 1} without overlapping`
    );
  }

  const origRight = layout.cards[0].x + layout.cards[0].width;
  const firstLayerLeft = layout.cards[1].x;
  assert.equal(layout.arrow.x, (origRight + firstLayerLeft) / 2);

  const ratio = layout.cards[0].imageRect.width / layout.cards[0].imageRect.height;
  assert.ok(Math.abs(ratio - 3 / 4) < 0.01);
});

test('renderLayerStripToCanvas draws original poster, checkerboard tiles, and labeled layer cards', () => {
  const canvas = createMockCanvas();
  const makeImg = (id) => ({ id, naturalWidth: 768, naturalHeight: 1024 });

  const result = renderLayerStripToCanvas(canvas, {
    title: 'Kyoto Nights',
    subtitle: 'Lantern & Sakura Edition · 04',
    lighting: 'warm-lantern',
    flatImage: makeImg('flat'),
    layers: [
      { index: 3, name: 'Chochin Lantern & Title', opaque: false, image: makeImg('l3') },
      { index: 0, name: 'Sky & Horizon Backdrop', opaque: true, image: makeImg('l0') },
      { index: 2, name: 'Shiba Inu Guardian', opaque: false, image: makeImg('l2') },
      { index: 1, name: 'Pagoda & Vermilion Bridge', opaque: false, image: makeImg('l1') },
    ],
  });

  assert.equal(result.cardCount, 5);
  assert.ok(canvas.width > canvas.height);
  assert.equal(canvas._recorded.images.length, 5);
  // Original on left, then layers sorted ascending 0..3
  assert.deepEqual(
    canvas._recorded.images.map((entry) => entry.img.id),
    ['flat', 'l0', 'l1', 'l2', 'l3']
  );
  // Dark checkerboard fills generate hundreds of rectangles across the 4 layer slots
  assert.ok(canvas._recorded.fillRectCount > 100);

  const textValues = canvas._recorded.texts.map((t) => t.text);
  assert.ok(textValues.includes('ORIGINAL · 2D FLAT'));
  assert.ok(textValues.includes('L0 · OPAQUE'));
  assert.ok(textValues.includes('L1 · RGBA'));
  assert.ok(textValues.includes('L2 · RGBA'));
  assert.ok(textValues.includes('L3 · RGBA'));
  assert.ok(textValues.includes('Shiba Inu Guardian'));
});

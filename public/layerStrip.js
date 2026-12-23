const LIGHTING_PALETTES = Object.freeze({
  'warm-lantern': Object.freeze({
    bgTop: '#16110e',
    bgBottom: '#0a0b0e',
    glow: 'rgba(232, 138, 66, 0.16)',
    accent: '#e08244',
    accentBorder: 'rgba(224, 130, 68, 0.5)',
    pillBg: 'rgba(224, 130, 68, 0.18)',
  }),
  'moonlit-mist': Object.freeze({
    bgTop: '#0e1522',
    bgBottom: '#080a0f',
    glow: 'rgba(120, 174, 230, 0.16)',
    accent: '#8cbef0',
    accentBorder: 'rgba(140, 190, 240, 0.48)',
    pillBg: 'rgba(120, 174, 230, 0.18)',
  }),
  'studio-print': Object.freeze({
    bgTop: '#17181c',
    bgBottom: '#0b0c0e',
    glow: 'rgba(244, 240, 232, 0.1)',
    accent: '#ebe6dd',
    accentBorder: 'rgba(235, 230, 221, 0.44)',
    pillBg: 'rgba(235, 230, 221, 0.14)',
  }),
});

export function buildLayerStripFilename(title) {
  const slug = String(title || 'poster')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${slug || 'poster'}-layer-strip.png`;
}

export function computeLayerStripLayout({
  layerCount = 4,
  cardWidth = 320,
  cardHeight = 426,
  padding = 44,
  gap = 22,
  arrowGap = 46,
  headerHeight = 76,
  footerHeight = 66,
  cardPad = 12,
} = {}) {
  const count = Math.max(0, Math.floor(Number(layerCount) || 0));
  const outerCardWidth = cardWidth + cardPad * 2;
  const outerCardHeight = cardHeight + cardPad * 2 + footerHeight;
  const startY = padding + headerHeight;

  const cards = [];
  let cursorX = padding;

  cards.push({
    kind: 'original',
    slot: 0,
    x: cursorX,
    y: startY,
    width: outerCardWidth,
    height: outerCardHeight,
    imageRect: {
      x: cursorX + cardPad,
      y: startY + cardPad,
      width: cardWidth,
      height: cardHeight,
    },
    footerY: startY + cardPad + cardHeight,
  });
  cursorX += outerCardWidth;

  const arrow =
    count > 0
      ? {
          x: cursorX + arrowGap / 2,
          y: startY + cardPad + cardHeight / 2,
          gap: arrowGap,
        }
      : null;

  if (count > 0) {
    cursorX += arrowGap;
  }

  for (let i = 0; i < count; i += 1) {
    cards.push({
      kind: 'layer',
      slot: i + 1,
      x: cursorX,
      y: startY,
      width: outerCardWidth,
      height: outerCardHeight,
      imageRect: {
        x: cursorX + cardPad,
        y: startY + cardPad,
        width: cardWidth,
        height: cardHeight,
      },
      footerY: startY + cardPad + cardHeight,
    });
    cursorX += outerCardWidth + (i < count - 1 ? gap : 0);
  }

  const totalWidth = cursorX + padding;
  const totalHeight = startY + outerCardHeight + padding;

  return {
    width: totalWidth,
    height: totalHeight,
    padding,
    headerHeight,
    footerHeight,
    cardPad,
    arrow,
    cards,
  };
}

export function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawCheckerboard(
  ctx,
  x,
  y,
  width,
  height,
  tileSize = 14,
  colorA = '#191d24',
  colorB = '#262c36'
) {
  ctx.fillStyle = colorA;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = colorB;

  const cols = Math.ceil(width / tileSize);
  const rows = Math.ceil(height / tileSize);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if ((row + col) % 2 === 1) {
        const tx = x + col * tileSize;
        const ty = y + row * tileSize;
        const tw = Math.min(tileSize, x + width - tx);
        const th = Math.min(tileSize, y + height - ty);
        ctx.fillRect(tx, ty, tw, th);
      }
    }
  }
}

export function drawImageContain(ctx, img, rect) {
  if (!img) return;
  const srcW = img.naturalWidth || img.width || rect.width;
  const srcH = img.naturalHeight || img.height || rect.height;
  if (!srcW || !srcH) return;

  const scale = Math.min(rect.width / srcW, rect.height / srcH);
  const dw = srcW * scale;
  const dh = srcH * scale;
  const dx = rect.x + (rect.width - dw) / 2;
  const dy = rect.y + (rect.height - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

export function truncateText(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (!str || typeof ctx.measureText !== 'function') return str;
  const measured = ctx.measureText(str);
  if (!measured || measured.width <= maxWidth) return str;

  let out = str;
  while (out.length > 1) {
    out = out.slice(0, -1);
    const candidate = `${out}…`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      return candidate;
    }
  }
  return '…';
}

function drawBadge(ctx, text, x, y, bgColor, textColor, borderColor) {
  ctx.save();
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  const metrics = typeof ctx.measureText === 'function' ? ctx.measureText(text) : { width: text.length * 7 };
  const pillW = Math.ceil((metrics?.width || 60) + 18);
  const pillH = 22;

  drawRoundedRectPath(ctx, x, y, pillW, pillH, 11);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + 9, y + pillH / 2 + 0.5);
  ctx.restore();
}

export function renderLayerStripToCanvas(
  canvas,
  {
    title = 'Kyoto Nights',
    subtitle = '',
    lighting = 'warm-lantern',
    flatImage = null,
    layers = [],
  } = {}
) {
  const orderedLayers = [...layers].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const palette = LIGHTING_PALETTES[lighting] || LIGHTING_PALETTES['warm-lantern'];
  const layout = computeLayerStripLayout({ layerCount: orderedLayers.length });

  canvas.width = layout.width;
  canvas.height = layout.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for layer strip export.');
  }

  // Dark gallery backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, layout.height);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, layout.width, layout.height);

  if (typeof ctx.createRadialGradient === 'function') {
    const glow = ctx.createRadialGradient(
      layout.width * 0.25,
      layout.height * 0.08,
      20,
      layout.width * 0.25,
      layout.height * 0.08,
      layout.width * 0.55
    );
    glow.addColorStop(0, palette.glow);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, layout.width, layout.height);
  }

  // Header typography
  const headerTop = layout.padding;
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4efe8';
  ctx.font = '600 28px Georgia, "Times New Roman", serif';
  ctx.fillText(truncateText(ctx, String(title || 'Kyoto Nights').toUpperCase(), layout.width * 0.6), layout.padding, headerTop);

  if (subtitle) {
    ctx.fillStyle = '#a39a8f';
    ctx.font = '500 13px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(truncateText(ctx, String(subtitle).toUpperCase(), layout.width * 0.6), layout.padding, headerTop + 36);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.accent;
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `POP-OUT POSTER STUDIO · ${orderedLayers.length}-LAYER BREAKDOWN`,
    layout.width - layout.padding,
    headerTop + 10
  );
  ctx.restore();

  // Original flat poster card (leftmost)
  const originalCard = layout.cards[0];
  drawRoundedRectPath(ctx, originalCard.x, originalCard.y, originalCard.width, originalCard.height, 16);
  ctx.fillStyle = '#14171c';
  ctx.fill();
  ctx.strokeStyle = palette.accentBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.save();
  drawRoundedRectPath(
    ctx,
    originalCard.imageRect.x,
    originalCard.imageRect.y,
    originalCard.imageRect.width,
    originalCard.imageRect.height,
    10
  );
  ctx.clip();
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(
    originalCard.imageRect.x,
    originalCard.imageRect.y,
    originalCard.imageRect.width,
    originalCard.imageRect.height
  );
  drawImageContain(ctx, flatImage, originalCard.imageRect);
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(
    ctx,
    originalCard.imageRect.x,
    originalCard.imageRect.y,
    originalCard.imageRect.width,
    originalCard.imageRect.height,
    10
  );
  ctx.strokeStyle = 'rgba(255, 245, 232, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  drawBadge(
    ctx,
    'ORIGINAL · 2D FLAT',
    originalCard.imageRect.x,
    originalCard.footerY + 12,
    palette.pillBg,
    '#fff4e8',
    palette.accentBorder
  );
  ctx.save();
  ctx.fillStyle = '#e7dfd5';
  ctx.font = '500 14px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('Original Poster', originalCard.imageRect.x, originalCard.footerY + 41);
  ctx.restore();

  // Subtle horizontal arrow separator
  if (layout.arrow) {
    const ax = layout.arrow.x;
    const ay = layout.arrow.y;
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax - 12, ay);
    ctx.lineTo(ax + 10, ay);
    ctx.moveTo(ax + 3, ay - 7);
    ctx.lineTo(ax + 10, ay);
    ctx.lineTo(ax + 3, ay + 7);
    ctx.stroke();
    ctx.restore();
  }

  // Separated layer cards on dark checkerboard
  orderedLayers.forEach((layer, idx) => {
    const card = layout.cards[idx + 1];
    if (!card) return;

    drawRoundedRectPath(ctx, card.x, card.y, card.width, card.height, 16);
    ctx.fillStyle = '#14171c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 245, 232, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    drawRoundedRectPath(ctx, card.imageRect.x, card.imageRect.y, card.imageRect.width, card.imageRect.height, 10);
    ctx.clip();
    drawCheckerboard(
      ctx,
      card.imageRect.x,
      card.imageRect.y,
      card.imageRect.width,
      card.imageRect.height,
      14,
      '#191d24',
      '#262c36'
    );
    drawImageContain(ctx, layer.image, card.imageRect);
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, card.imageRect.x, card.imageRect.y, card.imageRect.width, card.imageRect.height, 10);
    ctx.strokeStyle = 'rgba(255, 245, 232, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    const layerIndex = Number.isInteger(layer.index) ? layer.index : idx;
    const isOpaque = Boolean(layer.opaque);
    const badgeText = isOpaque ? `L${layerIndex} · OPAQUE` : `L${layerIndex} · RGBA`;
    drawBadge(
      ctx,
      badgeText,
      card.imageRect.x,
      card.footerY + 12,
      isOpaque ? 'rgba(255, 245, 232, 0.08)' : 'rgba(104, 182, 132, 0.16)',
      isOpaque ? '#e6ded4' : '#d5f2df',
      isOpaque ? 'rgba(255, 245, 232, 0.22)' : 'rgba(104, 182, 132, 0.38)'
    );

    ctx.save();
    ctx.fillStyle = '#f4efe8';
    ctx.font = '500 14px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(
      truncateText(ctx, layer.name || `Layer ${layerIndex}`, card.imageRect.width),
      card.imageRect.x,
      card.footerY + 41
    );
    ctx.restore();
  });

  return {
    width: layout.width,
    height: layout.height,
    cardCount: layout.cards.length,
  };
}

export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load layer image for strip export.`));
    img.src = src;
  });
}

function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+);base64/.exec(header || '');
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function exportLayerStripPng({
  title = 'Kyoto Nights',
  subtitle = '',
  lighting = 'warm-lantern',
  flatOriginalUrl,
  layers = [],
} = {}) {
  const ordered = [...layers].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const [flatImage, ...layerImages] = await Promise.all([
    loadImageElement(flatOriginalUrl),
    ...ordered.map((layer) => loadImageElement(layer.src || layer.dataUrl || layer.url)),
  ]);

  const canvas = document.createElement('canvas');
  const dims = renderLayerStripToCanvas(canvas, {
    title,
    subtitle,
    lighting,
    flatImage,
    layers: ordered.map((layer, idx) => ({
      index: layer.index,
      name: layer.name,
      opaque: layer.opaque,
      image: layerImages[idx],
    })),
  });

  const blob = await new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((result) => resolve(result), 'image/png');
    } else {
      resolve(null);
    }
  });

  const finalBlob = blob || dataUrlToBlob(canvas.toDataURL('image/png'));
  return {
    blob: finalBlob,
    filename: buildLayerStripFilename(title),
    width: dims.width,
    height: dims.height,
  };
}

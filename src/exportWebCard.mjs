const ALLOWED_LIGHTINGS = new Set(['warm-lantern', 'moonlit-mist', 'studio-print']);
const ALLOWED_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/;

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function escapeJsonForScript(value) {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

export function validateLayerDataUrl(url) {
  if (typeof url !== 'string' || !ALLOWED_DATA_URL_RE.test(url.trim())) {
    throw new Error('Exported layers must use base64-encoded PNG, JPEG, or WebP data URLs.');
  }
  return url.trim().replace(/\s+/g, '');
}

export function sanitizeFilenameSlug(title) {
  const cleaned = String(title || 'poster')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'poster';
}

export function buildWebCardHtml({
  title = 'Kyoto Nights',
  subtitle = '3D Pop-Out Poster Card',
  lighting = 'warm-lantern',
  spread = false,
  layers = [],
} = {}) {
  if (!Array.isArray(layers) || layers.length === 0) {
    throw new Error('At least one poster layer is required to export a Web Card.');
  }

  const safeTitle = escapeHtml(String(title || 'Kyoto Nights').slice(0, 120));
  const safeSubtitle = escapeHtml(String(subtitle || '3D Pop-Out Poster Card').slice(0, 180));
  const safeLighting = ALLOWED_LIGHTINGS.has(lighting) ? lighting : 'warm-lantern';
  const defaultDepths = [-120, -25, 60, 145];

  const normalizedLayers = layers.slice(0, 6).map((layer, idx) => {
    const dataUrl = validateLayerDataUrl(layer.dataUrl || layer.url);
    const depthZ = Number.isFinite(Number(layer.depthZ))
      ? Number(layer.depthZ)
      : defaultDepths[idx] ?? idx * 60;
    return {
      index: Number.isInteger(layer.index) ? layer.index : idx,
      name: String(layer.name || `Layer ${idx}`).slice(0, 80),
      depthZ,
      visible: layer.visible !== false,
      opaque: Boolean(layer.opaque),
      dataUrl,
    };
  });

  const layerMarkup = normalizedLayers
    .map((layer) => {
      const hiddenClass = layer.visible ? '' : ' is-hidden';
      return `        <div class="card-layer${hiddenClass}" data-index="${layer.index}" data-depth="${layer.depthZ}" data-opaque="${layer.opaque ? 'true' : 'false'}">
          <img src="${escapeHtml(layer.dataUrl)}" alt="${escapeHtml(layer.name)}" draggable="false">
          <span class="layer-chip">L${layer.index} · ${escapeHtml(layer.name)}</span>
        </div>`;
    })
    .join('\n');

  const metaJson = escapeJsonForScript({
    title: String(title || 'Kyoto Nights').slice(0, 120),
    lighting: safeLighting,
    spread: Boolean(spread),
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>${safeTitle} — 3D Pop-Out Web Card</title>
  <style>
    :root {
      --bg-a: #14100d;
      --bg-b: #08090b;
      --spot: rgba(242, 160, 82, 0.24);
      --frame: rgba(240, 198, 146, 0.28);
      --accent: #e5934c;
      --text: #f4efe8;
      --muted: #a69d92;
      --filter: saturate(1.06) contrast(1.04) sepia(0.06);
      --sheen: rgba(255, 212, 152, 0.16);
    }
    body[data-lighting="moonlit-mist"] {
      --bg-a: #0d1522;
      --bg-b: #070a10;
      --spot: rgba(128, 178, 232, 0.22);
      --frame: rgba(164, 202, 240, 0.24);
      --accent: #7fb4e8;
      --filter: brightness(0.95) contrast(1.05) saturate(0.92) hue-rotate(-8deg);
      --sheen: rgba(182, 216, 255, 0.16);
    }
    body[data-lighting="studio-print"] {
      --bg-a: #17181b;
      --bg-b: #0b0c0e;
      --spot: rgba(244, 242, 236, 0.18);
      --frame: rgba(235, 232, 224, 0.26);
      --accent: #ebe6dd;
      --filter: brightness(1.02) contrast(1.03) saturate(1.0);
      --sheen: rgba(255, 255, 255, 0.14);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 24px;
      padding: 28px 18px;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: var(--text);
      background:
        radial-gradient(65% 55% at 50% 18%, var(--spot), transparent 72%),
        linear-gradient(180deg, var(--bg-a), var(--bg-b));
      overflow-x: hidden;
    }
    .header {
      text-align: center;
    }
    .header h1 {
      margin: 0;
      font-family: Georgia, "Times New Roman", serif;
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      font-size: clamp(1.25rem, 2.8vw, 1.9rem);
    }
    .header p {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 0.8rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .stage {
      perspective: 1200px;
      width: min(76vw, 420px);
      aspect-ratio: 3 / 4;
      display: grid;
      place-items: center;
      touch-action: none;
    }
    .rig {
      position: relative;
      width: 100%;
      height: 100%;
      transform-style: preserve-3d;
      transition: transform 0.25s ease-out;
      will-change: transform;
    }
    .card-layer {
      position: absolute;
      inset: 0;
      border-radius: 12px;
      transform-style: preserve-3d;
      transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease;
      pointer-events: none;
    }
    .card-layer.is-hidden { opacity: 0; }
    .card-layer img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
      border-radius: 12px;
      filter: var(--filter);
      user-select: none;
    }
    .card-layer[data-opaque="true"] img {
      box-shadow: 0 32px 68px rgba(0, 0, 0, 0.65), 0 0 0 1px var(--frame);
    }
    .layer-chip {
      position: absolute;
      top: 10px;
      left: 10px;
      padding: 4px 8px;
      border-radius: 999px;
      font-size: 11px;
      letter-spacing: 0.04em;
      background: rgba(12, 13, 16, 0.84);
      color: var(--text);
      border: 1px solid rgba(255, 255, 255, 0.16);
      opacity: 0;
      transition: opacity 0.3s ease;
    }
    body.is-spread .layer-chip { opacity: 1; }
    body.is-spread .card-layer img {
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.14);
    }
    .sheen {
      position: absolute;
      inset: 0;
      border-radius: 12px;
      background: linear-gradient(125deg, transparent 20%, var(--sheen) 50%, transparent 80%);
      opacity: 0.35;
      transform: translateZ(170px);
      pointer-events: none;
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
    }
    button {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(20, 22, 26, 0.8);
      color: var(--text);
      border-radius: 999px;
      padding: 8px 14px;
      font-size: 0.78rem;
      letter-spacing: 0.03em;
      cursor: pointer;
      transition: background 0.2s ease, border-color 0.2s ease;
    }
    button:hover { border-color: rgba(255, 255, 255, 0.32); }
    button[aria-pressed="true"] {
      background: rgba(255, 255, 255, 0.12);
      border-color: var(--accent);
      color: #fff;
    }
  </style>
</head>
<body data-lighting="${safeLighting}"${spread ? ' class="is-spread"' : ''}>
  <div class="header">
    <h1>${safeTitle}</h1>
    <p>${safeSubtitle}</p>
  </div>
  <div class="stage" id="stage">
    <div class="rig" id="rig">
${layerMarkup}
      <div class="sheen" id="sheen"></div>
    </div>
  </div>
  <div class="controls">
    <button type="button" data-mode="popout" aria-pressed="${!spread}">3D Pop-Out</button>
    <button type="button" data-mode="flat" aria-pressed="false">Flat 2D</button>
    <button type="button" data-mode="spread" aria-pressed="${Boolean(spread)}">Spread 3D Layers</button>
    <button type="button" data-light="warm-lantern" aria-pressed="${safeLighting === 'warm-lantern'}">Warm Lantern</button>
    <button type="button" data-light="moonlit-mist" aria-pressed="${safeLighting === 'moonlit-mist'}">Moonlit Mist</button>
    <button type="button" data-light="studio-print" aria-pressed="${safeLighting === 'studio-print'}">Studio Print</button>
  </div>
  <script>
    (function () {
      const META = ${metaJson};
      const stage = document.getElementById('stage');
      const rig = document.getElementById('rig');
      const layers = Array.from(document.querySelectorAll('.card-layer'));
      let mode = META.spread ? 'spread' : 'popout';
      let targetX = 0, targetY = 0, curX = 0, curY = 0;

      function applyLayers() {
        document.body.classList.toggle('is-spread', mode === 'spread');
        layers.forEach((el, idx) => {
          const baseZ = Number(el.dataset.depth || 0);
          if (mode === 'flat') {
            el.style.transform = 'translate3d(0px, 0px, 0px)';
          } else if (mode === 'spread') {
            const offset = idx - (layers.length - 1) / 2;
            const z = offset * 85;
            const tx = offset * 28;
            const ty = offset * -14;
            el.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, ' + z + 'px) scale(0.84)';
          } else {
            el.style.transform = 'translate3d(' + (curY * baseZ * 0.04) + 'px, ' + (-curX * baseZ * 0.04) + 'px, ' + (baseZ * 0.38) + 'px)';
          }
        });
      }

      function tick() {
        curX += (targetX - curX) * 0.12;
        curY += (targetY - curY) * 0.12;
        if (mode === 'flat') {
          rig.style.transform = 'rotateX(0deg) rotateY(0deg)';
        } else if (mode === 'spread') {
          rig.style.transform = 'rotateX(' + (12 + curX * 0.5) + 'deg) rotateY(' + (-28 + curY * 0.65) + 'deg)';
        } else {
          rig.style.transform = 'rotateX(' + curX + 'deg) rotateY(' + curY + 'deg)';
        }
        applyLayers();
        requestAnimationFrame(tick);
      }

      stage.addEventListener('pointermove', (e) => {
        const rect = stage.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        targetY = nx * 24;
        targetX = -ny * 20;
      });
      stage.addEventListener('pointerleave', () => {
        targetX = 0;
        targetY = 0;
      });

      document.querySelectorAll('[data-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          mode = btn.dataset.mode;
          document.querySelectorAll('[data-mode]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b === btn));
          });
          applyLayers();
        });
      });

      document.querySelectorAll('[data-light]').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.body.dataset.lighting = btn.dataset.light;
          document.querySelectorAll('[data-light]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b === btn));
          });
        });
      });

      applyLayers();
      requestAnimationFrame(tick);
    })();
  </script>
</body>
</html>
`;
}

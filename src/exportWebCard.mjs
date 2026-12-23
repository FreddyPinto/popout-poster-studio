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
  paperTheater = false,
  layers = [],
} = {}) {
  if (!Array.isArray(layers) || layers.length === 0) {
    throw new Error('At least one poster layer is required to export a Web Card.');
  }

  const safeTitle = escapeHtml(String(title || 'Kyoto Nights').slice(0, 120));
  const safeSubtitle = escapeHtml(String(subtitle || '3D Pop-Out Poster Card').slice(0, 180));
  const safeLighting = ALLOWED_LIGHTINGS.has(lighting) ? lighting : 'warm-lantern';
  const defaultDepths = [-120, -25, 60, 145];

  const normalizedLayers = layers
    .slice(0, 6)
    .map((layer, idx) => {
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
    })
    .sort((a, b) => a.index - b.index);

  const layerMarkup = normalizedLayers
    .map((layer) => {
      const hiddenClass = layer.visible ? '' : ' is-hidden';
      const shadowBlock = layer.opaque
        ? ''
        : `        <div class="paper-shadow-plane${hiddenClass}" data-for-index="${layer.index}" data-depth="${layer.depthZ}">
          <img class="paper-shadow-img" src="${escapeHtml(layer.dataUrl)}" alt="" aria-hidden="true" draggable="false">
        </div>\n`;
      return `${shadowBlock}        <div class="card-layer${hiddenClass}" data-index="${layer.index}" data-depth="${layer.depthZ}" data-opaque="${layer.opaque ? 'true' : 'false'}">
          <img src="${escapeHtml(layer.dataUrl)}" alt="${escapeHtml(layer.name)}" draggable="false">
          <span class="layer-chip">L${layer.index} · ${escapeHtml(layer.name)}</span>
        </div>`;
    })
    .join('\n');

  const metaJson = escapeJsonForScript({
    title: String(title || 'Kyoto Nights').slice(0, 120),
    lighting: safeLighting,
    spread: Boolean(spread),
    paperTheater: Boolean(paperTheater),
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
      --pt-shadow-opacity: 0.52;
      --pt-wood-light: #4a2e1f;
      --pt-wood-mid: #281810;
      --pt-wood-dark: #120a07;
      --pt-wood-grain: rgba(255, 208, 162, 0.055);
      --pt-brass-fillet: rgba(232, 184, 128, 0.28);
    }
    body[data-lighting="moonlit-mist"] {
      --bg-a: #0d1522;
      --bg-b: #070a10;
      --spot: rgba(128, 178, 232, 0.22);
      --frame: rgba(164, 202, 240, 0.24);
      --accent: #7fb4e8;
      --filter: brightness(0.95) contrast(1.05) saturate(0.92) hue-rotate(-8deg);
      --sheen: rgba(182, 216, 255, 0.16);
      --pt-shadow-opacity: 0.56;
      --pt-wood-light: #352b2a;
      --pt-wood-mid: #1d181a;
      --pt-wood-dark: #0c0a0d;
      --pt-wood-grain: rgba(196, 220, 252, 0.045);
      --pt-brass-fillet: rgba(178, 208, 238, 0.24);
    }
    body[data-lighting="studio-print"] {
      --bg-a: #17181b;
      --bg-b: #0b0c0e;
      --spot: rgba(244, 242, 236, 0.18);
      --frame: rgba(235, 232, 224, 0.26);
      --accent: #ebe6dd;
      --filter: brightness(1.02) contrast(1.03) saturate(1.0);
      --sheen: rgba(255, 255, 255, 0.14);
      --pt-shadow-opacity: 0.42;
      --pt-wood-light: #3f3129;
      --pt-wood-mid: #231b17;
      --pt-wood-dark: #100c0a;
      --pt-wood-grain: rgba(245, 236, 224, 0.048);
      --pt-brass-fillet: rgba(235, 226, 212, 0.24);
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
    .shadow-box {
      position: absolute;
      inset: 0;
      transform-style: preserve-3d;
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.38s ease, visibility 0.38s ease;
    }
    body[data-paper-theater="true"] .shadow-box {
      opacity: 1;
      visibility: visible;
    }
    .sb-back {
      position: absolute;
      inset: -22px;
      border-radius: 8px;
      background:
        repeating-linear-gradient(90deg, transparent 0 18px, var(--pt-wood-grain) 18px 19px),
        linear-gradient(145deg, var(--pt-wood-mid), var(--pt-wood-dark));
      transform: translateZ(-56px);
      box-shadow: 0 46px 96px rgba(0, 0, 0, 0.88), inset 0 0 0 1px rgba(255, 224, 186, 0.1);
      transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease;
    }
    .sb-wall {
      position: absolute;
      backface-visibility: visible;
      pointer-events: none;
      transition: opacity 0.35s ease;
    }
    .sb-wall-top {
      top: 0; left: 0; right: 0; height: 134px;
      transform-origin: top center;
      transform: translateZ(78px) rotateX(-90deg);
      background: repeating-linear-gradient(90deg, transparent 0 14px, var(--pt-wood-grain) 14px 15px), linear-gradient(180deg, #0b0705 0%, var(--pt-wood-dark) 52%, var(--pt-wood-mid) 100%);
    }
    .sb-wall-bottom {
      bottom: 0; left: 0; right: 0; height: 134px;
      transform-origin: bottom center;
      transform: translateZ(78px) rotateX(90deg);
      background: repeating-linear-gradient(90deg, transparent 0 14px, var(--pt-wood-grain) 14px 15px), linear-gradient(0deg, #0d0805 0%, var(--pt-wood-mid) 45%, var(--pt-wood-light) 100%);
    }
    .sb-wall-left {
      top: 0; bottom: 0; left: 0; width: 134px;
      transform-origin: left center;
      transform: translateZ(78px) rotateY(90deg);
      background: repeating-linear-gradient(0deg, transparent 0 16px, var(--pt-wood-grain) 16px 17px), linear-gradient(90deg, #0c0705 0%, var(--pt-wood-dark) 48%, var(--pt-wood-mid) 100%);
    }
    .sb-wall-right {
      top: 0; bottom: 0; right: 0; width: 134px;
      transform-origin: right center;
      transform: translateZ(78px) rotateY(-90deg);
      background: repeating-linear-gradient(0deg, transparent 0 16px, var(--pt-wood-grain) 16px 17px), linear-gradient(270deg, #0c0705 0%, var(--pt-wood-dark) 48%, var(--pt-wood-mid) 100%);
    }
    .sb-frame {
      position: absolute;
      inset: -22px;
      border-radius: 5px;
      border-style: solid;
      border-width: 22px;
      border-top-color: var(--pt-wood-light);
      border-left-color: #3d2519;
      border-right-color: #1f130d;
      border-bottom-color: #180e09;
      transform: translateZ(78px);
      box-shadow: 0 24px 52px rgba(0, 0, 0, 0.62), inset 0 0 0 1px rgba(0, 0, 0, 0.65);
      transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease;
    }
    body[data-lighting="moonlit-mist"] .sb-frame {
      border-left-color: #2c2427;
      border-right-color: #171316;
      border-bottom-color: #120e12;
    }
    body[data-lighting="studio-print"] .sb-frame {
      border-left-color: #352922;
      border-right-color: #1d1612;
      border-bottom-color: #17110e;
    }
    .sb-rail { position: absolute; pointer-events: none; }
    .sb-rail-top {
      top: -22px; left: -22px; right: -22px; height: 22px;
      background: repeating-linear-gradient(90deg, transparent 0 18px, var(--pt-wood-grain) 18px 20px);
      box-shadow: inset 0 1px 0 rgba(255, 228, 196, 0.22);
    }
    .sb-rail-bottom {
      bottom: -22px; left: -22px; right: -22px; height: 22px;
      background: repeating-linear-gradient(90deg, transparent 0 18px, var(--pt-wood-grain) 18px 20px);
      box-shadow: inset 0 -1px 0 rgba(0, 0, 0, 0.65);
    }
    .sb-rail-left {
      top: -22px; bottom: -22px; left: -22px; width: 22px;
      background: repeating-linear-gradient(0deg, transparent 0 18px, var(--pt-wood-grain) 18px 20px);
      box-shadow: inset 1px 0 0 rgba(255, 228, 196, 0.16);
    }
    .sb-rail-right {
      top: -22px; bottom: -22px; right: -22px; width: 22px;
      background: repeating-linear-gradient(0deg, transparent 0 18px, var(--pt-wood-grain) 18px 20px);
      box-shadow: inset -1px 0 0 rgba(0, 0, 0, 0.6);
    }
    .sb-inner-lip {
      position: absolute;
      inset: 0;
      border-radius: 2px;
      box-shadow: inset 0 0 0 1px var(--pt-brass-fillet), inset 0 10px 26px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(0, 0, 0, 0.65);
    }
    body[data-paper-theater="true"].is-flat .sb-wall,
    body[data-paper-theater="true"].is-spread .sb-wall { opacity: 0; }
    body[data-paper-theater="true"].is-flat .sb-back { transform: translateZ(-4px); }
    body[data-paper-theater="true"].is-flat .sb-frame { transform: translateZ(6px); }
    body[data-paper-theater="true"].is-spread .sb-back { transform: translateZ(-172px) scale(0.84); opacity: 0.92; }
    body[data-paper-theater="true"].is-spread .sb-frame { transform: translateZ(-154px) scale(0.84); opacity: 0.88; }
    .paper-shadow-plane {
      position: absolute;
      inset: 0;
      border-radius: 12px;
      overflow: hidden;
      pointer-events: none;
      transform-style: preserve-3d;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.35s ease, visibility 0.35s ease;
    }
    body[data-paper-theater="true"]:not(.is-flat) .paper-shadow-plane:not(.is-hidden) {
      opacity: 1;
      visibility: visible;
    }
    .paper-shadow-img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
      filter: brightness(0) blur(var(--pt-blur, 8px));
      opacity: var(--pt-alpha, var(--pt-shadow-opacity));
      will-change: transform;
      user-select: none;
    }
    body[data-paper-theater="true"]:not(.is-flat) .card-layer[data-opaque="false"] img {
      filter: var(--filter) drop-shadow(0 1px 0 rgba(255, 245, 230, 0.16));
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
<body data-lighting="${safeLighting}" data-paper-theater="${paperTheater ? 'true' : 'false'}"${spread ? ' class="is-spread"' : ''}>
  <div class="header">
    <h1>${safeTitle}</h1>
    <p>${safeSubtitle}</p>
  </div>
  <div class="stage" id="stage">
    <div class="rig" id="rig">
      <div class="shadow-box shadow-box-back" aria-hidden="true">
        <div class="sb-back"></div>
        <div class="sb-wall sb-wall-top"></div>
        <div class="sb-wall sb-wall-bottom"></div>
        <div class="sb-wall sb-wall-left"></div>
        <div class="sb-wall sb-wall-right"></div>
      </div>
${layerMarkup}
      <div class="shadow-box shadow-box-front" aria-hidden="true">
        <div class="sb-frame">
          <div class="sb-rail sb-rail-top"></div>
          <div class="sb-rail sb-rail-bottom"></div>
          <div class="sb-rail sb-rail-left"></div>
          <div class="sb-rail sb-rail-right"></div>
          <div class="sb-inner-lip"></div>
        </div>
      </div>
      <div class="sheen" id="sheen"></div>
    </div>
  </div>
  <div class="controls">
    <button type="button" data-mode="popout" aria-pressed="${!spread}">3D Pop-Out</button>
    <button type="button" data-mode="flat" aria-pressed="false">Flat 2D</button>
    <button type="button" data-mode="spread" aria-pressed="${Boolean(spread)}">Spread 3D Layers</button>
    <button type="button" id="btn-paper-theater" aria-pressed="${Boolean(paperTheater)}">Paper Theater</button>
    <button type="button" id="btn-phone-tilt" aria-pressed="false">Phone Tilt</button>
    <button type="button" id="btn-center-view">Center View</button>
    <button type="button" data-light="warm-lantern" aria-pressed="${safeLighting === 'warm-lantern'}">Warm Lantern</button>
    <button type="button" data-light="moonlit-mist" aria-pressed="${safeLighting === 'moonlit-mist'}">Moonlit Mist</button>
    <button type="button" data-light="studio-print" aria-pressed="${safeLighting === 'studio-print'}">Studio Print</button>
  </div>
  <script>
    (function () {
      const META = ${metaJson};
      const stage = document.getElementById('stage');
      const rig = document.getElementById('rig');
      const sheen = document.getElementById('sheen');
      const layers = Array.from(document.querySelectorAll('.card-layer'));
      const shadows = Array.from(document.querySelectorAll('.paper-shadow-plane'));
      const theaterBtn = document.getElementById('btn-paper-theater');
      const phoneTiltBtn = document.getElementById('btn-phone-tilt');
      const centerBtn = document.getElementById('btn-center-view');
      let mode = META.spread ? 'spread' : 'popout';
      let paperTheater = Boolean(META.paperTheater);
      let phoneTilt = false, sensorActive = false;
      let basePitch = null, baseRoll = null, lastPitch = null, lastRoll = null;
      let targetX = 0, targetY = 0, curX = 0, curY = 0;

      function normalizeOrientation(beta, gamma) {
        if (beta == null || gamma == null || !isFinite(beta) || !isFinite(gamma)) return null;
        const rawAngle = (window.screen && window.screen.orientation ? window.screen.orientation.angle : window.orientation) || 0;
        const angle = ((Number(rawAngle) % 360) + 360) % 360;
        if (angle === 90) return { pitch: -Number(gamma), roll: Number(beta) };
        if (angle === 270) return { pitch: Number(gamma), roll: -Number(beta) };
        if (angle === 180) return { pitch: -Number(beta), roll: -Number(gamma) };
        return { pitch: Number(beta), roll: Number(gamma) };
      }

      function onOrientation(e) {
        if (!phoneTilt) return;
        const r = normalizeOrientation(e.beta, e.gamma);
        if (!r) return;
        if (basePitch === null || baseRoll === null) { basePitch = r.pitch; baseRoll = r.roll; }
        lastPitch = r.pitch; lastRoll = r.roll; sensorActive = true;
        targetX = Math.max(-14, Math.min(14, -(r.pitch - basePitch) * 0.55));
        targetY = Math.max(-18, Math.min(18, (r.roll - baseRoll) * 0.65));
      }

      function applyLayers() {
        document.body.classList.toggle('is-spread', mode === 'spread');
        document.body.classList.toggle('is-flat', mode === 'flat');
        document.body.dataset.paperTheater = String(paperTheater);
        theaterBtn.setAttribute('aria-pressed', String(paperTheater));
        phoneTiltBtn.setAttribute('aria-pressed', String(phoneTilt));

        const positions = new Map();
        layers.forEach((el, idx) => {
          const baseZ = Number(el.dataset.depth || 0);
          const layerIdx = Number(el.dataset.index || idx);
          const visible = !el.classList.contains('is-hidden');
          let px = 0, py = 0, pz = 0;
          if (mode === 'flat') {
            el.style.transform = 'translate3d(0px, 0px, 0px)';
          } else if (mode === 'spread') {
            const offset = idx - (layers.length - 1) / 2;
            pz = offset * 85;
            px = offset * 28;
            py = offset * -14;
            el.style.transform = 'translate3d(' + px + 'px, ' + py + 'px, ' + pz + 'px) scale(0.84)';
          } else if (paperTheater) {
            px = 0;
            py = 0;
            pz = baseZ * 0.38;
            el.style.transform = 'translate3d(0px, 0px, ' + pz + 'px)';
          } else {
            px = curY * baseZ * 0.04;
            py = -curX * baseZ * 0.04;
            pz = baseZ * 0.38;
            el.style.transform = 'translate3d(' + px + 'px, ' + py + 'px, ' + pz + 'px)';
          }
          positions.set(layerIdx, { px, py, pz, visible });
        });

        const sorted = Array.from(positions.keys()).sort((a, b) => a - b);
        shadows.forEach((shadowEl) => {
          const forIdx = Number(shadowEl.dataset.forIndex);
          const src = positions.get(forIdx);
          if (!src || !src.visible || mode === 'flat') return;
          let target = null;
          for (let i = sorted.length - 1; i >= 0; i--) {
            if (sorted[i] >= forIdx) continue;
            const cand = positions.get(sorted[i]);
            if (cand && cand.visible) { target = cand; break; }
          }
          if (!target) target = positions.get(sorted[0]) || { px: 0, py: 0, pz: -52 };
          const scaleSuffix = mode === 'spread' ? ' scale(0.84)' : '';
          shadowEl.style.transform = 'translate3d(' + target.px + 'px, ' + target.py + 'px, ' + (target.pz + 2.5) + 'px)' + scaleSuffix;
          const img = shadowEl.firstElementChild;
          if (img) {
            const gap = Math.max(24, src.pz - target.pz);
            const factor = Math.min(2.2, gap / 34);
            const sx = Math.max(-22, Math.min(22, (-curY * 0.95) * factor));
            const sy = Math.max(-16, Math.min(26, (6 + curX * 0.95) * factor));
            const blurPx = Math.max(5.5, Math.min(12, 4.5 + gap * 0.085));
            const light = document.body.dataset.lighting;
            const baseAlpha = light === 'studio-print' ? 0.42 : light === 'moonlit-mist' ? 0.56 : 0.52;
            const alpha = Math.max(0.32, Math.min(0.56, baseAlpha - Math.max(0, gap - 34) * 0.0018));
            img.style.setProperty('--pt-blur', blurPx.toFixed(1) + 'px');
            img.style.setProperty('--pt-alpha', alpha.toFixed(2));
            img.style.transform = 'translate3d(' + sx.toFixed(1) + 'px, ' + sy.toFixed(1) + 'px, 0px) scale(1.01)';
          }
        });

        sheen.style.transform = 'translateZ(' + (paperTheater ? 82 : 170) + 'px)';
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
        if (phoneTilt && sensorActive) return;
        const rect = stage.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        targetY = nx * 24;
        targetX = -ny * 20;
      });
      stage.addEventListener('pointerleave', () => {
        if (phoneTilt && sensorActive) return;
        targetX = 0;
        targetY = 0;
      });

      theaterBtn.addEventListener('click', () => {
        paperTheater = !paperTheater;
        applyLayers();
      });

      phoneTiltBtn.addEventListener('click', async () => {
        if (phoneTilt) {
          phoneTilt = false; sensorActive = false; basePitch = null; baseRoll = null; lastPitch = null; lastRoll = null;
          window.removeEventListener('deviceorientation', onOrientation);
          applyLayers();
          return;
        }
        if (typeof window.DeviceOrientationEvent === 'undefined') return;
        if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
          try {
            const p = await window.DeviceOrientationEvent.requestPermission();
            if (p !== 'granted') return;
          } catch { return; }
        }
        phoneTilt = true; sensorActive = false; basePitch = null; baseRoll = null; lastPitch = null; lastRoll = null;
        window.addEventListener('deviceorientation', onOrientation);
        applyLayers();
      });

      centerBtn.addEventListener('click', () => {
        targetX = 0; targetY = 0; curX = 0; curY = 0;
        if (phoneTilt) { basePitch = lastPitch; baseRoll = lastRoll; }
        applyLayers();
      });

      window.addEventListener('orientationchange', () => {
        if (phoneTilt) { basePitch = null; baseRoll = null; }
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

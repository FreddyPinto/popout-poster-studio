import { normalizeOrientationReading, computeSensorTilt } from './motionTilt.js';
import { exportLayerStripPng } from './layerStrip.js';

const LIGHTING_LABELS = {
  'warm-lantern': 'Warm Lantern',
  'moonlit-mist': 'Moonlit Mist',
  'studio-print': 'Studio Print',
};

const state = {
  hasApiKey: false,
  sample: null,
  isCustomPoster: false,
  title: 'Kyoto Nights',
  subtitle: 'Lantern & Sakura Edition · 04',
  aspectRatio: '3:4',
  flatOriginalUrl: '/samples/kyoto/flat-original.png',
  viewMode: 'popout',
  lighting: 'warm-lantern',
  paperTheater: false,
  phoneTilt: false,
  sensorActiveReading: false,
  sensorBasePitch: null,
  sensorBaseRoll: null,
  sensorLastPitch: null,
  sensorLastRoll: null,
  sensorWatchdogId: null,
  selectedLayerIndex: 2,
  activeVariantId: 'calico-cat',
  layers: [],
  busy: false,
  tiltTargetX: 0,
  tiltTargetY: 0,
  tiltCurX: 0,
  tiltCurY: 0,
};

const els = {
  apiBadge: document.getElementById('api-status-badge'),
  apiText: document.getElementById('api-status-text'),
  uploadInput: document.getElementById('poster-upload-input'),
  btnDecompose: document.getElementById('btn-decompose'),
  btnExportStrip: document.getElementById('btn-export-strip'),
  btnExportCard: document.getElementById('btn-export-card'),
  btnPaperTheater: document.getElementById('btn-paper-theater'),
  btnPhoneTilt: document.getElementById('btn-phone-tilt'),
  btnCenterView: document.getElementById('btn-center-view'),
  stageViewport: document.getElementById('stage-viewport'),
  posterRig: document.getElementById('poster-rig'),
  flatOriginalImg: document.getElementById('flat-original-img'),
  layerPlanes: document.getElementById('layer-planes'),
  stageSheen: document.getElementById('stage-sheen'),
  tiltReadout: document.getElementById('tilt-readout'),
  posterTitle: document.getElementById('poster-title'),
  posterSubtitle: document.getElementById('poster-subtitle'),
  stageHint: document.getElementById('stage-hint'),
  lightingReadout: document.getElementById('lighting-readout'),
  layerList: document.getElementById('layer-list'),
  selectedLayerBadge: document.getElementById('selected-layer-badge'),
  editLayerSelect: document.getElementById('edit-layer-select'),
  sampleSwapBlock: document.getElementById('sample-swap-block'),
  btnVariantCalico: document.getElementById('btn-variant-calico'),
  btnVariantShiba: document.getElementById('btn-variant-shiba'),
  editPrompt: document.getElementById('edit-prompt'),
  btnEditLayerLive: document.getElementById('btn-edit-layer-live'),
  btnRestoreSample: document.getElementById('btn-restore-sample'),
  statusBanner: document.getElementById('status-banner'),
};

function setStatus(message, tone = 'info') {
  if (!message) {
    els.statusBanner.hidden = true;
    els.statusBanner.textContent = '';
    els.statusBanner.className = 'status-banner';
    return;
  }
  els.statusBanner.hidden = false;
  els.statusBanner.textContent = message;
  els.statusBanner.className = `status-banner${tone === 'ok' ? ' is-ok' : tone === 'warn' ? ' is-warn' : tone === 'error' ? ' is-error' : ''}`;
}

function setBusy(isBusy, labelText = '') {
  state.busy = isBusy;
  els.btnDecompose.disabled = isBusy;
  els.btnEditLayerLive.disabled = isBusy;
  els.btnExportStrip.disabled = isBusy;
  els.btnExportCard.disabled = isBusy;
  els.btnRestoreSample.disabled = isBusy;
  if (isBusy && labelText) {
    setStatus(labelText, 'info');
  }
}

function getLayerImageUrl(layer) {
  return layer.dataUrl || layer.url;
}

function loadSampleIntoState(sample) {
  state.sample = sample;
  state.isCustomPoster = false;
  state.title = sample.title;
  state.subtitle = sample.subtitle;
  state.aspectRatio = sample.aspectRatio || '3:4';
  state.flatOriginalUrl = sample.flatOriginalUrl;
  state.activeVariantId = sample.defaultLayer2Variant || 'calico-cat';
  state.selectedLayerIndex = 2;
  state.layers = sample.layers.map((layer) => ({
    ...layer,
    visible: true,
    dataUrl: null,
  }));

  const defaultVariant =
    sample.layer2Variants.find((v) => v.id === state.activeVariantId) ||
    sample.layer2Variants[0];
  if (defaultVariant) {
    els.editPrompt.value = defaultVariant.defaultPrompt;
  }

  renderAll();
}

function renderStageMetadata() {
  els.posterTitle.textContent = state.title;
  els.posterSubtitle.textContent = state.subtitle;
  els.flatOriginalImg.src = state.flatOriginalUrl;
  document.body.dataset.view = state.viewMode;
  document.body.dataset.lighting = state.lighting;
  document.body.dataset.paperTheater = String(state.paperTheater);
  document.body.dataset.phoneTilt = String(state.phoneTilt);
  els.btnPaperTheater.setAttribute('aria-pressed', String(state.paperTheater));
  els.btnPhoneTilt.setAttribute('aria-pressed', String(state.phoneTilt));
  els.lightingReadout.textContent = LIGHTING_LABELS[state.lighting] || 'Warm Lantern';

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.view === state.viewMode));
  });

  document.querySelectorAll('[data-lighting]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.lighting === state.lighting));
  });

  if (state.viewMode === 'flat') {
    els.stageHint.textContent = state.paperTheater
      ? 'Flat 2D original framed inside the dark wooden shadow-box.'
      : 'Viewing flattened 2D original poster before layer decomposition.';
  } else if (state.phoneTilt) {
    els.stageHint.textContent =
      'Phone Tilt active: tilt your phone or tablet to shift the 3D poster. Tap Center View to re-zero your neutral angle.';
  } else if (state.paperTheater) {
    els.stageHint.textContent =
      state.viewMode === 'spread'
        ? 'Paper Theater exploded view: dark wooden shadow-box with mouse-reactive cutout shadows cast onto layers behind.'
        : 'Paper Theater active: move cursor to shift soft cutout shadows inside the dark wooden shadow-box.';
  } else if (state.viewMode === 'spread') {
    els.stageHint.textContent = 'Exploded 3D view: drag or move cursor to inspect opaque backdrop L0 and transparent RGBA cutouts L1–L3.';
  } else {
    els.stageHint.textContent = 'Move cursor across the artwork to inspect parallax depth between opaque backdrop L0 and transparent RGBA cutouts L1–L3.';
  }
}

function renderStagePlanes(pulseIndex = null) {
  els.layerPlanes.textContent = '';
  const ordered = [...state.layers].sort((a, b) => a.index - b.index);
  for (const layer of ordered) {
    if (!layer.opaque) {
      const shadowPlane = document.createElement('div');
      shadowPlane.className = 'paper-shadow-plane';
      if (!layer.visible) shadowPlane.classList.add('is-hidden');
      shadowPlane.dataset.forIndex = String(layer.index);
      shadowPlane.dataset.depth = String(layer.depthZ);

      const shadowImg = document.createElement('img');
      shadowImg.className = 'paper-shadow-img';
      shadowImg.src = getLayerImageUrl(layer);
      shadowImg.alt = '';
      shadowImg.setAttribute('aria-hidden', 'true');
      shadowImg.draggable = false;

      shadowPlane.appendChild(shadowImg);
      els.layerPlanes.appendChild(shadowPlane);
    }

    const plane = document.createElement('div');
    plane.className = 'poster-layer';
    if (!layer.visible) plane.classList.add('is-hidden');
    if (pulseIndex === layer.index) plane.classList.add('is-pulsing');
    plane.dataset.index = String(layer.index);
    plane.dataset.depth = String(layer.depthZ);
    plane.dataset.opaque = layer.opaque ? 'true' : 'false';

    const img = document.createElement('img');
    img.src = getLayerImageUrl(layer);
    img.alt = `Layer ${layer.index}: ${layer.name}`;
    img.draggable = false;

    const chip = document.createElement('span');
    chip.className = 'layer-float-tag';
    chip.textContent = `L${layer.index} · ${layer.opaque ? 'Opaque' : 'RGBA'} · ${layer.name}`;

    plane.appendChild(img);
    plane.appendChild(chip);
    els.layerPlanes.appendChild(plane);
  }
  applyTransforms();
}

function renderLayerList() {
  els.layerList.textContent = '';
  const ordered = [...state.layers].sort((a, b) => b.index - a.index);

  for (const layer of ordered) {
    const li = document.createElement('li');
    li.className = 'layer-item';
    if (layer.index === state.selectedLayerIndex) {
      li.classList.add('is-selected');
    }

    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = `layer-thumb${layer.opaque ? '' : ' is-transparent'}`;
    thumbBtn.setAttribute('aria-label', `Select Layer ${layer.index} for editing`);
    thumbBtn.addEventListener('click', () => selectLayerForEdit(layer.index));

    const thumbImg = document.createElement('img');
    thumbImg.src = getLayerImageUrl(layer);
    thumbImg.alt = '';
    thumbBtn.appendChild(thumbImg);

    const infoBtn = document.createElement('button');
    infoBtn.type = 'button';
    infoBtn.className = 'layer-info';
    infoBtn.addEventListener('click', () => selectLayerForEdit(layer.index));

    const nameSpan = document.createElement('span');
    nameSpan.className = 'layer-name';
    nameSpan.textContent = `L${layer.index} · ${layer.name}`;

    const metaSpan = document.createElement('span');
    metaSpan.className = 'layer-meta';
    metaSpan.textContent = `${layer.opaque ? 'Opaque PNG' : 'RGBA Cutout'} · Z ${layer.depthZ}`;

    infoBtn.appendChild(nameSpan);
    infoBtn.appendChild(metaSpan);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'layer-toggle';
    toggleBtn.id = `btn-toggle-layer-${layer.index}`;
    toggleBtn.setAttribute('aria-pressed', String(layer.visible));
    toggleBtn.setAttribute('aria-label', `${layer.visible ? 'Hide' : 'Show'} Layer ${layer.index}`);
    toggleBtn.textContent = layer.visible ? 'Shown' : 'Hidden';
    toggleBtn.addEventListener('click', () => toggleLayerVisibility(layer.index));

    li.appendChild(thumbBtn);
    li.appendChild(infoBtn);
    li.appendChild(toggleBtn);
    els.layerList.appendChild(li);
  }
}

function renderEditControls() {
  els.editLayerSelect.textContent = '';
  for (const layer of state.layers) {
    const opt = document.createElement('option');
    opt.value = String(layer.index);
    opt.textContent = `Layer ${layer.index} — ${layer.name} (${layer.opaque ? 'Opaque' : 'RGBA'})`;
    opt.selected = layer.index === state.selectedLayerIndex;
    els.editLayerSelect.appendChild(opt);
  }

  const activeLayer = state.layers.find((l) => l.index === state.selectedLayerIndex);
  if (activeLayer) {
    els.selectedLayerBadge.textContent = `L${activeLayer.index} · ${activeLayer.opaque ? 'Opaque' : 'RGBA'}`;
  }

  const showSampleSwaps = Boolean(state.sample) && !state.isCustomPoster;
  els.sampleSwapBlock.hidden = !showSampleSwaps;

  if (showSampleSwaps) {
    els.btnVariantCalico.setAttribute('aria-pressed', String(state.activeVariantId === 'calico-cat'));
    els.btnVariantShiba.setAttribute('aria-pressed', String(state.activeVariantId === 'shiba-inu'));
  }
}

function renderAll(pulseIndex = null) {
  renderStageMetadata();
  renderStagePlanes(pulseIndex);
  renderLayerList();
  renderEditControls();
}

function selectLayerForEdit(index) {
  state.selectedLayerIndex = index;
  renderLayerList();
  renderEditControls();
}

function toggleLayerVisibility(index) {
  const layer = state.layers.find((l) => l.index === index);
  if (!layer) return;
  layer.visible = !layer.visible;
  renderStagePlanes();
  renderLayerList();
}

function applyLayer2Variant(variantId) {
  if (!state.sample) return;
  const variant = state.sample.layer2Variants.find((v) => v.id === variantId);
  const layer2 = state.layers.find((l) => l.index === 2);
  if (!variant || !layer2) return;

  state.activeVariantId = variant.id;
  state.selectedLayerIndex = 2;
  layer2.url = variant.url;
  layer2.dataUrl = null;
  layer2.name = variant.layerName;
  layer2.visible = true;
  els.editPrompt.value = variant.defaultPrompt;

  renderAll(2);
  setStatus(`Zero-key preview active: swapped Layer 2 to ${variant.label}.`, 'ok');
}

function applyTransforms() {
  const mode = state.viewMode;
  const rx = state.tiltCurX;
  const ry = state.tiltCurY;

  if (mode === 'flat') {
    els.posterRig.style.transform = 'rotateX(0deg) rotateY(0deg)';
    els.tiltReadout.textContent = 'Flat 2D';
  } else if (mode === 'spread') {
    const spreadX = 11 + rx * 0.45;
    const spreadY = -26 + ry * 0.55;
    els.posterRig.style.transform = `rotateX(${spreadX.toFixed(1)}deg) rotateY(${spreadY.toFixed(1)}deg)`;
    els.tiltReadout.textContent = `Spread ${spreadX.toFixed(0)}° · ${spreadY.toFixed(0)}°`;
  } else {
    els.posterRig.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
    els.tiltReadout.textContent = `Tilt ${rx.toFixed(0)}° · ${ry.toFixed(0)}°`;
  }

  const planes = Array.from(els.layerPlanes.querySelectorAll('.poster-layer'));
  const count = planes.length;
  const layerPositions = new Map();

  planes.forEach((el, idx) => {
    const layerIndex = Number(el.dataset.index ?? idx);
    const depth = Number(el.dataset.depth || 0);
    const visible = !el.classList.contains('is-hidden');
    let px = 0;
    let py = 0;
    let pz = 0;
    let scale = 1;

    if (mode === 'flat') {
      el.style.transform = 'translate3d(0px, 0px, 0px)';
    } else if (mode === 'spread') {
      const offset = idx - (count - 1) / 2;
      pz = offset * 88;
      px = offset * 34;
      py = offset * -14;
      scale = 0.84;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, ${pz.toFixed(1)}px) scale(0.84)`;
    } else if (state.paperTheater) {
      // Keep cutouts physically mounted inside the dark wooden shadow-box walls
      px = 0;
      py = 0;
      pz = depth * 0.4;
      el.style.transform = `translate3d(0px, 0px, ${pz.toFixed(1)}px)`;
    } else {
      px = ry * depth * 0.042;
      py = -rx * depth * 0.042;
      pz = depth * 0.4;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, ${pz.toFixed(1)}px)`;
    }

    layerPositions.set(layerIndex, { px, py, pz, scale, visible });
  });

  const sortedIndices = Array.from(layerPositions.keys()).sort((a, b) => a - b);
  const shadowPlanes = els.layerPlanes.querySelectorAll('.paper-shadow-plane');
  shadowPlanes.forEach((shadowEl) => {
    const forIndex = Number(shadowEl.dataset.forIndex);
    const sourcePos = layerPositions.get(forIndex);
    if (!sourcePos || !sourcePos.visible || mode === 'flat') {
      return;
    }

    // Find the closest visible layer behind this cutout; fallback to layer 0 / backplane
    let targetPos = null;
    for (let i = sortedIndices.length - 1; i >= 0; i -= 1) {
      const candidateIdx = sortedIndices[i];
      if (candidateIdx >= forIndex) continue;
      const candidate = layerPositions.get(candidateIdx);
      if (candidate && candidate.visible) {
        targetPos = candidate;
        break;
      }
    }
    if (!targetPos) {
      targetPos = layerPositions.get(sortedIndices[0]) || { px: 0, py: 0, pz: -52, scale: sourcePos.scale };
    }

    const scaleSuffix = mode === 'spread' ? ' scale(0.84)' : '';
    shadowEl.style.transform = `translate3d(${targetPos.px.toFixed(1)}px, ${targetPos.py.toFixed(1)}px, ${(targetPos.pz + 2.5).toFixed(1)}px)${scaleSuffix}`;

    const shadowImg = shadowEl.firstElementChild;
    if (shadowImg) {
      const gap = Math.max(24, sourcePos.pz - targetPos.pz);
      const gapFactor = Math.min(2.2, gap / 34);
      const sx = Math.max(-22, Math.min(22, (-ry * 0.95) * gapFactor));
      const sy = Math.max(-16, Math.min(26, (6 + rx * 0.95) * gapFactor));
      const blurPx = Math.max(5.5, Math.min(12, 4.5 + gap * 0.085));
      const baseAlpha =
        state.lighting === 'studio-print' ? 0.42 : state.lighting === 'moonlit-mist' ? 0.56 : 0.52;
      const alpha = Math.max(0.32, Math.min(0.56, baseAlpha - Math.max(0, gap - 34) * 0.0018));

      shadowImg.style.setProperty('--pt-blur', `${blurPx.toFixed(1)}px`);
      shadowImg.style.setProperty('--pt-alpha', alpha.toFixed(2));
      shadowImg.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0px) scale(1.01)`;
    }
  });

  const sheenShiftX = ry * 1.4;
  const sheenZ = state.paperTheater ? 82 : 165;
  els.stageSheen.style.opacity = mode === 'flat' ? '0.12' : `${(0.28 + Math.min(0.28, (Math.abs(rx) + Math.abs(ry)) * 0.014)).toFixed(2)}`;
  els.stageSheen.style.transform = `translateZ(${sheenZ}px) translateX(${sheenShiftX.toFixed(1)}px)`;
}

function startAnimationLoop() {
  function tick() {
    state.tiltCurX += (state.tiltTargetX - state.tiltCurX) * 0.12;
    state.tiltCurY += (state.tiltTargetY - state.tiltCurY) * 0.12;
    applyTransforms();
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  let data = {};
  try {
    data = await res.json();
  } catch {
    // Non-JSON response fallback
  }
  if (!res.ok) {
    const errMsg = data?.error?.message || `Request failed with HTTP ${res.status}.`;
    const err = new Error(errMsg);
    err.status = res.status;
    err.code = data?.error?.code || 'request_failed';
    throw err;
  }
  return data;
}

async function handlePosterUpload(file) {
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    setStatus('Please choose a PNG, JPEG, or WebP poster image.', 'warn');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || '');
    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    state.flatOriginalUrl = dataUrl;
    state.title = cleanName || 'Uploaded Poster';
    state.subtitle = 'Ready to Split into 4 Layers';
    state.isCustomPoster = true;
    state.viewMode = 'flat';
    renderStageMetadata();
    renderEditControls();
    setStatus(`Loaded "${state.title}". Click "Split 4 Layers" to decompose via Gemini Nano Banana 3.`, 'info');
  };
  reader.onerror = () => {
    setStatus('Could not read the selected image file.', 'error');
  };
  reader.readAsDataURL(file);
}

async function handleDecomposePoster() {
  if (state.busy) return;
  setBusy(true, 'Calling gemini-nano-banana-3 on /v1beta/interactions to split 4 registered PNG layers...');
  try {
    const payload = await fetchJson('/api/decompose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: state.flatOriginalUrl,
        aspectRatio: state.aspectRatio,
        imageSize: '2K',
      }),
    });
    if (!Array.isArray(payload.layers) || payload.layers.length < 4) {
      throw new Error('Server returned fewer than 4 layers.');
    }
    state.layers = payload.layers.map((layer) => ({
      ...layer,
      visible: true,
    }));
    state.isCustomPoster = true;
    state.viewMode = 'spread';
    state.subtitle = 'Decomposed · 4 Registered PNG Layers';
    renderAll();
    setStatus(`Decomposed into 4 PNG layers using ${payload.model || 'gemini-nano-banana-3'}.`, 'ok');
  } catch (err) {
    const tone = err.code === 'missing_api_key' ? 'warn' : 'error';
    setStatus(err.message, tone);
  } finally {
    setBusy(false);
  }
}

async function handleEditLayerLive() {
  if (state.busy) return;
  const prompt = els.editPrompt.value.trim();
  if (!prompt) {
    setStatus('Enter a swap prompt before running Edit Layer Live.', 'warn');
    els.editPrompt.focus();
    return;
  }
  const layer = state.layers.find((l) => l.index === state.selectedLayerIndex);
  if (!layer) return;

  setBusy(true, `Editing Layer ${layer.index} in place via gemini-nano-banana-3...`);
  try {
    const payload = await fetchJson('/api/edit-layer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        layerImage: getLayerImageUrl(layer),
        layerIndex: layer.index,
        prompt,
        aspectRatio: state.aspectRatio,
        imageSize: '2K',
        referencePoster: state.flatOriginalUrl,
      }),
    });
    layer.dataUrl = payload.dataUrl;
    layer.visible = true;
    if (layer.index === 2) {
      state.activeVariantId = 'custom';
    }
    renderAll(layer.index);
    setStatus(`Layer ${layer.index} updated live via ${payload.model || 'gemini-nano-banana-3'}.`, 'ok');
  } catch (err) {
    const tone = err.code === 'missing_api_key' ? 'warn' : 'error';
    setStatus(
      err.code === 'missing_api_key'
        ? 'GEMINI_API_KEY is not set. Use Calico Cat / Shiba Inu above for zero-key preview, or restart with GEMINI_API_KEY for live edits.'
        : err.message,
      tone
    );
  } finally {
    setBusy(false);
  }
}

async function handleExportWebCard() {
  if (state.busy) return;
  setBusy(true, 'Bundling self-contained 3D Web Card...');
  try {
    const res = await fetch('/api/export-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: state.title,
        subtitle: state.subtitle,
        lighting: state.lighting,
        spread: state.viewMode === 'spread',
        paperTheater: state.paperTheater,
        layers: state.layers.map((layer) => ({
          index: layer.index,
          name: layer.name,
          depthZ: layer.depthZ,
          visible: layer.visible,
          opaque: layer.opaque,
          dataUrl: layer.dataUrl || undefined,
          url: layer.dataUrl ? undefined : layer.url,
        })),
      }),
    });
    if (!res.ok) {
      let msg = `Export failed with HTTP ${res.status}.`;
      try {
        const errData = await res.json();
        msg = errData?.error?.message || msg;
      } catch {
        // Ignore parse error
      }
      throw new Error(msg);
    }

    const htmlText = await res.text();
    const disposition = res.headers.get('content-disposition') || '';
    const filenameMatch = /filename="([^"]+)"/.exec(disposition);
    const filename = filenameMatch ? filenameMatch[1] : 'poster-3d-card.html';

    const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    setStatus(`Saved standalone interactive card "${filename}".`, 'ok');
  } catch (err) {
    setStatus(err.message, 'error');
  } finally {
    setBusy(false);
  }
}

async function handleExportLayerStrip() {
  if (state.busy || state.layers.length === 0) return;
  setBusy(true, 'Rendering horizontal PNG layer strip...');
  try {
    const { blob, filename, width, height } = await exportLayerStripPng({
      title: state.title,
      subtitle: state.subtitle,
      lighting: state.lighting,
      flatOriginalUrl: state.flatOriginalUrl,
      layers: state.layers.map((layer) => ({
        index: layer.index,
        name: layer.name,
        opaque: layer.opaque,
        src: getLayerImageUrl(layer),
      })),
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    setStatus(`Saved horizontal layer strip "${filename}" (${width}×${height} PNG).`, 'ok');
  } catch (err) {
    setStatus(err.message || 'Could not render layer strip PNG.', 'error');
  } finally {
    setBusy(false);
  }
}

function getScreenAngle() {
  return window.screen?.orientation?.angle ?? window.orientation ?? 0;
}

function handleDeviceOrientation(event) {
  if (!state.phoneTilt) return;
  const reading = normalizeOrientationReading({
    beta: event.beta,
    gamma: event.gamma,
    screenAngle: getScreenAngle(),
  });
  if (!reading) return;

  if (state.sensorWatchdogId !== null) {
    clearTimeout(state.sensorWatchdogId);
    state.sensorWatchdogId = null;
  }

  if (state.sensorBasePitch === null || state.sensorBaseRoll === null) {
    state.sensorBasePitch = reading.pitch;
    state.sensorBaseRoll = reading.roll;
  }

  state.sensorLastPitch = reading.pitch;
  state.sensorLastRoll = reading.roll;
  state.sensorActiveReading = true;

  const { tiltX, tiltY } = computeSensorTilt({
    pitch: reading.pitch,
    roll: reading.roll,
    basePitch: state.sensorBasePitch,
    baseRoll: state.sensorBaseRoll,
  });

  state.tiltTargetX = tiltX;
  state.tiltTargetY = tiltY;
}

function disablePhoneTilt({ silent = false } = {}) {
  state.phoneTilt = false;
  state.sensorActiveReading = false;
  state.sensorBasePitch = null;
  state.sensorBaseRoll = null;
  state.sensorLastPitch = null;
  state.sensorLastRoll = null;
  if (state.sensorWatchdogId !== null) {
    clearTimeout(state.sensorWatchdogId);
    state.sensorWatchdogId = null;
  }
  window.removeEventListener('deviceorientation', handleDeviceOrientation);
  renderStageMetadata();
  applyTransforms();
  if (!silent) {
    setStatus('Phone Tilt turned off. Move pointer or drag to tilt.', 'info');
  }
}

async function enablePhoneTilt() {
  if (typeof window.DeviceOrientationEvent === 'undefined') {
    setStatus(
      'Motion sensors are not available on this device. Move your pointer or drag to tilt.',
      'warn'
    );
    return;
  }

  if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const perm = await window.DeviceOrientationEvent.requestPermission();
      if (perm !== 'granted') {
        setStatus(
          'Motion sensor permission was declined. Allow Motion & Orientation access in browser settings to use Phone Tilt.',
          'warn'
        );
        return;
      }
    } catch {
      setStatus(
        'Could not request motion sensor permission. Move your pointer or drag to tilt.',
        'warn'
      );
      return;
    }
  }

  state.phoneTilt = true;
  state.sensorActiveReading = false;
  state.sensorBasePitch = null;
  state.sensorBaseRoll = null;
  state.sensorLastPitch = null;
  state.sensorLastRoll = null;
  if (state.sensorWatchdogId !== null) {
    clearTimeout(state.sensorWatchdogId);
  }

  window.addEventListener('deviceorientation', handleDeviceOrientation);
  state.sensorWatchdogId = window.setTimeout(() => {
    state.sensorWatchdogId = null;
    if (state.phoneTilt && !state.sensorActiveReading) {
      setStatus(
        'Phone Tilt is on — waiting for motion sensor readings (active on phones & tablets; pointer tilt remains available).',
        'info'
      );
    }
  }, 1500);

  renderStageMetadata();
  setStatus(
    'Phone Tilt enabled. Tilt your phone or tablet to move the 3D poster, or tap Center View to re-zero.',
    'ok'
  );
}

function centerView() {
  state.tiltTargetX = 0;
  state.tiltTargetY = 0;
  state.tiltCurX = 0;
  state.tiltCurY = 0;
  if (state.phoneTilt) {
    state.sensorBasePitch = state.sensorLastPitch;
    state.sensorBaseRoll = state.sensorLastRoll;
    setStatus('View centered and motion sensor re-zeroed to your current angle.', 'ok');
  }
  applyTransforms();
}

function bindEvents() {
  // 3D pointer tilt (yields to live gyroscope readings while Phone Tilt receives data)
  els.stageViewport.addEventListener('pointermove', (e) => {
    if (state.phoneTilt && state.sensorActiveReading) return;
    const rect = els.stageViewport.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    state.tiltTargetY = Math.max(-18, Math.min(18, nx * 28));
    state.tiltTargetX = Math.max(-14, Math.min(14, -ny * 22));
  });

  els.stageViewport.addEventListener('pointerleave', () => {
    if (state.phoneTilt && state.sensorActiveReading) return;
    state.tiltTargetX = 0;
    state.tiltTargetY = 0;
  });

  // Paper Theater toggle
  els.btnPaperTheater.addEventListener('click', () => {
    state.paperTheater = !state.paperTheater;
    renderStageMetadata();
    applyTransforms();
  });

  // Phone Tilt motion sensor toggle
  els.btnPhoneTilt.addEventListener('click', () => {
    if (state.phoneTilt) {
      disablePhoneTilt();
    } else {
      enablePhoneTilt();
    }
  });

  // Re-calibrate neutral angle after device screen rotation
  window.addEventListener('orientationchange', () => {
    if (state.phoneTilt) {
      state.sensorBasePitch = null;
      state.sensorBaseRoll = null;
    }
  });

  // View mode toggles
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewMode = btn.dataset.view;
      renderStageMetadata();
      applyTransforms();
    });
  });

  // Center tilt angle & re-zero active sensor baseline
  els.btnCenterView.addEventListener('click', centerView);

  // Lighting presets
  document.querySelectorAll('[data-lighting]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lighting = btn.dataset.lighting;
      renderStageMetadata();
    });
  });

  // Target layer dropdown
  els.editLayerSelect.addEventListener('change', (e) => {
    selectLayerForEdit(Number(e.target.value));
  });

  // Zero-key Layer 2 variant preview buttons
  els.btnVariantCalico.addEventListener('click', () => applyLayer2Variant('calico-cat'));
  els.btnVariantShiba.addEventListener('click', () => applyLayer2Variant('shiba-inu'));

  // File upload + live API actions
  els.uploadInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    handlePosterUpload(file);
    e.target.value = '';
  });

  els.btnDecompose.addEventListener('click', handleDecomposePoster);
  els.btnEditLayerLive.addEventListener('click', handleEditLayerLive);
  els.btnExportStrip.addEventListener('click', handleExportLayerStrip);
  els.btnExportCard.addEventListener('click', handleExportWebCard);

  els.btnRestoreSample.addEventListener('click', () => {
    if (!state.sample) return;
    state.viewMode = 'popout';
    state.lighting = 'warm-lantern';
    loadSampleIntoState(state.sample);
    setStatus('Restored bundled Kyoto Nights 4-layer sample.', 'ok');
  });
}

async function init() {
  bindEvents();
  startAnimationLoop();

  try {
    const [health, samplesPayload] = await Promise.all([
      fetchJson('/api/health'),
      fetchJson('/api/samples'),
    ]);

    state.hasApiKey = Boolean(health.hasApiKey);
    if (state.hasApiKey) {
      els.apiBadge.classList.add('is-live');
      els.apiText.textContent = 'Gemini API Ready';
    } else {
      els.apiBadge.classList.remove('is-live');
      els.apiText.textContent = 'Zero-Key Sample Mode';
    }

    const firstSample = samplesPayload.samples?.[0];
    if (firstSample) {
      loadSampleIntoState(firstSample);
    }
  } catch (err) {
    setStatus(`Failed to initialize studio: ${err.message}`, 'error');
  }
}

init();

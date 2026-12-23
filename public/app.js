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
  btnExportCard: document.getElementById('btn-export-card'),
  btnResetView: document.getElementById('btn-reset-view'),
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
  els.lightingReadout.textContent = LIGHTING_LABELS[state.lighting] || 'Warm Lantern';

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.view === state.viewMode));
  });

  document.querySelectorAll('[data-lighting]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.lighting === state.lighting));
  });

  if (state.viewMode === 'flat') {
    els.stageHint.textContent = 'Viewing flattened 2D original poster before layer decomposition.';
  } else if (state.viewMode === 'spread') {
    els.stageHint.textContent = 'Exploded 3D view: drag or move cursor to inspect opaque backdrop L0 and transparent RGBA cutouts L1–L3.';
  } else {
    els.stageHint.textContent = 'Move cursor across the artwork to inspect parallax depth between opaque backdrop L0 and transparent RGBA cutouts L1–L3.';
  }
}

function renderStagePlanes(pulseIndex = null) {
  els.layerPlanes.textContent = '';
  for (const layer of state.layers) {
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

  const planes = els.layerPlanes.querySelectorAll('.poster-layer');
  const count = planes.length;
  planes.forEach((el, idx) => {
    const depth = Number(el.dataset.depth || 0);
    if (mode === 'flat') {
      el.style.transform = 'translate3d(0px, 0px, 0px)';
    } else if (mode === 'spread') {
      const offset = idx - (count - 1) / 2;
      const z = offset * 88;
      const tx = offset * 34;
      const ty = offset * -14;
      el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${z.toFixed(1)}px) scale(0.84)`;
    } else {
      const px = ry * depth * 0.042;
      const py = -rx * depth * 0.042;
      const pz = depth * 0.4;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, ${pz.toFixed(1)}px)`;
    }
  });

  const sheenShiftX = ry * 1.4;
  els.stageSheen.style.opacity = mode === 'flat' ? '0.12' : `${(0.28 + Math.min(0.28, (Math.abs(rx) + Math.abs(ry)) * 0.014)).toFixed(2)}`;
  els.stageSheen.style.transform = `translateZ(165px) translateX(${sheenShiftX.toFixed(1)}px)`;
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

function bindEvents() {
  // 3D pointer tilt
  els.stageViewport.addEventListener('pointermove', (e) => {
    const rect = els.stageViewport.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    state.tiltTargetY = Math.max(-18, Math.min(18, nx * 28));
    state.tiltTargetX = Math.max(-14, Math.min(14, -ny * 22));
  });

  els.stageViewport.addEventListener('pointerleave', () => {
    state.tiltTargetX = 0;
    state.tiltTargetY = 0;
  });

  // View mode toggles
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewMode = btn.dataset.view;
      renderStageMetadata();
      applyTransforms();
    });
  });

  // Reset tilt & view
  els.btnResetView.addEventListener('click', () => {
    state.tiltTargetX = 0;
    state.tiltTargetY = 0;
    state.tiltCurX = 0;
    state.tiltCurY = 0;
    state.viewMode = 'popout';
    renderStageMetadata();
    applyTransforms();
  });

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

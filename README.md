# 3D Pop-Out Poster Studio

A zero-dependency **Node.js 22+ (ESM)** and plain **HTML/CSS/JS** studio for turning flat posters into interactive 4-layer 3D depth displays, editing individual layers in place with **Gemini Nano Banana 3** (`gemini-nano-banana-3`) on the `v1beta` Interactions API, and exporting shareable PNG layer strips or standalone interactive 3D web cards.

Based on the original tutorial: [Build a 3D pop-out poster studio](https://antigravity.google/docs/learn/build-3d-pop-out-poster-studio/).

## Features

- **Zero-dependency architecture:** Runs on Node.js `>=22.0.0` using native ES modules, built-in `http`, `fetch`, and `node:test`. No `npm install` required.
- **Strict loopback security:** Serves on `127.0.0.1:4180` with strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, path-traversal guards on `/samples/*` and static files, and a 25 MB JSON body limit.
- **Bundled zero-key sample:** Includes the 768×1024 **Kyoto Nights** 4-layer sample poster (`samples/kyoto/`) with an opaque backdrop (`L0`), three transparent RGBA cutouts (`L1`–`L3`), and an instant zero-key **Calico Cat** / **Shiba Inu** Layer 2 swap preview.
- **Live Gemini Nano Banana 3 integration:** Calls `POST /v1beta/interactions` via `src/nanoBananaClient.mjs` using `GEMINI_API_KEY`:
  - **Split 4 Layers:** Decomposes a flat poster into 4 full-canvas pixel-registered PNG layers without forcing `background: "transparent"`, keeping Layer 0 opaque while returning Layers 1–3 as transparent RGBA cutouts (`thinking_level: "high"`).
  - **Edit Layer Live:** Edits any selected layer in place (`background: "opaque"` for Layer 0, `background: "transparent"` for Layers 1–3, always paired with `mime_type: "image/png"`).
  - Ignores intermediate `thought` steps and scrubs API keys from error messages.
- **Interactive dark gallery stage:**
  - **3D Pop-Out**, **Flat 2D Original**, and **Spread 3D Layers** view modes.
  - **Paper Theater** toggle framing the poster in a dark wooden 3D shadow-box with mouse-reactive silhouette shadows cast from each floating cutout onto the layer behind it.
  - **Phone Tilt** toggle using device motion sensors (`DeviceOrientationEvent`, including `requestPermission()` handling and screen-orientation mapping) with a **Center View** button to reset the angle and re-zero the baseline.
  - **Warm Lantern**, **Moonlit Mist**, and **Studio Print** gallery lighting presets.
  - Per-layer stack thumbnails (with transparency checkerboard) and visibility toggles.
- **Exports:**
  - **Save Layer Strip:** Renders a horizontal `1920×680` PNG breakdown showing the original flat poster on the left followed by each separated layer on a dark checkerboard card.
  - **Save Web Card:** Exports a self-contained, HTML-escaped offline HTML5 interactive 3D card preserving lighting, view mode, **Paper Theater**, **Phone Tilt**, and **Center View**.

## Quick Start

Requires **Node.js 22+**.

### Zero-Key Sample Mode

Explore the bundled **Kyoto Nights** 4-layer sample, instant **Calico Cat** / **Shiba Inu** swaps, **Paper Theater**, **Phone Tilt**, **Save Layer Strip**, and **Save Web Card** without an API key:

```bash
npm start
```

Open `http://127.0.0.1:4180` in your browser.

### Live Gemini Nano Banana 3 Mode

Set `GEMINI_API_KEY` to enable **Split 4 Layers** and **Edit Layer Live**:

```bash
GEMINI_API_KEY=your_api_key_here npm start
```

Optional environment variables:

- `HOST` (default: `127.0.0.1`)
- `PORT` (default: `4180`)

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Returns service status, model (`gemini-nano-banana-3`), endpoint (`/v1beta/interactions`), and `hasApiKey`. |
| `GET` | `/api/samples` | Returns bundled **Kyoto Nights** sample metadata, layers, and Layer 2 variants. |
| `POST` | `/api/decompose` | Splits an uploaded poster (or bundled `/samples/...` asset) into 4 registered PNG layers via `/v1beta/interactions`. Accepts optional `x-gemini-api-key` header. |
| `POST` | `/api/edit-layer` | Edits a single layer (`layerIndex` `0`–`3`) in place with a prompt. Accepts optional `x-gemini-api-key` header. |
| `POST` | `/api/export-html` | Bundles the active poster layers into a downloadable, HTML-escaped standalone 3D Web Card (`<slug>-3d-card.html`). |

## Project Structure

```text
.
├── package.json                  # ESM config, Node >=22 engine, start & test scripts
├── server.mjs                    # Loopback HTTP server with strict CSP & API routes
├── src/
│   ├── nanoBananaClient.mjs      # Zero-dependency Gemini Nano Banana 3 Interactions API client
│   ├── samples.mjs               # Bundled sample metadata loader & path-guarded asset resolver
│   └── exportWebCard.mjs         # HTML-escaped standalone interactive 3D Web Card builder
├── public/
│   ├── index.html                # Strict-CSP dark gallery UI shell
│   ├── styles.css                # Gallery design tokens, lighting presets, shadow-box & controls
│   ├── app.js                    # 3D stage loop, layer editing, sensor lifecycle & exports
│   ├── motionTilt.js             # Screen-orientation-aware motion-sensor tilt helpers
│   └── layerStrip.js             # Canvas renderer for horizontal PNG layer strip export
├── samples/kyoto/                # Bundled 768×1024 Kyoto Nights PNGs + Shiba Inu Layer 2 variant
└── test/
    ├── nanoBananaClient.test.mjs # Request builders, thought filtering & key scrubbing tests
    ├── samples.test.mjs          # PNG signatures, dimensions, RGBA mode & traversal guard tests
    ├── exportWebCard.test.mjs    # XSS escaping, Paper Theater & Phone Tilt export tests
    ├── motionTilt.test.mjs       # Orientation normalization & tilt clamping tests
    ├── layerStrip.test.mjs       # Strip layout, checkerboard & canvas label tests
    └── server.test.mjs           # CSP headers, static assets & API route integration tests
```

## Testing

Run the full `node:test` unit and server integration suite:

```bash
npm test
```

## Attribution

Original tutorial: [Build a 3D pop-out poster studio — Google Antigravity Docs](https://antigravity.google/docs/learn/build-3d-pop-out-poster-studio/).

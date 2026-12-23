import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_MODEL,
  INTERACTIONS_PATH,
  NanoBananaError,
  createNanoBananaClient,
} from './src/nanoBananaClient.mjs';
import {
  DEFAULT_SAMPLES_DIR,
  loadBundledSamples,
  resolveBundledAssetDataUrl,
} from './src/samples.mjs';
import { buildWebCardHtml, sanitizeFilenameSlug } from './src/exportWebCard.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, 'public');
export const DEFAULT_HOST = process.env.HOST || '127.0.0.1';
export const DEFAULT_PORT = Number(process.env.PORT || 4180);
export const MAX_JSON_BODY_BYTES = 25 * 1024 * 1024; // 25 MB

export const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
});

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
});

function setSecurityHeaders(res) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(key, value);
  }
}

function sendJson(res, statusCode, payload) {
  setSecurityHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function sendError(res, statusCode, code, message, extra = {}) {
  sendJson(res, statusCode, {
    ok: false,
    error: { code, message, ...extra },
  });
}

function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(
          new NanoBananaError(`Request body exceeds ${maxBytes} byte limit.`, {
            status: 413,
            code: 'payload_too_large',
          })
        );
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(
            new NanoBananaError('JSON request body must be an object.', {
              status: 400,
              code: 'invalid_json',
            })
          );
          return;
        }
        resolve(parsed);
      } catch {
        reject(
          new NanoBananaError('Malformed JSON request body.', {
            status: 400,
            code: 'invalid_json',
          })
        );
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function resolveStaticPath(rootDir, requestPath) {
  if (requestPath.includes('\0')) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;

  const trimmed = decoded.replace(/^\/+/, '');
  const root = path.resolve(rootDir);
  const candidate = path.resolve(root, trimmed);
  const rel = path.relative(root, candidate);

  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return candidate;
}

async function serveStaticFile(res, rootDir, relPath, { cacheControl = 'no-cache' } = {}) {
  const filePath = resolveStaticPath(rootDir, relPath);
  if (!filePath) {
    sendError(res, 403, 'forbidden', 'Access denied.');
    return;
  }

  let info;
  try {
    info = await stat(filePath);
  } catch {
    sendError(res, 404, 'not_found', 'Resource not found.');
    return;
  }

  if (!info.isFile()) {
    sendError(res, 404, 'not_found', 'Resource not found.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = await readFile(filePath);

  setSecurityHeaders(res);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': data.length,
    'Cache-Control': cacheControl,
  });
  res.end(data);
}

async function maybeResolveImageInput(value, samplesDir) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (trimmed.startsWith('/samples/')) {
    return resolveBundledAssetDataUrl(trimmed, { samplesDir });
  }
  return trimmed;
}

export function createAppServer({
  nanoBananaClient = createNanoBananaClient(),
  samplesDir = DEFAULT_SAMPLES_DIR,
  publicDir = DEFAULT_PUBLIC_DIR,
  host = DEFAULT_HOST,
  port = DEFAULT_PORT,
} = {}) {
  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      const url = new URL(req.url || '/', `http://${host}:${port}`);
      const pathname = url.pathname;

      if (pathname === '/api/health') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendError(res, 405, 'method_not_allowed', 'Use GET for /api/health.');
          return;
        }
        sendJson(res, 200, {
          ok: true,
          service: 'popout-poster-studio',
          model: nanoBananaClient.model || DEFAULT_MODEL,
          apiEndpoint: INTERACTIONS_PATH,
          hasApiKey:
            typeof nanoBananaClient.hasApiKey === 'function'
              ? Boolean(nanoBananaClient.hasApiKey())
              : Boolean(process.env.GEMINI_API_KEY),
          host,
          port,
        });
        return;
      }

      if (pathname === '/api/samples') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendError(res, 405, 'method_not_allowed', 'Use GET for /api/samples.');
          return;
        }
        const samples = await loadBundledSamples({ samplesDir });
        sendJson(res, 200, { ok: true, samples });
        return;
      }

      if (pathname === '/api/decompose') {
        if (method !== 'POST') {
          sendError(res, 405, 'method_not_allowed', 'Use POST for /api/decompose.');
          return;
        }
        const body = await readJsonBody(req);
        const rawImage = body.image;
        if (!rawImage || typeof rawImage !== 'string') {
          sendError(res, 400, 'missing_image', 'Request must include an "image" data URL, base64 string, or /samples/ URL.');
          return;
        }
        const image = await maybeResolveImageInput(rawImage, samplesDir);
        const headerKey = req.headers['x-gemini-api-key'];
        const overrideKey = typeof headerKey === 'string' && headerKey.trim() ? headerKey.trim() : undefined;

        const result = await nanoBananaClient.decomposePoster({
          image,
          mimeType: body.mimeType || 'image/png',
          aspectRatio: body.aspectRatio || '3:4',
          imageSize: body.imageSize || '2K',
          prompt: body.prompt || '',
          thinkingLevel: body.thinkingLevel || 'high',
          apiKey: overrideKey,
        });
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (pathname === '/api/edit-layer') {
        if (method !== 'POST') {
          sendError(res, 405, 'method_not_allowed', 'Use POST for /api/edit-layer.');
          return;
        }
        const body = await readJsonBody(req);
        if (!body.layerImage || typeof body.layerImage !== 'string') {
          sendError(res, 400, 'missing_layer_image', 'Request must include a "layerImage" data URL, base64 string, or /samples/ URL.');
          return;
        }
        if (!body.prompt || typeof body.prompt !== 'string' || !body.prompt.trim()) {
          sendError(res, 400, 'empty_prompt', 'Request must include a non-empty "prompt".');
          return;
        }
        const layerImage = await maybeResolveImageInput(body.layerImage, samplesDir);
        const referencePoster = body.referencePoster
          ? await maybeResolveImageInput(body.referencePoster, samplesDir)
          : undefined;

        const headerKey = req.headers['x-gemini-api-key'];
        const overrideKey = typeof headerKey === 'string' && headerKey.trim() ? headerKey.trim() : undefined;

        const result = await nanoBananaClient.editLayer({
          layerImage,
          layerMimeType: body.layerMimeType || 'image/png',
          layerIndex: body.layerIndex ?? 2,
          prompt: body.prompt,
          aspectRatio: body.aspectRatio || '3:4',
          imageSize: body.imageSize || '2K',
          referencePoster,
          referencePosterMimeType: body.referencePosterMimeType || 'image/png',
          thinkingLevel: body.thinkingLevel || 'medium',
          apiKey: overrideKey,
        });
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (pathname === '/api/export-html') {
        if (method !== 'POST') {
          sendError(res, 405, 'method_not_allowed', 'Use POST for /api/export-html.');
          return;
        }
        const body = await readJsonBody(req);
        if (!Array.isArray(body.layers) || body.layers.length === 0) {
          sendError(res, 400, 'missing_layers', 'Request must include at least one layer to export.');
          return;
        }

        const resolvedLayers = [];
        for (let i = 0; i < body.layers.length; i += 1) {
          const layer = body.layers[i] || {};
          const rawUrl = layer.dataUrl || layer.url;
          if (!rawUrl || typeof rawUrl !== 'string') {
            sendError(res, 400, 'invalid_layer', `Layer ${i} is missing an image dataUrl or url.`);
            return;
          }
          const dataUrl = await maybeResolveImageInput(rawUrl, samplesDir);
          resolvedLayers.push({
            ...layer,
            dataUrl,
          });
        }

        const title = body.title || 'Kyoto Nights';
        const html = buildWebCardHtml({
          title,
          subtitle: body.subtitle || '3D Pop-Out Poster Card',
          lighting: body.lighting || 'warm-lantern',
          spread: Boolean(body.spread),
          paperTheater: Boolean(body.paperTheater),
          layers: resolvedLayers,
        });
        const filename = `${sanitizeFilenameSlug(title)}-3d-card.html`;

        setSecurityHeaders(res);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        });
        res.end(html);
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendError(res, 404, 'not_found', `Unknown API route: ${pathname}`);
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        sendError(res, 405, 'method_not_allowed', 'Method not allowed for static resources.');
        return;
      }

      if (pathname.startsWith('/samples/')) {
        const rawSampleSubpath = url.pathname.slice('/samples/'.length);
        await serveStaticFile(res, samplesDir, rawSampleSubpath, {
          cacheControl: 'public, max-age=300',
        });
        return;
      }

      const staticTarget = pathname === '/' ? 'index.html' : pathname.slice(1);
      await serveStaticFile(res, publicDir, staticTarget, {
        cacheControl: 'no-cache',
      });
    } catch (err) {
      if (err instanceof NanoBananaError) {
        sendError(res, err.status || 500, err.code || 'nano_banana_error', err.message);
        return;
      }
      if (err?.message && /traversal|invalid|unsupported|must use base64/i.test(err.message)) {
        sendError(res, 400, 'bad_request', err.message);
        return;
      }
      sendError(res, 500, 'internal_error', 'An unexpected server error occurred.');
    }
  });

  return server;
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  const server = createAppServer({ host: DEFAULT_HOST, port: DEFAULT_PORT });
  server.listen(DEFAULT_PORT, DEFAULT_HOST, () => {
    const mode = process.env.GEMINI_API_KEY
      ? 'Gemini API Ready'
      : 'Zero-Key Sample Mode (set GEMINI_API_KEY for live Nano Banana 3 calls)';
    console.log(
      `3D Pop-Out Poster Studio listening at http://${DEFAULT_HOST}:${DEFAULT_PORT} — ${mode}`
    );
  });
}

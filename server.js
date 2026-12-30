const express = require('express');
const compression = require('compression');
const path = require('path');

const app = express();
app.disable('x-powered-by');

const rawPort = process.env.PORT;
const parsedPort = rawPort !== undefined && rawPort !== '' ? Number(rawPort) : NaN;
const PORT = Number.isFinite(parsedPort) && parsedPort >= 0 ? parsedPort : 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

const PUBLIC_DIR = path.join(__dirname, 'public');
const INDEX_HTML = path.join(PUBLIC_DIR, 'index.html');

// Prefixes that MUST never fall through to SPA HTML when missing
const ASSET_PREFIX_RE =
  /^\/(?:api|kits|manuals|styles|assets|models|vendor|chunks|src|scripts|tests|node_modules)(?:\/|$)/i;

// Known web/static/data/config file extensions that MUST 404 even under /kit/:kitId/*
// (prevents broken relative asset URLs like /kit/rx93-nu-verka/bundle.js or kit.json returning HTML,
//  while allowing dotted kit slugs/versions like /kit/rx93-ver.ka or /kit/rx93/step/1.1)
const KNOWN_STATIC_EXT_RE =
  /\.(?:js|mjs|cjs|ts|tsx|jsx|css|scss|map|json|webmanifest|webp|png|jpe?g|gif|svg|ico|avif|bmp|woff2?|ttf|otf|eot|mp4|webm|mp3|wav|ogg|glb|gltf|bin|obj|mtl|hdr|exr|ktx2|wasm|pdf|xml|txt|md|yml|yaml|toml|csv|zip|gz|br|html?|rules)$/i;

// Generic file-extension matcher for non-/kit/* missing paths (e.g., /foo.bar, /missing.ext)
const GENERIC_FILE_EXT_RE = /\/[^/]+\.[a-z0-9]{1,8}$/i;

// Hidden dotfiles, lone dot segments (/.), or path-traversal segments (/.env, /.git, /.gcloudignore, /.agents, /../)
const DOT_SEGMENT_RE = /(?:^|\/)\.(?:[^/]*)(?:\/|$)/;
// Trailing-dot path segments (/server.js., /package.json., /kit/.../kit.json.)
const TRAILING_DOT_RE = /\.(?:\/|$)/;

// Valid SPA kit route pattern: /kit/:kitId or /kit/:kitId/*
const KIT_SPA_RE = /^\/kit\/[^/]+(?:\/.*)?$/i;

function isJsonNotFoundPath(normPath) {
  const lower = normPath.replace(/\/+$/, '').toLowerCase();
  return (
    lower === '/api' ||
    lower.startsWith('/api/') ||
    lower === '/kits' ||
    lower.startsWith('/kits/') ||
    lower.endsWith('.json')
  );
}

function sendNotFound(res, normPath) {
  res.setHeader('Cache-Control', 'no-store');
  if (isJsonNotFoundPath(normPath)) {
    return res.status(404).json({ ok: false, error: 'Not Found' });
  }
  return res.status(404).type('text/plain').send('Not Found');
}

function sendSpaShell(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.sendFile(INDEX_HTML, (err) => {
    if (!err) return;
    if (err.code === 'ECONNABORTED' || err.code === 'EPIPE') return;
    if (!res.headersSent) next(err);
  });
}

// 1. Gzip / Deflate compression (JSON, JS, CSS, SVG, HTML)
app.use(compression());

// 1b. Early guard for malformed percent-encoding or null bytes (e.g., /%E0%A4%A, /%00 -> 400 Bad Request)
app.use((req, res, next) => {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).type('text/plain').send('Bad Request');
  }
  if (decodedPath.includes('\0')) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).type('text/plain').send('Bad Request');
  }
  return next();
});

// 2. Health endpoints (before API 404 guard & static middleware)
app.get('/healthz', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true });
});

app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true, service: 'rx93-3d-studio' });
});

// 3. Strict 404 JSON for all unknown /api/* routes AND non-GET/HEAD on /api/health
app.all(['/api', '/api/*'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(404).json({ ok: false, error: 'Not Found' });
});

// 4. Static files in public/ (/kits/*.json, /manuals/*.webp, /styles/*.css, /bundle.js, /index.html)
//    redirect:false & index:false prevent 301 leaks on directories (/kits, /manuals, /styles)
//    and route GET / through sendSpaShell consistently.
app.use(
  express.static(PUBLIC_DIR, {
    etag: true,
    maxAge: 0,
    redirect: false,
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.glb')) {
        res.setHeader('Content-Type', 'model/gltf-binary');
      }
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    }
  })
);

// 5. Hardened method, path-hygiene & missing-asset 404 guard (runs ONLY for unmatched paths)
app.use((req, res, next) => {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).type('text/plain').send('Bad Request');
  }

  if (decodedPath.includes('\0')) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).type('text/plain').send('Bad Request');
  }

  const normPath = decodedPath.replace(/\/{2,}/g, '/');
  const lowerPath = normPath.toLowerCase();

  // Catch double-slash API bypass attempts (e.g., GET/POST //api/unknown)
  if (lowerPath === '/api' || lowerPath.startsWith('/api/')) {
    return sendNotFound(res, normPath);
  }

  // Non-GET/HEAD on static or SPA paths -> 405 Method Not Allowed
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    if (isJsonNotFoundPath(normPath)) {
      return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    }
    return res.status(405).type('text/plain').send('Method Not Allowed');
  }

  // Reject dotfiles, lone dot segments, trailing-dot filenames, path-traversal segments, or backslashes
  if (DOT_SEGMENT_RE.test(normPath) || TRAILING_DOT_RE.test(normPath) || normPath.includes('\\')) {
    return sendNotFound(res, normPath);
  }

  // /kit/:kitId and /kit/:kitId/* interaction with static extension checks:
  // - Reject known static/data extensions (catches broken relative /kit/:id/bundle.js, kit.json, *.webp,
  //   including trailing-slash variants like /kit/:id/kit.json/ and /kit/:id/bundle.js/)
  // - Allow extensionless subpaths AND dotted kit slugs/versions (/kit/rx93-ver.ka, /kit/rx93/step/1.1)
  if (KIT_SPA_RE.test(normPath)) {
    const trimmedKitPath = normPath.replace(/\/+$/, '');
    if (KNOWN_STATIC_EXT_RE.test(trimmedKitPath)) {
      return sendNotFound(res, trimmedKitPath);
    }
    return next();
  }

  // Non-/kit/* missing asset prefixes or file extensions -> strict 404 (never SPA HTML)
  const trimmedPath = normPath.replace(/\/+$/, '') || '/';
  if (
    ASSET_PREFIX_RE.test(normPath) ||
    KNOWN_STATIC_EXT_RE.test(trimmedPath) ||
    GENERIC_FILE_EXT_RE.test(trimmedPath)
  ) {
    return sendNotFound(res, trimmedPath);
  }

  return next();
});

// 6. Explicit SPA routes + extensionless fallback (GET & HEAD)
app.get('/', sendSpaShell);
app.get('/kit/:kitId', sendSpaShell);
app.get('/kit/:kitId/*', sendSpaShell);
app.get('*', sendSpaShell);

if (require.main === module) {
  app.listen(PORT, host, () => {
    console.log(`RX-93 3D Assembly Studio running at http://localhost:${PORT}`);
  });
}

module.exports = app;

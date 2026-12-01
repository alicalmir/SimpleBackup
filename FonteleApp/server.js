'use strict';

// Web verzija: poslužuje aplikaciju i prosljeđuje dozvoljene stranice sa fontele.ba
// na /fontele/* (preglednik ih ne može čitati direktno zbog CORS-a).
// Android aplikacija ovo radi sama (android/.../MainActivity.java).

const path = require('path');
const express = require('express');

const BASE = (process.env.FONTELE_BASE || 'https://fontele.ba').replace(/\/$/, '');
const TTL_MS = Number(process.env.CACHE_TTL_MS || 10 * 60 * 1000);
const ALLOWED_PATH = /^(shop(\/[a-z0-9-]+){0,2}|pretraga|proizvod\/[a-z0-9-]+\/\d+)$/;
const ALLOWED_QUERY = new Set(['keywords', 'sort', 'sort_order', 'page']);

// Vraća fontele.ba URL za dozvoljeni zahtjev, ili null.
function upstreamUrl(reqPath, query) {
  const p = String(reqPath || '').replace(/^\/+|\/+$/g, '');
  if (!ALLOWED_PATH.test(p)) return null;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) {
    if (!ALLOWED_QUERY.has(k) || typeof v !== 'string' || v.length > 100) return null;
    params.set(k, v);
  }
  const qs = params.toString();
  return `${BASE}/${p}${qs ? '?' + qs : ''}`;
}

const cache = new Map(); // url -> { at, promise }
function fetchHtml(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.promise;
  const promise = fetch(url, {
    headers: { 'User-Agent': 'FonteleApp/1.0', Accept: 'text/html' },
    signal: AbortSignal.timeout(20000),
  }).then(async (r) => ({ status: r.status, body: await r.text() }));
  cache.set(url, { at: Date.now(), promise });
  promise.then((r) => r.status !== 200 && cache.delete(url), () => cache.delete(url));
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return promise;
}

const app = express();
app.disable('x-powered-by');

app.use('/fontele', async (req, res) => {
  const url = req.method === 'GET' ? upstreamUrl(req.path, req.query) : null;
  if (!url) return res.status(400).type('text/plain').send('Nedozvoljen zahtjev');
  try {
    const r = await fetchHtml(url);
    res
      .status(r.status === 200 ? 200 : r.status === 404 ? 404 : 502)
      .set({ 'Cache-Control': 'public, max-age=300', 'X-Robots-Tag': 'noindex' })
      .type('text/html; charset=utf-8')
      .send(r.body);
  } catch (err) {
    console.error(url, err.message);
    res.status(502).type('text/plain').send('Shop nije dostupan');
  }
});

app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders(res, file) {
      if (file.endsWith('sw.js') || file.endsWith('.html')) res.set('Cache-Control', 'no-cache');
    },
  }),
);

// SPA: sve ostale rute vraćaju index.html
app.use((req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`fonTELe app radi na http://localhost:${port}`));
}

module.exports = { app, upstreamUrl };
